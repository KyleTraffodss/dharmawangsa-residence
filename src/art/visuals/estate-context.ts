import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GraphicsOverrides, Quality } from '../../contract.ts';
import { ESTATE_CONTEXT, type ContextVillaStyle, type ContextInteriorLayout } from '../../world/estate-context.ts';
import { contextVillaGeometry } from './estate-context-homes.ts';

type Role='box'|'gable'|'hip'|'trunk'|'crown'|'crownLow';
type Placement={x:number;y:number;z:number;sx:number;sy:number;sz:number;ry:number;color:T.Color};
type Bucket={base:Map<Role,Placement[]>;detail:Map<Role,Placement[]>};
type DetailSector={group:T.Group;bounds:T.Box3;near:boolean};
type HomePlacement=Placement&{seed:number;style:ContextVillaStyle;interior:ContextInteriorLayout};
type HomeSector=DetailSector&{seeds:number[]};
type ProxySlot={mesh:T.InstancedMesh;index:number;matrix:T.Matrix4};
const groundY=-.079,sectorSize=128;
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
  const homeMaterial=makeMaterial(true),glazingMaterial=makeMaterial(true);
  homeMaterial.side=T.DoubleSide;glazingMaterial.side=T.DoubleSide;
  glazingMaterial.transparent=true;glazingMaterial.opacity=.29;glazingMaterial.depthWrite=false;glazingMaterial.forceSinglePass=true;
  const geometries:Record<Role,T.BufferGeometry>={
    box:new T.BoxGeometry(1,1,1),
    gable:roofGeometry(false),hip:roofGeometry(true),
    trunk:new T.CylinderGeometry(.24,.5,1,5),
    crown:new T.IcosahedronGeometry(.5,1),crownLow:new T.IcosahedronGeometry(.5,0),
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

  const homePlacements:HomePlacement[]=[];
  for(const h of context.buildings){
    const random=randomOf(h.seed),bucket=bucketAt(h.x,h.z);
    const roofColor=tint(roofs,random),warm=random(),v=.87+random()*.14;
    const neutral=new T.Color().setRGB(v*(.966+warm*.034),v,v*(1.018-warm*.035));
    homePlacements.push({seed:h.seed,style:h.style,interior:h.interior,x:h.x,y:groundY,z:h.z,sx:h.width,sy:h.height,sz:h.depth,ry:h.rotation,color:neutral});
    if(h.roof==='flat'){
      put(bucket,'box',{x:h.x,y:groundY+h.height+h.roofHeight*.5,z:h.z,sx:h.width,sy:h.roofHeight,sz:h.depth,ry:h.rotation,color:roofColor});
    } else {
      put(bucket,h.roof,{x:h.x,y:groundY+h.height,z:h.z,sx:h.width,sy:h.roofHeight,sz:h.depth,ry:h.rotation,color:roofColor});
    }
  }

  for(const tree of context.trees){
    const random=randomOf(tree.seed),bucket=bucketAt(tree.x,tree.z);
    const a=random()*Math.PI*2;
    const c=tint(leaves,random,.16),trunkColor=tint(bark,random,.12);
    const stemH=tree.height*.64,diameter=Math.min(tree.width*.085,.45);
    put(bucket,'trunk',{x:tree.x,y:groundY+stemH*.5,z:tree.z,sx:diameter,sy:stemH,sz:diameter,ry:a,color:trunkColor});
    const crown=(dx:number,dz:number,cy:number,sx:number,sy:number,sz:number,ry:number,color:T.Color,detail=false,coarse=false)=>{
      put(bucket,coarse?'crownLow':'crown',{x:tree.x+dx*tree.width,y:groundY+cy*tree.height,z:tree.z+dz*tree.width,
        sx:sx*tree.width,sy:sy*tree.height,sz:sz*tree.width,ry,color},detail);
    };
    // Main crown keeps the full height and broad silhouette; asymmetric
    // subordinate crowns avoid identically shaped roadside copies.
    crown(0,0,.72,.76,.56,.76,a,c);
    const dx=Math.cos(a),dz=Math.sin(a);
    crown(dx*.16,dz*.16,.60,.57,.43,.57,a+.83,c.clone().multiplyScalar(.89+random()*.12),false,true);
    crown(-dx*.22,-dz*.22,.70,.45,.33,.45,a+1.45,c.clone().multiplyScalar(1+random()*.07),true);
    crown(dz*.23,-dx*.23,.57,.43,.33,.43,a+.25,c.clone().multiplyScalar(.88+random()*.10),true);
  }

  const dummy=new T.Object3D(),allBatches:T.InstancedMesh[]=[],detailSectors:DetailSector[]=[],homeSectors:HomeSector[]=[];
  const authoredGeometries=new Map<string,ReturnType<typeof contextVillaGeometry>>(),mergedHomes:T.BufferGeometry[]=[];
  const proxySlots=new Map<number,ProxySlot>(),hiddenMatrix=new T.Matrix4().makeScale(0,0,0);
  function authored(style:ContextVillaStyle,layout?:ContextInteriorLayout){
    const key=style+':'+(layout??'far');let entry=authoredGeometries.get(key);
    if(!entry){entry=contextVillaGeometry(style,layout);authoredGeometries.set(key,entry);}return entry;
  }
  function batchGeometry(key:string,geometry:T.BufferGeometry,material:T.Material,placements:Placement[],parent:T.Group){
    if(!placements.length)return undefined;
    const batch=new T.InstancedMesh(geometry,material,placements.length);
    batch.name=key;batch.castShadow=false;batch.receiveShadow=false;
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
  function batchFor(key:string,role:Role,placements:Placement[],parent:T.Group){return batchGeometry(key+' '+role,geometries[role],instanceMaterial,placements,parent);}
  // Coarsen immutable roof/tree silhouettes, with an inexpensive lower-
  // tessellation subordinate canopy. Furnished house interiors use their own
  // smaller sectors. Base terrain and skyline remain continuously visible.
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

  // Far bodies share six true three-dimensional templates and one material.
  // Fine sectors select the matching furnished body; only the corresponding
  // proxy instance is hidden. Roofs, trees and terrain never vanish.
  const farHomes=new Map<string,HomePlacement[]>(),closeHomes=new Map<string,HomePlacement[]>();
  const append=(target:Map<string,HomePlacement[]>,key:string,p:HomePlacement)=>{
    let list=target.get(key);if(!list)target.set(key,list=[]);list.push(p);
  };
  for(const h of homePlacements){
    append(farHomes,h.style,h);
    append(closeHomes,Math.floor(h.x/48)+':'+Math.floor(h.z/48),h);
  }
  for(const [key,list] of farHomes){
    const batch=batchGeometry('Context villa proxy '+key,authored(list[0]!.style).body,homeMaterial,list,baseRoot)!;
    batch.userData.homeSeeds=list.map(h=>h.seed);
    for(let i=0;i<list.length;i++){const matrix=new T.Matrix4();batch.getMatrixAt(i,matrix);proxySlots.set(list[i]!.seed,{mesh:batch,index:i,matrix});}
  }
  function mergeHomeSector(name:string,list:HomePlacement[],glass=false){
    // Shared authored templates are compiled into one body and one glass
    // draw per close sector. No per-house materials or draw calls, and the
    // low horizon remains true instancing. All source triangles are retained.
    const copies=list.map(h=>{
      const template=authored(h.style,h.interior),g=(glass?template.glass!:template.body).clone();
      dummy.position.set(h.x,h.y,h.z);dummy.rotation.set(0,h.ry,0);dummy.scale.set(h.sx,h.sy,h.sz);dummy.updateMatrix();g.applyMatrix4(dummy.matrix);
      const c=g.getAttribute('color') as T.BufferAttribute;
      for(let i=0;i<c.count;i++)c.setXYZ(i,c.getX(i)*h.color.r,c.getY(i)*h.color.g,c.getZ(i)*h.color.b);
      return g;
    });
    let merged:T.BufferGeometry|null;
    try{merged=mergeGeometries(copies,false);}finally{for(const g of copies)g.dispose();}
    if(!merged)throw new Error('Estate context sector geometry merge failed '+name);
    merged.computeBoundingBox();merged.computeBoundingSphere();mergedHomes.push(merged);
    const mesh=new T.Mesh(merged,glass?glazingMaterial:homeMaterial);mesh.name=name;mesh.castShadow=false;mesh.receiveShadow=false;
    mesh.userData.homeSeeds=list.map(h=>h.seed);if(glass)mesh.renderOrder=1;return mesh;
  }
  for(const [key,list] of closeHomes){
    const group=new T.Group();group.name='Context furnished homes '+key;group.visible=false;detailRoot.add(group);
    const body=mergeHomeSector('Context villa furnished '+key,list),glass=mergeHomeSector('Context villa glazing '+key,list,true);
    group.add(body,glass);
    const bounds=body.geometry.boundingBox!.clone();
    if(!bounds.isEmpty())homeSectors.push({group,bounds,near:false,seeds:list.map(h=>h.seed)});
  }
  let disposed=false;
  return {
    root,
    update(camera:T.Camera,quality:Quality,lodDistance?:GraphicsOverrides['lodDistance']){
      if(disposed)return;
      const far=(camera as T.PerspectiveCamera).far;
      farUniform.value=Number.isFinite(far)&&far>0?far:95;
      const radius=lodDistance==='off'?Infinity:lodDistance==='near'?30:lodDistance==='balanced'?55:lodDistance==='far'?85:
        quality==='ultra'?105:quality==='high'?75:quality==='medium'?42:0;
      const {x,z}=camera.position;
      const homeRadius=lodDistance==='off'?Infinity:lodDistance==='near'?30:lodDistance==='balanced'?50:lodDistance==='far'?80:
        quality==='ultra'?80:quality==='high'?58:quality==='medium'?32:0;
      for(const detail of homeSectors){
        const {min,max}=detail.bounds,dx=Math.max(min.x-x,0,x-max.x),dz=Math.max(min.z-z,0,z-max.z);
        const range=homeRadius+(detail.near&&homeRadius>0?3:0);
        const near=homeRadius>0&&dx*dx+dz*dz<=range*range;
        if(near===detail.near)continue;
        detail.near=near;detail.group.visible=near;
        for(const seed of detail.seeds){
          const slot=proxySlots.get(seed)!;slot.mesh.setMatrixAt(slot.index,near?hiddenMatrix:slot.matrix);slot.mesh.instanceMatrix.needsUpdate=true;
        }
      }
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
      for(const g of authoredGeometries.values()){g.body.dispose();g.glass?.dispose();}for(const g of mergedHomes)g.dispose();
      terrainMaterial.dispose();instanceMaterial.dispose();homeMaterial.dispose();glazingMaterial.dispose();
      root.removeFromParent();root.clear();
    },
  };
}
