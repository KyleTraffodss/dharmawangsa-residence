import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildWorld} from '../src/world/index.ts';
import {ESTATE_LAYOUT} from '../src/world/estate.ts';
import {ESTATE_CONTEXT,CONTEXT_PLAYABLE_BOUNDS,CONTEXT_NATIVE_LAWN_BOUNDS,CONTEXT_OUTER_BOUNDS} from '../src/world/estate-context.ts';
import {setupEstateContext} from '../src/art/visuals/estate-context.ts';
import {setupVisuals} from '../src/art/visuals.ts';
import {SceneIndex} from '../src/game/scene.ts';

const eps=1e-5;
const near=(a,b,label,tol=eps)=>assert.ok(Math.abs(a-b)<=tol,label+': '+a+' != '+b);
const terrainRect=p=>[p.x-p.width/2,p.x+p.width/2,p.z-p.depth/2,p.z+p.depth/2];
const pieceRect=p=>[p.position[0]-p.size[0]/2,p.position[0]+p.size[0]/2,p.position[2]-p.size[2]/2,p.position[2]+p.size[2]/2];
const overlap=(a,b)=>Math.min(a[1],b[1])-Math.max(a[0],b[0])>eps&&Math.min(a[3],b[3])-Math.max(a[2],b[2])>eps;
const inside=(r,b)=>r[0]>=b[0]-eps&&r[1]<=b[1]+eps&&r[2]>=b[2]-eps&&r[3]<=b[3]+eps;
// Exact rectangle-union grid test: a missing cell cannot hide between sample points.
function covers(rects,target){
 const [a,b,c,d]=target;
 const lines=(lo,hi,axis)=>[...new Set([lo,hi,...rects.flatMap(r=>r.slice(axis,axis+2)).filter(v=>v>lo&&v<hi)])].sort((x,y)=>x-y);
 const x=lines(a,b,0),z=lines(c,d,2);
 for(let i=1;i<x.length;i++) for(let j=1;j<z.length;j++){
  const cell=[x[i-1],x[i],z[j-1],z[j]];
  if(!rects.some(r=>inside(cell,r)))return false;
 }
 return true;
}
const meshes=(root,visible=false)=>{const out=[];root[visible?'traverseVisible':'traverse'](o=>{if(o instanceof T.Mesh)out.push(o);});return out;};
const tris=m=>(m.geometry.index?.count??m.geometry.attributes.position.count)/3*(m instanceof T.InstancedMesh?m.count:1);
const triangleSum=ms=>ms.reduce((n,m)=>n+tris(m),0);
const vectorKeys=(a,fn)=>new Set(a.map(fn)).size;

