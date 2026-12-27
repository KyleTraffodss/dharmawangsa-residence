import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {makeLowVehicleBatch} from '../src/art/vehicles/low-batch.ts';
import {makeCarModel} from '../src/art/vehicles/car.ts';
import {makeMotorModel} from '../src/art/vehicles/motor.ts';
import {makeVehicleVisuals} from '../src/art/vehicles/index.ts';

const meshes=root=>{const a=[];root.traverseVisible(o=>{if(o instanceof T.Mesh&&(!(o instanceof T.InstancedMesh)||o.count>0))a.push(o);});return a;};
const triangles=ms=>ms.reduce((n,m)=>n+(m.geometry.index?.count??m.geometry.getAttribute('position').count)/3*(m instanceof T.InstancedMesh?m.count:1),0);
function bounds(root){
 root.updateMatrixWorld(true);
 const map=new Map(),p=new T.Vector3();
 for(const m of meshes(root)){
  const key=m.parent.uuid+'/'+m.material.uuid;
  let b=map.get(key);if(!b)map.set(key,b=new T.Box3());
  const a=m.geometry.getAttribute('position');
  for(let i=0;i<a.count;i++)b.expandByPoint(p.fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld));
 }
 return map;
}
function equalBounds(a,b){
 assert.deepEqual([...a.keys()].sort(),[...b.keys()].sort());
 for(const [k,box] of a){const other=b.get(k);assert.ok(box.min.distanceTo(other.min)<1e-5&&box.max.distanceTo(other.max)<1e-5,'world bounds changed '+k);}
}
for(const [kind,make,expected] of [
 ['car',makeCarModel,{stats:{batches:34,sourceMeshes:164,drawObjectsSaved:130},counts:[[173,45,9750],[166,42,8846]]}],
 ['motor',makeMotorModel,{stats:{batches:22,sourceMeshes:78,drawObjectsSaved:56},counts:[[94,38,8848],[77,31,7540]]}]
])test('Lossless Low rigid batches preserve exact '+kind+' geometry, moving group transforms, transparent objects and disposal',()=>{
 const model=make(),root=model.group,batch=makeLowVehicleBatch(root);
 try{
  assert.deepEqual(batch.stats,expected.stats);
  const generated=[];root.traverse(o=>{if(o.name==='vehicle-low-rigid-batch')generated.push(o);});
  assert.equal(generated.length,expected.stats.batches);
  const parents=generated.map(m=>m.parent);
  const sourceGeos=new Set();root.traverse(o=>{if(o instanceof T.Mesh&&!generated.includes(o))sourceGeos.add(o.geometry);});
  let sourceDisposals=0,generatedDisposals=0;
  for(const g of sourceGeos)g.addEventListener('dispose',()=>sourceDisposals++);
  for(const m of generated)m.geometry.addEventListener('dispose',()=>generatedDisposals++);
  [true,false,true].forEach((occupied,i)=>{
   batch.setEnabled(false);
   model.update({id:'probe',kind,position:[12.1,0,-18.2],yaw:i*.4+.2,speed:4.2,steering:.19+i*.03,wheelRotation:.58*i+.2,suspension:.015*i,occupied});
   const before=meshes(root),originalBounds=bounds(root),glass=before.filter(m=>m.material.transparent);
   const sourceParents=glass.map(m=>m.parent),matrices=parents.map(p=>{p.updateWorldMatrix(true,false);return [...p.matrixWorld.elements];});
   const [n0,n1,tri]=expected.counts[occupied?0:1];
   assert.equal(before.length,n0);assert.equal(triangles(before),tri);
   batch.setEnabled(true);
   const after=meshes(root);
   assert.equal(after.length,n1);assert.equal(triangles(after),tri);
   equalBounds(originalBounds,bounds(root));
   assert.deepEqual(after.filter(m=>m.material.transparent),glass);
   glass.forEach((m,k)=>assert.equal(m.parent,sourceParents[k]));
   parents.forEach((p,k)=>{p.updateWorldMatrix(true,false);assert.deepEqual([...p.matrixWorld.elements],matrices[k]);assert.equal(generated[k].parent,p);});
   batch.setEnabled(false);assert.deepEqual(meshes(root),before);
  });
  batch.dispose();batch.dispose();
  assert.equal(generatedDisposals,expected.stats.batches);assert.equal(sourceDisposals,0);
  assert.ok(generated.every(m=>m.parent===null));
 }finally{batch.dispose();model.dispose();}
});
test('Actual vehicle visual integration restores High and custom-off detailed meshes and disposes generated geometry once',()=>{
 const scene=new T.Scene(),visual=makeVehicleVisuals(scene),state={id:'probe',kind:'car',position:[0,0,0],yaw:0,speed:1,steering:.2,wheelRotation:.4,suspension:.015,occupied:true},camera={x:0,y:2,z:3};
 try{
  visual.update([state],camera,'low');assert.equal(meshes(scene).length,45);assert.equal(triangles(meshes(scene)),9750);
  let disposed=0;const generated=[];scene.traverse(o=>{if(o.name==='vehicle-low-rigid-batch'){generated.push(o);o.geometry.addEventListener('dispose',()=>disposed++);}});
  assert.equal(generated.length,34);
  visual.update([state],camera,'high');assert.equal(meshes(scene).length,173);assert.equal(triangles(meshes(scene)),9750);
  visual.update([state],camera,'low','off');assert.equal(meshes(scene).length,173);
  visual.update([state],camera,'low');assert.equal(meshes(scene).length,45);
  visual.update([],camera,'low');assert.equal(disposed,34);
  visual.dispose();assert.equal(disposed,34);assert.equal(scene.children.length,0);
 }finally{visual.dispose();}
});

