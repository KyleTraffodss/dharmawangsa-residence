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
 ['car',makeCarModel,{stats:{batches:8,sourceMeshes:42,drawObjectsSaved:34},counts:[[64,30,2164],[60,28,1684]]}],
 ['motor',makeMotorModel,{stats:{batches:12,sourceMeshes:46,drawObjectsSaved:34},counts:[[60,26,9916],[43,19,7336]]}]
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
  visual.update([state],camera,'low');assert.equal(meshes(scene).length,30);assert.equal(triangles(meshes(scene)),2164);
  let disposed=0;const generated=[];scene.traverse(o=>{if(o.name==='vehicle-low-rigid-batch'){generated.push(o);o.geometry.addEventListener('dispose',()=>disposed++);}});
  assert.equal(generated.length,8);
  visual.update([state],camera,'high');assert.equal(meshes(scene).length,64);assert.equal(triangles(meshes(scene)),2164);
  visual.update([state],camera,'low','off');assert.equal(meshes(scene).length,64);
  visual.update([state],camera,'low');assert.equal(meshes(scene).length,30);
  visual.update([],camera,'low');assert.equal(disposed,8);
  visual.dispose();assert.equal(disposed,8);assert.equal(scene.children.length,0);
 }finally{visual.dispose();}
});