test('Outer terrain joins actual native lawn and estate footprint without a missing ground cell or coplanar skirt overlap',()=>{
 const w=buildWorld(),site=ESTATE_LAYOUT.bounds,terrain=ESTATE_CONTEXT.terrain;
 const grass=terrain.filter(p=>p.kind==='grass'),roads=terrain.filter(p=>p.kind==='road');
 const lawn=w.pieces.filter(p=>/\.distant-lawn\./.test(p.id));
 assert.equal(lawn.length,4,'native distant lawn changed');
 lawn.forEach(p=>near(p.position[1]+p.size[1]/2,-.079,p.id+' lawn elevation'));
 const originalOuter=[-78,78,-76,74],originalCore=[-16,16,-13,27];
 const outer=[-250,350,-275,300];
 assert.equal(covers([[0,1,0,1]],[0,1,0,1]),true);
 assert.equal(covers([[0,.49,0,1],[.51,1,0,1]],[0,1,0,1]),false,'oracle rejects a narrow gap');
 assert.equal(covers([[0,1,0,.49],[0,1,.51,1]],[0,1,0,1]),false);
 assert.equal(grass.length,6);assert.equal(roads.length,2);assert.deepEqual(CONTEXT_NATIVE_LAWN_BOUNDS,originalOuter);assert.deepEqual(CONTEXT_OUTER_BOUNDS,outer);
 for(const [i,p] of grass.entries()){
  assert.ok([p.x,p.z,p.width,p.depth,p.y,p.seed].every(Number.isFinite));
  assert.ok(p.width>0&&p.depth>0);
  near(p.y,-.079,'context grass elevation '+i);
  const r=terrainRect(p);
  assert.ok(inside(r,outer)&&!overlap(r,site)&&!overlap(r,originalOuter),'context grass crosses existing terrain '+i);
  for(const q of grass.slice(i+1))assert.ok(!overlap(r,terrainRect(q)),'coplanar grass overlap');
 }
 // Only the existing playable original core and estate plot are reserved, not the
 // excavated basin covered by a new plane. Native lawn rectangles are actual mesh bounds.
 assert.ok(covers([...grass.map(terrainRect),...lawn.map(pieceRect),originalCore,site],outer),'terrain union contains a hole');
 const east=ESTATE_LAYOUT.roads.find(([id])=>id==='GATE')[1];
 assert.ok(roads.some(p=>{const r=terrainRect(p);return Math.abs(r[0]-east[1])<eps&&Math.abs(r[2]-east[2])<eps&&Math.abs(r[3]-east[3])<eps&&p.y===0;}),'east road visual continuation disconnected');
 assert.ok(!overlap(terrainRect(roads[0]),terrainRect(roads[1])),'coplanar asphalt overlap');
 roads.map(terrainRect).forEach((r,i)=>r.forEach((v,j)=>near(v,[[115,147,18.8,26],[147,154,-200,200]][i][j],'road junction '+i+' edge '+j)));
 for(const road of roads){assert.ok(road.width>0&&road.depth>0);near(road.y,0,'context asphalt elevation');assert.ok(!overlap(terrainRect(road),site),'context asphalt overlaps native estate');assert.ok(covers(grass.map(terrainRect),terrainRect(road)),'road extension floats above nonexistent soil');}
});