test('Rebuilt vehicle geometry fits metre-scale envelopes, contacts ground, and shares physical steering/spin signs',()=>{
 const pos=new T.Vector3(), localBounds=root=>{
  root.updateMatrixWorld(true);const b=new T.Box3();
  root.traverseVisible(m=>{if(m instanceof T.Mesh){
   const v=m.geometry.getAttribute('position');
   for(let i=0;i<v.count;i++)b.expandByPoint(pos.fromBufferAttribute(v,i).applyMatrix4(m.matrixWorld));
  }});return b;
 };
 for(const [kind,make,cap] of [['car',makeCarModel,[2.07,1.64,4.26]],['motor',makeMotorModel,[.70,1.70,1.94]]]){
  const model=make(),state={id:'geometry',kind,position:[0,0,0],yaw:0,speed:0,steering:0,wheelRotation:.7,suspension:0,occupied:false};
  try{
   model.update(state);const b=localBounds(model.group),size=b.getSize(new T.Vector3());
   assert.ok(b.min.y>=-.002&&b.min.y<.009,'wheel ground contact');
   assert.ok(size.x<=cap[0]&&size.y<=cap[1]&&size.z<=cap[2],'vehicle dimensional envelope');
   const rider=model.group.getObjectByName(kind==='car'?'car-driver':'motor-rider');
   assert.equal(rider.visible,false);
   model.update({...state,occupied:true,steering:.3});
   assert.equal(rider.visible,true);
   const steer=model.group.getObjectByName(kind==='car'?'car-wheel-front-right':'motor-front-steer');
   assert.ok(Math.abs(steer.rotation.y+.3)<1e-8,'front wheel points in physical turn direction');
   const spin=kind==='car'?steer.getObjectByName('wheel-spin'):model.group.getObjectByName('motor-front-spin');
   assert.ok(Math.abs(spin.rotation.x+.7)<1e-8,'wheel tread rolls forward');
   assert.ok(model.group.getObjectByName(kind==='car'?'car-wheel-rear-left':'motor-rear-spin'));
  }finally{model.dispose();}
 }
});
test('Low proxy and intermediate tier bound distant GPU work while occupied player remains detailed',()=>{
 const scene=new T.Scene(),visual=makeVehicleVisuals(scene);
 const state={id:'far-probe',kind:'car',position:[0,0,0],yaw:0,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:false};
 try{
  visual.update([state],{x:0,y:2,z:3},'low'); const near=meshes(scene),nearTriangles=triangles(near);
  assert.ok(near.length<=45&&nearTriangles<=10000);
  visual.update([state],{x:0,y:2,z:20},'low');const mid=meshes(scene);
  assert.ok(mid.length<near.length&&triangles(mid)<nearTriangles);
  visual.update([state],{x:0,y:2,z:80},'low');const far=meshes(scene);
  assert.ok(far.every(o=>o instanceof T.InstancedMesh));
  assert.ok(far.length<=10&&triangles(far)<500);
  visual.update([{...state,occupied:true}],{x:0,y:2,z:80},'low');
  assert.ok(meshes(scene).some(o=>!(o instanceof T.InstancedMesh)));
 }finally{visual.dispose();}
});

