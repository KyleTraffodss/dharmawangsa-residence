import * as T from 'three';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {buildWorld} from '../../../src/world/index.ts';
import {dynamicResolver,assembleResidence} from '../../../src/render.ts';
import {pieceOwners,editableFurniture,furnitureTint,piecePose} from '../../../src/game/geometry.ts';
import {buildDaylight,fieldGrid} from '../../../src/art/visuals/daylight.ts';
import {setupVisuals} from '../../../src/art/visuals.ts';
const world=buildWorld(),scene=new T.Scene(),camera=new T.PerspectiveCamera();
const e=Object.fromEntries(world.entities.map(e=>[e.id,e])),owners=pieceOwners(world);
const states=Object.fromEntries(world.entities.map(e=>[e.id,{current:e.initial??0,value:e.initial??0}]));
const fieldStart=performance.now(),volume=buildDaylight(world);
const fieldMs=performance.now()-fieldStart;
const g=fieldGrid;
const sample=([x,y,z])=>{
  const i=2*(Math.round(x*g.scale+g.x)+g.width*(Math.round(z*g.scale+g.z)+g.depth*Math.round(y*g.scale+g.y)));
  return {daylight:volume[i],occlusion:volume[i+1]};
};
const probes={outdoors:sample([0,1,14]),terrace:sample([-6,1,9]),window:sample([-6,1,7]),sofa:sample([-6,1,4]),interior:sample([-6,1,2]),wall:sample([12.25,1,6])};
assert(probes.outdoors.daylight>probes.terrace.daylight&&probes.terrace.daylight>probes.window.daylight&&probes.window.daylight>probes.interior.daylight);
assert(probes.wall.occlusion>probes.outdoors.occlusion);
const look=setupVisuals(scene,null,world),env={hour:14,weather:'clear',running:false};
const {resolve,dynamic}=dynamicResolver(world);
const batches=assembleResidence(scene,world,look.materials,resolve,dynamic);
const stats=batches.stats;
assert(stats.moving<dynamic.size);
const active=new Map(scene.children.filter(o=>dynamic.has(o.name)).map(o=>[o.name,o]));
const update=()=>{batches.update(states);look.update(env,.05,camera,'high',states);scene.updateMatrixWorld(true);};
update();
const masks=scene.getObjectByName('Kontak lantai'),originalMasks=masks.instanceMatrix.array.slice();
let changed=0,restored=0,kept=0,movedMasks=0;
for(const entity of Object.values(e).filter(editableFurniture)){
  const before=new Map();
  const group=[...active].filter(([id])=>owners.get(id)===entity);
  assert(group.length>0,entity.id+' no moving assembly');
  for(const [id,m] of group)before.set(id,m.material);
  const s=states[entity.id],original={...s};
  s.position=entity.position.map((n,i)=>n+[.21,0,.27][i]);s.rotation=[0,.455,0];s.tint=1;
  update();
  for(const [id,m] of group){
    const p=world.pieces.find(p=>p.id===id),tint=furnitureTint(p,entity,s);
    const pose=piecePose(p,entity,s);assert(m.position.distanceTo(new T.Vector3(...pose.position))<.0001);
    if(tint){
      changed++;assert.notEqual(m.material,before.get(id));assert.equal('#'+m.material.color.getHexString(),tint);
      assert.equal(m.material.onBeforeCompile,before.get(id).onBeforeCompile);
    }else{assert.equal(m.material,before.get(id));kept++;}
  }
  if(masks.instanceMatrix.array.some((x,i)=>x!==originalMasks[i]))movedMasks++;
  states[entity.id]=original;update();
  for(const [id,m] of group){assert.equal(m.material,before.get(id));restored++;}
  assert.deepEqual(masks.instanceMatrix.array,originalMasks);
}
assert(changed>0&&kept>0&&movedMasks>0);
let checked=0;
for(const [id,m] of active){
  const owner=owners.get(id),s=states[owner.id];s.current=.73;
}
update();
for(const [id,m] of active){
  const p=world.pieces.find(p=>p.id===id);
  const {position,rotation}=resolve(p,states);
  assert(m.position.distanceTo(new T.Vector3(...position))<.0001);
  assert(m.quaternion.angleTo(new T.Quaternion().setFromEuler(new T.Euler(...rotation)))<1e-6);
  assert(m.geometry.attributes.position.array.every(Number.isFinite));
  checked++;
}
const report={method:'Three r180, CPU object and transform tests. No browser, GPU draws, shader upload or device FPS. Exercises temporary render poses, not player edits or collision acceptance.',
  field:{size:[g.width,g.depth,g.height],bytes:volume.byteLength,buildMs:+fieldMs.toFixed(2),probes},
  meshes:{visiblePieces:stats.submitted,rawMoving:dynamic.size,batchedMoving:stats.moving,allPieceMeshes:stats.draws,poseAnchorsChecked:checked},
  editor:{allowedEntities:Object.values(e).filter(editableFurniture).length,movedMasks,tintedMeshes:changed,unaffectedMeshes:kept,restoredMeshes:restored}
};
console.log(JSON.stringify(report,null,2));
writeFileSync(new URL('../../../docs/environment/v2/scene-check.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
batches.dispose();look.dispose();scene.traverse(o=>o.geometry?.dispose());