test('Context roofs, buildings and canopy envelopes stay outside unchanged native collision/interaction bounds',()=>{
 const w=buildWorld(),idx=new SceneIndex(w,{}),ext=w.zones.filter(z=>z.id.startsWith('EXT_'));
 const site=[Math.min(...ext.map(z=>z.min[0])),Math.max(...ext.map(z=>z.max[0])),Math.min(...ext.map(z=>z.min[2])),Math.max(...ext.map(z=>z.max[2]))];
 assert.deepEqual(site,[-16,115,-42,70]);assert.deepEqual(CONTEXT_PLAYABLE_BOUNDS,site);
 assert.deepEqual(ESTATE_LAYOUT.bounds,[35,115,-42,70]);assert.deepEqual(w.spawn,[0,0,19]);
 assert.deepEqual(idx.keepInside([1e6,0,1e6]),[114.98,0,69.98]);
 assert.deepEqual(idx.keepInside([-1e6,0,-1e6]),[-15.98,0,-41.98]);
 const {buildings,trees}=ESTATE_CONTEXT,outer=[-250,350,-275,300];
 assert.equal(buildings.length,46);assert.equal(trees.length,57);
 const allSeeds=[...ESTATE_CONTEXT.terrain,...buildings,...trees].map(p=>p.seed);assert.equal(new Set(allSeeds).size,allSeeds.length);
 assert.ok(vectorKeys(buildings,p=>[p.height,p.width,p.depth,p.roofHeight].join('/'))>=buildings.length*.65,'repeated building silhouette');
 assert.ok(vectorKeys(trees,p=>[p.height,p.width].join('/'))>=trees.length*.65,'repeated tree silhouette');
 assert.ok(new Set(buildings.map(p=>p.roof)).size>=3,'roof shape variation');
 const outside=(r,label)=>{
  assert.ok(inside(r,outer)&&!overlap(r,site),'context envelope intrudes into playable bounds '+label+' '+r);
 };
 const roofs=[],crowns=[];
 for(const [i,p] of buildings.entries()){
  assert.ok([p.x,p.z,p.width,p.depth,p.height,p.roofHeight,p.rotation,p.seed].every(Number.isFinite));assert.ok(p.width>0&&p.depth>0&&p.height>0&&p.roofHeight>=0);
  const a=Math.abs(Math.cos(p.rotation)),b=Math.abs(Math.sin(p.rotation)),x=(a*p.width+b*p.depth)/2,z=(b*p.width+a*p.depth)/2;
  const r=[p.x-x,p.x+x,p.z-z,p.z+z];outside(r,'building '+i);roofs.push(r);
 }
 for(const [i,p] of trees.entries()){
  assert.ok([p.x,p.z,p.width,p.height,p.seed].every(Number.isFinite)&&p.width>0&&p.height>0);
  const r=[p.x-p.width/2,p.x+p.width/2,p.z-p.width/2,p.z+p.width/2];outside(r,'tree '+i);crowns.push(r);
 }
 for(const [i,r] of roofs.entries()){
  assert.ok(roofs.slice(i+1).every(q=>!overlap(r,q)),'adjacent backdrop building overlap');
  assert.ok(crowns.every(q=>!overlap(r,q)),'tree intersects roof footprint');
 }
 for(const r of [...roofs,...crowns])assert.ok(ESTATE_CONTEXT.terrain.filter(p=>p.kind==='road').every(p=>!overlap(r,terrainRect(p))),'backdrop obstructs outside road');
 assert.ok(!w.pieces.some(p=>p.id.includes('estate.context')||p.id.includes('estate-context'))&&!w.entities.some(p=>p.id.includes('estate.context'))&&!w.zones.some(z=>z.id.includes('CONTEXT')),'backdrop accidentally native');
 for(const p of [buildings[0],trees[0]]){
  assert.equal(idx.portableSafe([p.x,0,p.z]),false);
  assert.ok([...idx.around(p.x,p.z,.2)].every(b=>!/estate[.-]context/.test(b.piece.id)),'visual context collision');
 }
});

