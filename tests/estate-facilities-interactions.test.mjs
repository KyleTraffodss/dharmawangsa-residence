import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {makeGame} from '../src/game/index.ts';
import {HEIGHT,RADIUS} from '../src/game/scene.ts';
import {pieceOwners} from '../src/game/geometry.ts';
import {reach} from './qa/probes.mjs';
import {wait,faceObject} from './qa/play.mjs';

const clubhouse='facility.clubhouse.',park='facility.park.',pool='facility.pool.';
const seats=[clubhouse+'lounge.sofa',...Array.from({length:4},(_,i)=>clubhouse+'meeting.chair.'+Math.floor(i/2)+'.'+i%2),
 clubhouse+'restroom.wc',park+'bench.north',park+'bench.south',park+'bench.pavilion',pool+'chaise.0',pool+'chaise.1'];
const doors=[clubhouse+'storage.door.west',clubhouse+'storage.door.east'];
const water=[clubhouse+'restroom.sink',clubhouse+'restroom.tap',clubhouse+'restroom.flush',pool+'shower'];
const lights=[clubhouse+'lounge.light',clubhouse+'meeting.light',clubhouse+'restroom.light',park+'pavilion.light'];
const all=[...seats,...doors,...water,...lights];
const near=(a,b,tol=.015)=>Math.hypot(...a.map((x,i)=>x-b[i]))<tol;
function find(g,id){const e=g.scene.byId.get(id);assert.ok(e,'Missing public fixture '+id);return e;}
function use(g,id,verb,delay=.25){
 const e=find(g,id),r=reach(g,e,{allowOpening:false});assert.ok(r,'Fixture has no valid standing/ray target '+id);
 assert.equal(g.target?.id,id);assert.ok(g.actions.some(a=>a.id===verb),verb+' not offered '+id);
 const result=g.act(verb);assert.ok(result.ok&&result.id===id,verb+' failed '+id+' '+result.message);wait(g,delay);return e;
}
test('Public estate has 21 new real mesh-bound fixtures with no duplicate owners or unknown materials',()=>{
 const w=buildWorld(),byId=new Map(w.entities.map(e=>[e.id,e])),pieces=new Map(w.pieces.map(p=>[p.id,p])),owners=pieceOwners(w);
 assert.equal(all.length,21);assert.equal(new Set(all).size,21);
 for(const id of all){
  const e=byId.get(id);assert.ok(e&&e.pieces?.length,'Actual authored fixture missing '+id);
  assert.ok(w.zones.some(z=>z.id===e.zone));
  for(const pid of e.pieces){
   const p=pieces.get(pid);assert.ok(p&&p.parent===id&&p.role==='FUNCTIONAL','Detached mesh '+pid);
   assert.equal(owners.get(pid)?.id,id);assert.ok(w.palette[p.material],'Unknown material '+pid);
  }
 }
 for(const id of lights)assert.ok(byId.get(id).pieces.some(p=>w.palette[pieces.get(p).material]?.emissive),'Light has no actual luminous fixture '+id);
 for(const id of ['facility.pool.steps','facility.pool.swim','facility.pool.lamp','facility.pool.pump'])assert.ok(byId.get(id),'Existing pool function lost '+id);
 for(const e of w.entities.filter(e=>/^facility\.park\.lamp\.inspect|^estate\.streetlamp\.inspect/.test(e.id)))assert.equal(e.kind,'inspect','Public automated lamp should stay automatic');
});
test('All 11 public seats are reachable through real game ray and return to exact safe dry exits; both loungers also lie',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());
 for(const id of seats){
  const e=use(g,id,'sit',.05);
  assert.equal(g.walker.seat?.id,id);assert.equal(g.player.mode,'seated');assert.ok(near(g.player.position,e.anchor,.015),'Seat anchor wrong '+id);
  const exit=g.act('stand');assert.ok(exit.ok&&exit.verb==='stand','Cannot stand '+id);
  assert.ok(near(g.player.position,e.exit,.018),'Authored exit failed '+id+' actual '+g.player.position);
  assert.ok(!g.walker.seat&&!g.scene.blocked(g.player.position,HEIGHT,RADIUS)&&!g.scene.inPool(g.player.position[0],g.player.position[2]));
  assert.ok(g.player.grounded,'Exit lost support '+id);
 }
 for(const id of [pool+'chaise.0',pool+'chaise.1']){
  const e=find(g,id);assert.ok(g.teleport(e.exit));assert.ok(faceObject(g,e,g.scene)&&g.actions.some(a=>a.id==='lie'));
  assert.ok(g.act('lie').ok);assert.equal(g.player.mode,'lying');assert.ok(g.act('stand').ok);assert.ok(near(g.player.position,e.exit,.018));
 }
});
test('Two actual central clubhouse cupboard hinges open and close, with swept collision clear of the meeting furniture',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());
 for(const id of doors){
  const e=find(g,id),start=g.scene.boxes.get(id).map(b=>[...b.center]);
  for(let i=0;i<=20;i++){
   const swept=g.scene.nextBoxes(e,{...g.objects[id],current:i/20});
   for(const b of swept.filter(b=>b.piece.collider))for(const other of g.scene.around(b.center[0],b.center[2],1.2)){
    if(other.piece.collider&&!/storage-/.test(other.piece.id))assert.ok(!b.overlaps(other,.001),'Cabinet door crosses '+other.piece.id+' at '+i);
   }
  }
  use(g,id,'open',1.6);assert.ok(g.objects[id].current>.98,'Door obstructed on actual interaction '+id);
  assert.ok(g.scene.boxes.get(id).some((b,i)=>!near(b.center,start[i],.20)),'Actual leaf did not move '+id);
  use(g,id,'close',1.6);assert.ok(g.objects[id].current<.02,'Could not close cupboard '+id);
 }
});
test('Restroom drain and tap genuinely fill and empty water, toilet timed flush completes, and shower works on the dry deck',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());
 const drain=clubhouse+'restroom.sink',tap=clubhouse+'restroom.tap',flush=clubhouse+'restroom.flush',shower=pool+'shower';
 assert.equal(g.objects[drain].value,1);
 use(g,drain,'close',.6);use(g,tap,'toggle',3.1);
 assert.ok(g.objects[tap].current>.95&&g.objects[drain].fill>.24,'Actual linked basin did not fill');
 assert.equal(g.objects[tap].fill,g.objects[drain].fill);
 use(g,tap,'toggle',.5);use(g,drain,'open',2.8);assert.ok(g.objects[drain].fill<.015,'Drain did not empty basin');
 use(g,flush,'flush',.4);assert.ok(g.objects[flush].timer>0&&g.objects[flush].value===1);
 wait(g,3.2);assert.equal(g.objects[flush].timer,0);assert.ok(g.objects[flush].finished);
 const e=find(g,shower),lamp=g.objects[pool+'lamp'].value,pump=g.objects[pool+'pump'].value;
 assert.ok(g.teleport([90.6,.035,28.55])&&g.zone?.id==='EXT_FACILITY_POOL'&&!g.scene.inPool(90.6,28.55));
 assert.ok(faceObject(g,e,g.scene)&&g.actions.some(a=>a.id==='toggle'));assert.ok(g.act('toggle').ok);wait(g,1.4);assert.ok(g.objects[shower].current>.95);
 assert.ok(g.act('adjust').ok);wait(g,.7);assert.ok(g.objects[shower].value<1&&g.objects[shower].value>0);
 assert.ok(g.act('toggle').ok);wait(g,1.4);assert.ok(g.objects[shower].current<.02);
 assert.equal(g.objects[pool+'lamp'].value,lamp);assert.equal(g.objects[pool+'pump'].value,pump);
});
test('Four manually switched public room/pavilion lights are independent native emissive circuits',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());
 for(const id of lights){
  const before=Object.fromEntries(lights.map(k=>[k,g.objects[k].value]));
  use(g,id,'toggle',1.4);assert.equal(g.objects[id].value,1-before[id]);assert.ok(Math.abs(g.objects[id].current-g.objects[id].value)<.02);
  for(const other of lights.filter(k=>k!==id))assert.equal(g.objects[other].value,before[other]);
 }
});
