import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildWorld} from '../src/world/index.ts';
import {ESTATE_GREEN_SITES} from '../src/world/estate-green-layout.ts';
import {ESTATE_CONTEXT} from '../src/world/estate-context.ts';
import {planting} from '../src/art/visuals/planting.ts';

function pieceBounds(p){
 const m=new T.Matrix4().compose(new T.Vector3(...p.position),new T.Quaternion().setFromEuler(new T.Euler(...(p.rotation??[0,0,0]))),new T.Vector3(...p.size));
 return new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5)).applyMatrix4(m);
}
test('All six native villas keep their occupied rooms, terraces and actual roof/structure outside mature tree cover including original vegetation instances',()=>{
 const w=buildWorld(),envelopes=[];
 for(const id of ['01','02','03','04','05','06']){
  for(const zone of w.zones.filter(z=>z.id.startsWith('VILLA_'+id+'_')))
   envelopes.push({id:zone.id,box:new T.Box3(new T.Vector3(...zone.min),new T.Vector3(...zone.max))});
  for(const p of w.pieces.filter(p=>p.id.startsWith('villa.'+id+'.')&&/shell-|roof|carport-(?:roof|column)/.test(p.id)))
   envelopes.push({id:p.id,box:pieceBounds(p)});
 }
 assert.ok(envelopes.length>150);
 const native=ESTATE_GREEN_SITES.filter(s=>['angsana','kamboja','areca'].includes(s.species));
 assert.ok(native.length>=26);
 // Authored tree vertices are clipped to radius, height; increase radius
 // 25cm above the max shader wind to avoid canopy movement entering a room.
 for(const e of envelopes)for(const s of native){
  const [x,y,z]=s.position;if(y+s.height<e.box.min.y||y>e.box.max.y)continue;
  const dx=Math.max(e.box.min.x-x,0,x-e.box.max.x),dz=Math.max(e.box.min.z-z,0,z-e.box.max.z);
  assert.ok(Math.hypot(dx,dz)>s.radius+.25,e.id+' overlaps mature estate tree '+s.id);
 }
 // The original planting is NOT described by EstateGreenSites. Inspect
 // actual detailed/far instance geometry, transformed by each tree's real
 // matrix (including authored yaw and scale), with a conservative wind pad.
 const scene=new T.Scene(),layer=planting(scene,{},w);
 try{
  scene.updateMatrixWorld(true);const matrix=new T.Matrix4(),world=new T.Matrix4();let checked=0;
  scene.traverse(mesh=>{
   if(!mesh.isInstancedMesh||!/kelapa|kamboja/i.test(mesh.name))return;
   mesh.geometry.computeBoundingBox();
   for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix);world.multiplyMatrices(mesh.matrixWorld,matrix);
    const cover=mesh.geometry.boundingBox.clone().applyMatrix4(world).expandByScalar(.25);
    assert.ok(!cover.isEmpty()&&[...cover.min.toArray(),...cover.max.toArray()].every(Number.isFinite),mesh.name+' invalid tree bounds');
    for(const e of envelopes)assert.ok(!cover.intersectsBox(e.box),mesh.name+' '+i+' intersects '+e.id);
    checked++;
   }
  });
  assert.ok(checked>=30,'No actual original mature foliage instances examined: '+checked);
 }finally{layer.dispose();}
 // The distant context's trees are independent again; width is the authored
 // full spread, use the *entire* width as conservative radius for offset
 // crown lobes and retain the same wind margin.
 assert.ok(ESTATE_CONTEXT.trees.length>0);
 for(const e of envelopes)for(const s of ESTATE_CONTEXT.trees){
  if(s.height<e.box.min.y)continue;
  const dx=Math.max(e.box.min.x-s.x,0,s.x-e.box.max.x),dz=Math.max(e.box.min.z-s.z,0,s.z-e.box.max.z);
  assert.ok(Math.hypot(dx,dz)>s.width+.25,e.id+' overlaps context tree '+s.seed);
 }
});
