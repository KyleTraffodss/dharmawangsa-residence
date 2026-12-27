import * as T from 'three';
import type { GraphicsOverrides, Quality } from '../../contract.ts';
import { ESTATE_CONTEXT } from '../../world/estate-context.ts';

type Role='box'|'gable'|'hip'|'trunk'|'crown';
type Placement={x:number;y:number;z:number;sx:number;sy:number;sz:number;ry:number;color:T.Color};
type Bucket={base:Map<Role,Placement[]>;detail:Map<Role,Placement[]>};
type DetailSector={group:T.Group;bounds:T.Box3;near:boolean};
const groundY=-.079,sectorSize=128;
const walls=['#b5b2a3','#c3c1b3','#aaafa6','#c0b5a2','#a5a6a1','#c5c2ae'];
const roofs=['#6d6962','#77746b','#856c54','#585e5d','#777e79','#8e7d6c'];
const leaves=['#556f3c','#627b43','#455f3a','#6d8250','#476a52','#7e8a56'];
const bark=['#72644b','#6a604d','#806d52'];

function randomOf(seed:number){
  let state=(seed^0x715ba849)>>>0;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}
function tint(colors:readonly string[],random:()=>number,variation=.10):T.Color{
  return new T.Color(colors[Math.min(colors.length-1,Math.floor(random()*colors.length))]!).multiplyScalar(1+(random()-.5)*variation);
}

/** Roof units: exterior envelope is [-.5,.5] × [0,1] × [-.5,.5].
 * The gable closes all walls and hip uses a short central ridge; no
 * silhouette-only billboard, transparent planes, or separate tiny tiles. */
function roofGeometry(hip:boolean):T.BufferGeometry{
  const a=[-.5,0,-.5],b=[.5,0,-.5],c=[.5,0,.5],d=[-.5,0,.5];
  const e=[0,1,hip?-.21:-.5],f=[0,1,hip?.21:.5];
  const vertices:number[]=[];
  const tri=(p:number[],q:number[],r:number[])=>vertices.push(...p,...q,...r);
  tri(a,e,b);tri(c,f,d);
  tri(a,d,f);tri(a,f,e);tri(b,e,f);tri(b,f,c);
  tri(a,b,c);tri(a,c,d);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.computeVertexNormals();return g;
}