test('Real backdrop batches are deterministic, frustum-cullable and capped, with distinct base and High detail tiers',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),first=setupEstateContext(scene),second=setupEstateContext(new T.Scene());
 try{
  const root=first.root,terrain=root.getObjectByName('Estate context terrain'),base=root.getObjectByName('Estate context silhouettes'),detail=root.getObjectByName('Estate context near details');
  assert.equal(root.name,'estate-context');assert.ok(terrain&&base&&detail);assert.ok(scene.children.includes(root));
  const signature=r=>meshes(r).map(m=>[m.name,Array.from(m.geometry.attributes.position.array),m instanceof T.InstancedMesh?Array.from(m.instanceMatrix.array):m.position.toArray(),m instanceof T.InstancedMesh&&m.instanceColor?Array.from(m.instanceColor.array):null]);
  assert.deepEqual(signature(root),signature(second.root),'geometry or instances differ between builds');
  root.updateMatrixWorld(true);
 const terrainMeshes=meshes(terrain);assert.equal(terrainMeshes.length,ESTATE_CONTEXT.terrain.length);
 for(const [i,p] of ESTATE_CONTEXT.terrain.entries()){
  const m=terrainMeshes.find(m=>m.name==='Context '+p.kind+' '+p.seed);assert.ok(m,'missing actual ground '+i);
  const b=new T.Box3().setFromObject(m),r=terrainRect(p);
  [b.min.x,b.max.x,b.min.z,b.max.z].forEach((v,j)=>near(v,r[j],m.name+' edge '+j,.0001));
  near(b.min.y,p.y,m.name+' low elevation',.0001);near(b.max.y,p.y,m.name+' high elevation',.0001);
  assert.ok(m.geometry.attributes.color?.count===m.geometry.attributes.position.count,'no world-space terrain color');
 }
 const instances=meshes(base);assert.ok(instances.length>0&&instances.every(m=>m instanceof T.InstancedMesh&&m.count>0&&m.instanceColor&&m.boundingSphere?.radius>0),'base is not bounded instancing');
  assert.ok(meshes(root).every(m=>m.frustumCulled&&!m.castShadow&&!m.receiveShadow&&m.geometry.attributes.position.count>=3&&m.geometry.attributes.normal?.count>0&&m.material.fog===true),'expensive shadow or missing renderable geometry');
  const shaders=[...new Set(meshes(root).map(m=>m.material))].map(m=>{
  const shader={uniforms:{},fragmentShader:'#include <common>\n#include <fog_fragment>'};m.onBeforeCompile(shader,null);assert.match(shader.fragmentShader,/uEstateBackdropFar/);assert.match(shader.fragmentShader,/mix\(gl_FragColor\.rgb,fogColor,smoothstep/);return shader;
 });
 const nativeEnvelope=CONTEXT_PLAYABLE_BOUNDS,matrix=new T.Matrix4(),box=new T.Box3();
 for(const m of meshes(root).filter(m=>m instanceof T.InstancedMesh)){
  m.geometry.computeBoundingBox();
  for(let i=0;i<m.count;i++){
   m.getMatrixAt(i,matrix);box.copy(m.geometry.boundingBox).applyMatrix4(matrix).applyMatrix4(m.matrixWorld);
   const r=[box.min.x,box.max.x,box.min.z,box.max.z];assert.ok(!overlap(r,nativeEnvelope),'actual render instance inside playable envelope '+m.name+' '+i);
  }
 }
 const total=triangleSum(meshes(root));
  assert.ok(total>0&&total<=25000,'context CPU triangle budget '+total);
  camera.position.set(112,2,22);camera.far=95;
  first.update(camera,'low');shaders.forEach(s=>assert.equal(s.uniforms.uEstateBackdropFar.value,95));
  assert.ok(meshes(terrain,true).length>0&&meshes(base,true).length===instances.length&&meshes(detail,true).length===0,'Low lost horizon or renders detail');
  const low=meshes(root,true),lowTris=triangleSum(low);const lowPlain=low.filter(m=>!(m instanceof T.InstancedMesh)).length,lowInstances=low.filter(m=>m instanceof T.InstancedMesh).reduce((n,m)=>n+m.count,0);assert.equal(lowPlain,8);assert.equal(lowInstances,263);assert.equal(lowPlain+lowInstances,271);
  assert.equal(low.length,28,'Low context batch count');assert.equal(lowTris,12900,'Low context geometry unchanged');assert.ok(low.length<=50&&lowTris<=15000,'Low CPU mesh/triangle budget '+low.length+'/'+lowTris);
  camera.far=190;first.update(camera,'high');shaders.forEach(s=>assert.equal(s.uniforms.uEstateBackdropFar.value,190));
  const high=meshes(root,true);const highPlain=high.filter(m=>!(m instanceof T.InstancedMesh)).length,highInstances=high.filter(m=>m instanceof T.InstancedMesh).reduce((n,m)=>n+m.count,0);assert.equal(highPlain,8);assert.equal(highInstances,551);assert.equal(highPlain+highInstances,559);
  assert.equal(high.length,45,'High context batch count');assert.equal(triangleSum(high),24108,'High context geometry unchanged');assert.ok(meshes(detail,true).length===meshes(detail).length&&meshes(detail,true).length>0&&high.length>low.length&&triangleSum(high)>lowTris&&high.length<=67,'High LOD/count budget');
  camera.position.set(1e4,2,1e4);
  first.update(camera,'medium');assert.equal(meshes(detail,true).length,0,'far Medium detail remains visible');
  first.update(camera,'high','near');assert.equal(meshes(detail,true).length,0,'explicit Custom near should override High');
  first.update(camera,'low','off');assert.equal(meshes(detail,true).length,meshes(detail).length,'explicit Custom off not full detail');
  first.update(camera,'ultra');assert.equal(meshes(detail,true).length,meshes(detail).length,'Ultra detail missing');
  assert.ok(meshes(base,true).length===instances.length&&meshes(terrain,true).length>0,'distance tier hides base continuity');
 }finally{first.dispose();second.dispose();}
 assert.equal(scene.getObjectByName('estate-context'),undefined);
});