test('Front and rear vehicle LEDs are the exposed first surfaces, not clipped inside coachwork',()=>{
 const m=makeCarModel();
 try{
  m.update({id:'lamp-probe',kind:'car',position:[0,0,0],yaw:0,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:false});
  m.group.updateMatrixWorld(true);
  for(const [x,y,from,name] of [[.58,.871,-4,'car-front-led'],[-.58,.871,-4,'car-front-led'],[.6,.888,4,'car-rear-lamp'],[-.6,.888,4,'car-rear-lamp']]){
   const ray=new T.Raycaster(new T.Vector3(x,y,from),new T.Vector3(0,0,from<0?1:-1));
   assert.equal(ray.intersectObject(m.group,true)[0]?.object.name,name);
  }
 }finally{m.dispose();}
});

test('Native legacy aliases resolve real geometry and three moving panels leave genuine apertures',()=>{
 const model=makeCarModel(),root=model.group;
 const state={id:'hero',kind:'car',position:[0,0,0],yaw:0,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:false,headlights:false,engineOn:false,doors:{driver:0,guest:0,tailgate:0}};
 const points={
  'car.door.driver':[.905,.839,-.04],'car.door.guest':[-.905,.839,-.04],
  'car.seat.driver':[.394,.558,-.116],'car.seat.guest':[-.394,.558,-.116],
  'car.start':[.145,.946,-.635],'car.headlights':[.672,.933,-.557],
  'car.horn':[.389,.914,-.491],'car.tailgate':[0,.802,2.105]
 };
 function probe(x,y,z,dx,dz){return new T.Raycaster(new T.Vector3(x,y,z),new T.Vector3(dx,0,dz)).intersectObject(root,true)[0];}
 try{
  model.update(state);root.updateMatrixWorld(true);
  for(const [id,p] of Object.entries(points)){
   const part=root.getObjectByName(id);assert.ok(part,'missing native alias '+id);
   let bound=0;part.traverse(o=>{if(o instanceof T.Mesh)bound++});
   assert.ok(bound>0,'alias has no live visual geometry '+id);
   assert.ok(new T.Box3().setFromObject(part).distanceToPoint(new T.Vector3(...p))<.001,'hit point not on visual geometry '+id);
  }
  const left=probe(-2,.7,-.23,1,0),right=probe(2,.7,-.23,-1,0),rear=probe(0,.82,4,0,-1);
  assert.equal(left?.object.name,'car-door-guest-skin');
  assert.equal(right?.object.name,'car-door-driver-skin');
  assert.equal(rear?.object.name,'car-tailgate-skin');
  const lamp=root.getObjectByName('car-front-led'),off=lamp.material.emissiveIntensity;
  model.update({...state,headlights:true,engineOn:true,passenger:true,doors:{driver:1,guest:1,tailgate:1}});root.updateMatrixWorld(true);
  assert.ok(root.getObjectByName('car.door.guest').rotation.y<-.9);
  assert.ok(root.getObjectByName('car.door.driver').rotation.y>.9);
  assert.ok(root.getObjectByName('car.tailgate').rotation.x<-1.3);
  assert.ok(Math.abs(probe(-2,.7,-.23,1,0).point.x)<.15,'door opening blocked by old shell');
  assert.ok(Math.abs(probe(2,.7,-.23,-1,0).point.x)<.15,'door opening blocked by old shell');
  assert.ok(probe(0,.82,4,0,-1).point.z<.2,'hatch opening blocked by old shell');
  assert.ok(lamp.material.emissiveIntensity>off+.5);
  assert.equal(root.getObjectByName('car-passenger').visible,true);
  model.update(state);root.updateMatrixWorld(true);
  assert.equal(probe(2,.7,-.23,-1,0)?.object.name,'car-door-driver-skin');
  assert.equal(probe(0,.82,4,0,-1)?.object.name,'car-tailgate-skin');
  assert.equal(lamp.material.emissiveIntensity,off);
 }finally{model.dispose();}
});
test('Low rendering retains articulated state even beyond far proxy range',()=>{
 const scene=new T.Scene(),visual=makeVehicleVisuals(scene);
 const state={id:'hero',kind:'car',position:[0,0,0],yaw:0,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:false,doors:{driver:1,guest:0,tailgate:0}};
 try{
  visual.update([state],{x:0,y:2,z:85},'low');
  assert.ok(scene.getObjectByName('car.door.driver')?.rotation.y>.9);
  assert.ok(meshes(scene).some(o=>!(o instanceof T.InstancedMesh)));
  visual.update([{...state,doors:{driver:0,guest:0,tailgate:0}}],{x:0,y:2,z:85},'low');
  assert.ok(meshes(scene).every(o=>o instanceof T.InstancedMesh));
 }finally{visual.dispose();}
});