function terrainGeometry(patch:(typeof ESTATE_CONTEXT.terrain)[number]):T.BufferGeometry {
  const nx=Math.max(1,Math.min(24,Math.ceil(patch.width/18)));
  const nz=Math.max(1,Math.min(24,Math.ceil(patch.depth/18)));
  const geometry=new T.PlaneGeometry(patch.width,patch.depth,nx,nz);
  geometry.rotateX(-Math.PI/2);
  const colors:number[]=[];
  const p=geometry.getAttribute('position');
  const base=new T.Color(patch.kind==='road'?'#575956':'#748947');
  for(let i=0;i<p.count;i++){
    // Continuous world-space tones, rather than separate patch-colors which
    // would expose artificial rectangle joins at the outer boundaries.
    const x=p.getX(i)+patch.x,z=p.getZ(i)+patch.z;
    const noise=Math.sin(.067*x+.091*z)*.45+Math.sin(.139*z-.11*x)*.33+Math.sin(.032*x-.193*z)*.22;
    const c=base.clone().multiplyScalar(1+noise*(patch.kind==='road'?.035:.16));
    colors.push(c.r,c.g,c.b);
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return geometry;
}

/** Render-only 3D continuity outside the supported playable envelope.
 * Never adds a world piece, interaction, collider, or physics surface. Static
 * silhouettes share geometries and material, with per-instance transforms and
 * colors; sector bounds are automatically frustum tested by Three.js.
 */
export function setupEstateContext(scene:T.Scene,context=ESTATE_CONTEXT){
  const root=new T.Group();root.name='estate-context';scene.add(root);
  const terrainRoot=new T.Group();terrainRoot.name='Estate context terrain';root.add(terrainRoot);
  const baseRoot=new T.Group();baseRoot.name='Estate context silhouettes';root.add(baseRoot);
  const detailRoot=new T.Group();detailRoot.name='Estate context near details';root.add(detailRoot);

  const farUniform={value:95};
  // Match the existing dynamic sky/fog edge before the camera far plane. This
  // only affects backdrop meshes: native lighting and fog remain unchanged,
  // with no post-processing pass and no separate drawn sky.
  function makeMaterial(vertexColors=false){
    const material=new T.MeshLambertMaterial({color:0xffffff,vertexColors});
    material.onBeforeCompile=shader=>{
      shader.uniforms.uEstateBackdropFar=farUniform;
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
        '#include <common>\nuniform float uEstateBackdropFar;').replace('#include <fog_fragment>',
        '#include <fog_fragment>\n#ifdef USE_FOG\n gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,smoothstep(.72*uEstateBackdropFar,.98*uEstateBackdropFar,vFogDepth));\n#endif');
    };
    material.customProgramCacheKey=()=>vertexColors?'estate-backdrop-terrain-v1':'estate-backdrop-instance-v1';
    return material;
  }
  const terrainMaterial=makeMaterial(true),instanceMaterial=makeMaterial();
  const geometries:Record<Role,T.BufferGeometry>={
    box:new T.BoxGeometry(1,1,1),
    gable:roofGeometry(false),hip:roofGeometry(true),
    trunk:new T.CylinderGeometry(.24,.5,1,5),
    crown:new T.IcosahedronGeometry(.5,1),
  };
  const terrainGeometries:T.BufferGeometry[]=[];
  for(const patch of context.terrain){
    const geometry=terrainGeometry(patch);
    terrainGeometries.push(geometry);
    const mesh=new T.Mesh(geometry,terrainMaterial);mesh.position.set(patch.x,patch.y,patch.z);
    mesh.name='Context '+patch.kind+' '+patch.seed;mesh.castShadow=false;mesh.receiveShadow=false;
    terrainRoot.add(mesh);
  }

  const buckets=new Map<string,Bucket>();
  function bucketAt(x:number,z:number):Bucket{
    const key=Math.floor(x/sectorSize)+':'+Math.floor(z/sectorSize);
    let bucket=buckets.get(key);if(!bucket){bucket={base:new Map(),detail:new Map()};buckets.set(key,bucket);}
    return bucket;
  }
  function put(bucket:Bucket,role:Role,p:Placement,detail=false){
    const layer=detail?bucket.detail:bucket.base;
    let list=layer.get(role);if(!list){list=[];layer.set(role,list);}list.push(p);
  }

  for(const h of context.buildings){
    const random=randomOf(h.seed),bucket=bucketAt(h.x,h.z);
    const color=tint(walls,random),roofColor=tint(roofs,random);
    put(bucket,'box',{x:h.x,y:groundY+h.height*.5,z:h.z,sx:h.width*.94,sy:h.height,sz:h.depth*.94,ry:h.rotation,color});
    if(h.roof==='flat'){
      put(bucket,'box',{x:h.x,y:groundY+h.height+h.roofHeight*.5,z:h.z,sx:h.width,sy:h.roofHeight,sz:h.depth,ry:h.rotation,color:roofColor});
    } else {
      put(bucket,h.roof,{x:h.x,y:groundY+h.height,z:h.z,sx:h.width,sy:h.roofHeight,sz:h.depth,ry:h.rotation,color:roofColor});
    }
    // Sparse recessed-looking glazing accents on two elevations. Dark matte
    // colors avoid unsupported glass/refraction expense in nonplayable scenery.
    const paneColor=tint(['#536466','#6d7471','#59656b'],random,.18);
    const angle=h.rotation;
    const panel=(lx:number,lz:number,ly:number,w:number,high:number,rot:number)=>{
      put(bucket,'box',{x:h.x+Math.cos(angle)*lx+Math.sin(angle)*lz,
        z:h.z-Math.sin(angle)*lx+Math.cos(angle)*lz,y:groundY+ly,
        sx:w,sy:high,sz:.065,ry:angle+rot,color:paneColor},true);
    };
    const count=h.width>9?3:2,paneH=Math.min(.85,h.height*.23),paneY=h.height*.57;
    for(let n=0;n<count;n++){
      panel(h.width*(-.29+.58*n/(count-1)),h.depth*.47+.018,paneY,Math.min(1.05,h.width*.17),paneH,0);
    }
    panel(h.width*.47+.018,0,paneY,Math.min(1.35,h.depth*.23),paneH,Math.PI/2);
  }

  for(const tree of context.trees){
    const random=randomOf(tree.seed),bucket=bucketAt(tree.x,tree.z);
    const a=random()*Math.PI*2;
    const c=tint(leaves,random,.16),trunkColor=tint(bark,random,.12);
    const stemH=tree.height*.64,diameter=Math.min(tree.width*.085,.45);
    put(bucket,'trunk',{x:tree.x,y:groundY+stemH*.5,z:tree.z,sx:diameter,sy:stemH,sz:diameter,ry:a,color:trunkColor});
    const crown=(dx:number,dz:number,cy:number,sx:number,sy:number,sz:number,ry:number,color:T.Color,detail=false)=>{
      put(bucket,'crown',{x:tree.x+dx*tree.width,y:groundY+cy*tree.height,z:tree.z+dz*tree.width,
        sx:sx*tree.width,sy:sy*tree.height,sz:sz*tree.width,ry,color},detail);
    };
    // Main crown keeps the full height and broad silhouette; asymmetric
    // subordinate crowns avoid identically shaped roadside copies.
    crown(0,0,.72,.76,.56,.76,a,c);
    const dx=Math.cos(a),dz=Math.sin(a);
    crown(dx*.16,dz*.16,.60,.57,.43,.57,a+.83,c.clone().multiplyScalar(.89+random()*.12));
    crown(-dx*.22,-dz*.22,.70,.45,.33,.45,a+1.45,c.clone().multiplyScalar(1+random()*.07),true);
    crown(dz*.23,-dx*.23,.57,.43,.33,.43,a+.25,c.clone().multiplyScalar(.88+random()*.10),true);
  }

  const dummy=new T.Object3D(),allBatches:T.InstancedMesh[]=[],detailSectors:DetailSector[]=[];
  function batchFor(key:string,role:Role,placements:Placement[],parent:T.Group){
    if(!placements.length)return undefined;
    const batch=new T.InstancedMesh(geometries[role],instanceMaterial,placements.length);
    batch.name=key+' '+role;batch.castShadow=false;batch.receiveShadow=false;
    for(let i=0;i<placements.length;i++){
      const p=placements[i]!;
      dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(0,p.ry,0);
      dummy.scale.set(p.sx,p.sy,p.sz);dummy.updateMatrix();
      batch.setMatrixAt(i,dummy.matrix);batch.setColorAt(i,p.color);
    }
    batch.instanceMatrix.needsUpdate=true;
    if(batch.instanceColor)batch.instanceColor.needsUpdate=true;
    batch.computeBoundingBox();batch.computeBoundingSphere();
    allBatches.push(batch);parent.add(batch);return batch;
  }
  // Coarsen only immutable silhouette batches. At most 12.9k triangles
  // across the entire backdrop, so reducing draw submissions is cheaper
  // than fine-grained base culling on integrated GPUs. Keep the original
  // 128m detail sectors and radius semantics for every graphics override.
  const silhouettes=new Map<string,Map<Role,Placement[]>>();
  for(const [key,bucket] of buckets){
    const [ix,iz]=key.split(':').map(Number);
    const coarseKey=Math.floor(ix!/2)+':'+Math.floor(iz!/2);
    let coarse=silhouettes.get(coarseKey);
    if(!coarse){coarse=new Map();silhouettes.set(coarseKey,coarse);}
    for(const [role,list] of bucket.base){
      let placements=coarse.get(role);
      if(!placements){placements=[];coarse.set(role,placements);}
      placements.push(...list);
    }
    if(bucket.detail.size===0)continue;
    const group=new T.Group();group.name='Estate context detail '+key;group.visible=false;detailRoot.add(group);
    const bounds=new T.Box3();
    for(const [role,list] of bucket.detail){const batch=batchFor(key,role,list,group);if(batch?.boundingBox)bounds.union(batch.boundingBox);}
    if(!bounds.isEmpty())detailSectors.push({group,bounds,near:false});
  }
  for(const [key,roles] of silhouettes){
    for(const [role,list] of roles)batchFor('Coarse '+key,role,list,baseRoot);
  }

  let disposed=false;
  return {
    root,
    update(camera:T.Camera,quality:Quality,lodDistance?:GraphicsOverrides['lodDistance']){
      if(disposed)return;
      const far=(camera as T.PerspectiveCamera).far;
      farUniform.value=Number.isFinite(far)&&far>0?far:95;
      const radius=lodDistance==='off'?Infinity:lodDistance==='near'?30:lodDistance==='balanced'?55:lodDistance==='far'?85:
        quality==='high'||quality==='ultra'?Infinity:quality==='medium'?42:0;
      const {x,z}=camera.position;
      for(const detail of detailSectors){
        const {min,max}=detail.bounds;
        const dx=Math.max(min.x-x,0,x-max.x),dz=Math.max(min.z-z,0,z-max.z);
        const range=radius+(detail.near&&radius>0?3:0);
        detail.near=radius>0&&dx*dx+dz*dz<=range*range;
        detail.group.visible=detail.near;
      }
    },
    dispose(){
      if(disposed)return;disposed=true;
      for(const mesh of allBatches)mesh.dispose();
      for(const g of [...terrainGeometries,...Object.values(geometries)])g.dispose();
      terrainMaterial.dispose();instanceMaterial.dispose();
      root.removeFromParent();root.clear();
    },
  };
}