test('Production setupVisuals owns and updates a single context root and disposes each actual resource once',async()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),w=buildWorld(),native=JSON.stringify(w),visuals=setupVisuals(scene,null,w);
 const root=scene.getObjectByName('estate-context');assert.ok(root);
 const all=meshes(root);assert.equal(all.filter(m=>m instanceof T.InstancedMesh).length,37);assert.equal(new Set(all.map(m=>m.geometry)).size,13);assert.equal(new Set(all.map(m=>m.material)).size,2);
 const resources=[...new Set([...all.filter(m=>m instanceof T.InstancedMesh),...all.map(m=>m.geometry),...all.flatMap(m=>Array.isArray(m.material)?m.material:[m.material])])],counts=new Map();
 for(const r of resources)r.addEventListener('dispose',()=>counts.set(r,(counts.get(r)??0)+1));
 const details=root.getObjectByName('Estate context near details');
 try{
  await visuals.ready;camera.position.set(1e4,2,1e4);
  const frame=(quality,enabled,lodDistance)=>visuals.update({hour:12,weather:'clear',running:false},1/60,camera,quality,undefined,{enabled,lodDistance});
  frame('low',true,'off');assert.ok(meshes(details,true).length>0);
  frame('low',false,'off');assert.equal(meshes(details,true).length,0);
  assert.equal(scene.children.filter(o=>o.name==='estate-context').length,1);
  assert.equal(JSON.stringify(w),native,'visual context changed authoritative native geometry or zones');
 }finally{visuals.dispose();visuals.dispose();}
 assert.equal(scene.getObjectByName('estate-context'),undefined);
 assert.equal(counts.size,resources.length,'context resource leak');
 assert.ok([...counts.values()].every(n=>n===1),'context resource double dispose');
});

test('Boundary and gate-pier footings close the verified 55 mm ground gap without adding collisions or covering roads',()=>{
 const w=buildWorld(),parents=w.pieces.filter(p=>/^estate\.(boundary|gate-pier)\./.test(p.id)),footings=w.pieces.filter(p=>p.id.startsWith('estate.continuity.footing.'));
 const base=w.pieces.filter(p=>/^estate\.base(?:\.|-)/.test(p.id)),roads=ESTATE_LAYOUT.roads.map(r=>r[1]);
 assert.equal(parents.length,8);assert.equal(footings.length,8);
 const expectedArea=80*112-7.3*12.3;
 const rects=base.map(pieceRect),area=rects.reduce((n,r)=>n+(r[1]-r[0])*(r[3]-r[2]),0);
 near(area,expectedArea,'native base area');
 for(const [i,r] of rects.entries())for(const q of rects.slice(i+1))assert.ok(!overlap(r,q),'native base overlap');
 for(const p of parents){
  const f=footings.find(f=>f.id==='estate.continuity.footing.'+p.id);assert.ok(f,p.id+' missing footing');
  assert.equal(f.collider,false);assert.equal(f.material,'concrete');assert.equal(f.zone,p.zone);
  const r=pieceRect(f);r.forEach((v,i)=>near(v,pieceRect(p)[i],p.id+' footing edge '+i));
  near(f.position[1]+f.size[1]/2,0,p.id+' footing top');
  near(f.position[1]-f.size[1]/2,-.056,p.id+' footing base');
  near(p.position[1]-p.size[1]/2,0,p.id+' upper joint');
  assert.ok(covers(rects,r),p.id+' partly unsupported by native base');
  assert.ok(roads.every(q=>!overlap(r,q)),p.id+' footing occupies carriageway');
 }
});
