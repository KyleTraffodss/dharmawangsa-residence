import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {makeGame,SaveStore} from '../src/game/index.ts';
import {dist} from '../src/game/geometry.ts';
import {traverse,aim,wait,faceObject} from './qa/play.mjs';
import {validateWorld} from './qa/world.mjs';
import {reach} from './qa/probes.mjs';

const world=buildWorld();
function fresh(t){
  const g=makeGame(world);t.after(()=>g.dispose());return g;
}
const item=id=>{
  const e=world.entities.find(e=>e.id===id||e.family===id);
  assert.ok(e,'Missing entity: '+id);return e;
};
function focus(g,e){
  const found=reach(g,e);
  assert.ok(found,'No line of sight: '+e.id);
  assert.equal(g.target?.id,e.id);
  return found;
}
function perform(g,id){
  const r=g.act(id);
  assert.ok(r.ok,'Failed '+id+' on '+g.target?.id+': '+r.message);
  return r;
}

test('G1 · exact runtime scene: positive geometry, valid joint references, floor volumes and all 15 named zones',()=>{
  validateWorld(world);
  const again=buildWorld();
  assert.deepEqual(world.entities.map(e=>[e.id,e.family,e.position]),again.entities.map(e=>[e.id,e.family,e.position]),'Entity IDs must survive reload');
  assert.deepEqual(world.pieces.map(p=>[p.id,p.material]),again.pieces.map(p=>[p.id,p.material]),'Unstable piece IDs/materials');
});
test('Q02/Q03/Q09 · unwarped street → pool/dive → carport → both floors → balcony → street via actual controls',async t=>{
  const g=fresh(t);await g.ready;
  const result=traverse(g,world,{laps:2});
  assert.equal(result.ascents,3);assert.equal(result.descents,3);
  assert.ok(result.walkedMetres>120);
  assert.ok(result.events.some(e=>e.verb==='swim')&&result.events.some(e=>e.verb==='exit'));
});
test('Q04 · a real closing gate reverses at the player instead of sweeping through',t=>{
  const g=fresh(t),gate=item('EXT_STREET-01');
  assert.equal(g.target?.id,gate.id);
  perform(g,'open');wait(g,1.6);
  assert.ok(g.teleport([0,0,16.69]));
  assert.ok(Math.abs(g.player.position[2]-16.69)<.05);
  assert.ok(faceObject(g,gate,g.scene));
  perform(g,'close');
  let nearest=1;
  for(let i=0;i<140;i++){
    g.step(1/60);
    for(const box of g.scene.boxes.get(gate.id))if(box.piece.collider){
      assert.ok(!box.intersects(g.player.position,g.walker.height,.283),'Gate entered body');
    }
    nearest=Math.min(nearest,g.objects[gate.id].current);
  }
  assert.ok(nearest<.9&&g.objects[gate.id].current>.97,'No physical reversal observed');
  assert.ok(g.drainEvents().some(e=>e.id===gate.id&&e.verb==='obstructed'));
});
test('Q05/Q12 · physical cup rotates, falls with Rapier, persists after new engine + validated save; throw settles',async t=>{
  const g=fresh(t);await g.ready;
  assert.equal(g.physics,'rapier','This test explicitly requires WASM initialization');
  const cup=item('GF_LIVING-12'), uid=cup.id;
  focus(g,cup);perform(g,'grab');assert.equal(g.held?.id,uid);
  perform(g,'rotate');assert.ok(Math.abs(g.objects[uid].rotation[1])>.5);
  assert.ok(g.teleport([0,0,11.5],0));
  aim(g,[0,1.65,10]);wait(g,.4);
  const before=[...g.objects[uid].position];
  perform(g,'drop');assert.equal(g.held,null);wait(g,5.25);
  const rest=g.objects[uid].position;
  assert.ok(rest[1]>=-.03&&rest[1]<.3&&before[1]-rest[1]>.6,'Cup did not settle on the path');
  assert.ok(dist(rest,cup.position)>1);
  assert.ok(!g.handling.drops.has(uid));
  Object.assign(g.environment,{hour:20.75,running:false,weather:'rain'});
  g.setSettings({...g.settings,fov:97,sfx:.21,quality:'low',reducedMotion:true});
  const door=item('GF_FOYER-01');
  focus(g,door);perform(g,'open');wait(g,1.5);
  const store=new SaveStore(),save=store.export(g.snapshot());
  const restored=fresh(t);await restored.ready;
  assert.ok(restored.restore(store.import(save)));
  assert.deepEqual(restored.objects[uid],g.objects[uid]);
  assert.equal(restored.objects[door.id].current,1);
  assert.deepEqual(restored.settings,g.settings);
  assert.deepEqual(restored.environment,g.environment);
  assert.ok(dist(restored.player.position,g.player.position)<.05);
  assert.equal(Object.keys(restored.objects).length,world.entities.length);
  assert.ok(faceObject(restored,door,restored.scene)||reach(restored,door));
  perform(restored,'close');wait(restored,1.65);
  assert.equal(restored.objects[door.id].current,0);
  focus(restored,cup);perform(restored,'grab');
  assert.ok(restored.teleport([0,0,14.8],Math.PI));
  aim(restored,[0,1.55,16.7]);wait(restored,.4);perform(restored,'throw');
  for(let i=0;i<330;i++){
    restored.step(1/60);
    const p=restored.objects[uid].position;
    assert.ok(p.every(Number.isFinite)&&p[2]<16.71,'Tunneled through closed gate');
  }
  assert.ok(!restored.handling.drops.has(uid));
  restored.reset();assert.deepEqual(restored.objects[uid].position,cup.position);
});
test('Q06/Q12 · save while seated, restore mode, stand on unobstructed floor, preserve camera settings',t=>{
  const seat=item('GF_LIVING-01'),g=fresh(t);
  focus(g,seat);perform(g,'sit');assert.equal(g.player.mode,'seated');
  const restored=fresh(t);
  assert.ok(restored.restore(g.snapshot()));assert.equal(restored.player.mode,'seated');
  assert.equal(restored.target?.id,seat.id);
  perform(restored,'stand');wait(restored,.35);
  assert.equal(restored.player.mode,'walk');
  assert.ok(!restored.scene.blocked(restored.player.position));
  assert.ok(dist(restored.player.position,seat.position)<4.5,'Stand caused a distant warp');
});
test('Q13 · failed restore leaves current world unchanged; do not apply unknown held IDs or invalid shapes',t=>{
  const g=fresh(t);perform(g,'open');wait(g,1.65);
  const valid=g.snapshot();
  for(const patch of [{version:2},{held:'not-here'},{held:'GF_FOYER-01'},{objects:{bad:{random:true}}},{objects:{foo:{value:1,current:1}}}]){
    assert.equal(g.restore({...valid,...patch}),false);
    const after=g.snapshot();after.savedAt=valid.savedAt;
    assert.deepEqual(after,valid,'Rejected import changed state');
  }
  assert.ok(!g.teleport([9000,0,0]));
});
test('Q14 · actual fixed-step input stop clears pending movement and jump; giant dt capped',t=>{
  const g=fresh(t);
  wait(g,.25,{right:1});g.step(.003,{jump:true});g.stop();
  const pos=[...g.player.position];wait(g,.25);
  assert.deepEqual(g.player.position,pos);
  assert.ok(g.player.grounded);
  g.step(40,{run:true,forward:1});
  assert.ok(dist(pos,g.player.position)<.6,'Unbounded movement after stall');
});
test('Q03 · equivalent time at 30/60/120 step submissions yields the same legal path',t=>{
  const end=[];
  for(const rate of [30,60,120]){
    const g=fresh(t);
    for(let i=0;i<rate;i++)g.step(1/rate,{right:1,forward:-.3});
    end.push(g.player.position);
  }
  assert.ok(end.every(p=>dist(p,end[0])<1e-5),'Rate-dependent movement');
});

import {container,cooking,kettle,vehicle} from './qa/routines.mjs';
test('Q05/Q12 · drawer carries the same tomato through movement and restore; bin contents recoverable',async t=>{
  const g=fresh(t);await g.ready;
  container(g,'GF_KITCHEN-04');container(g);
});
test('Q07/Q12 · tap fill, dry-start refusal, kettle cycle through restore and hot pour',async t=>{
  const g=fresh(t);await g.ready;kettle(g);
});
test('Q07 · chopping board, actual food, hob cycle and timed oven interlocks',async t=>{
  const g=fresh(t);await g.ready;cooking(g);
});
test('Q29 · parked vehicle: door, driver seat, alternate ignition/horn/lights, save, normal exit and passenger seat',async t=>{
  const g=fresh(t);await g.ready;vehicle(g);vehicle(g,'guest');
});
test('Q05/Q12/Q13 · reject off-lot imports; resume a thrown object rather than suspending it in midair',async t=>{
  const g=fresh(t);await g.ready;
  const bowl=item('GF_FOYER-07'),uid=bowl.id,invalid=g.snapshot();
  invalid.objects[uid].position=[31,10,0];
  assert.equal(g.restore(invalid),false);assert.deepEqual(g.objects[uid].position,bowl.position);
  focus(g,bowl);perform(g,'grab');assert.ok(g.teleport([0,0,14.2],0));
  aim(g,[0,1.65,11]);wait(g,.3);perform(g,'throw');wait(g,.15);
  const saved=g.snapshot(),airborne=saved.objects[uid].position;
  assert.ok(saved.objects[uid].velocity?.every(Number.isFinite));
  const next=fresh(t);await next.ready;
  assert.ok(next.restore(saved));wait(next,5.45);
  const ground=next.objects[uid].position;
  assert.ok(ground[1]<.3&&ground[1]>-.1&&dist(airborne,ground)>1,'Thrown bowl froze in the air');
  assert.ok(!next.handling.drops.has(uid));
});
test('Q08 · tub fill and drain, shower, lighted mirror, seat hinge and full flush timer',async t=>{
  const g=fresh(t);await g.ready;
  function use(key,verb,seconds=.6){
    const e=item(key);focus(g,e);
    assert.ok(g.actions.some(a=>a.id===verb),key+' / '+verb+' not offered');
    const before=structuredClone(g.objects[e.id]);
    perform(g,verb);wait(g,seconds);
    return {before,after:g.objects[e.id]};
  }
  const tap='L2_BATH-04',drain='L2_BATH-05';
  if(g.objects[item(drain).id].current)use(drain,'close');
  const filling=use(tap,'toggle',4);
  assert.ok(filling.after.fill>.18&&filling.after.fill<.26,'Tub is not accumulating water');
  const full=use(tap,'toggle').after.fill;assert.ok(full>.18);
  const saved=g.snapshot();assert.ok(g.restore(saved));wait(g,1);
  assert.equal(g.objects[item(tap).id].fill,full,'Water disappeared with drain closed');
  const empty=use(drain,'open',3);
  assert.equal(empty.after.fill,0);assert.equal(g.objects[item(tap).id].fill,0);
  use(drain,'close');
  for(const key of ['L2_BATH-03','L2_BATH-09','L2_BATH-13']){
    const on=use(key,'toggle');assert.notEqual(on.after.current,on.before.current);
    assert.equal(use(key,'toggle').after.current,on.before.current);
  }
  const toilet=world.entities.filter(e=>e.family==='L2_BATH-10');
  const lid=toilet.find(e=>e.effect==='toilet-seat'),flush=toilet.find(e=>e.effect==='flush');
  assert.ok(lid&&flush);
  assert.equal(use(lid.id,'open',1).after.current,1);
  const action=use(flush.id,'flush',.5);
  assert.ok(action.after.timer>0);wait(g,3);
  assert.equal(action.after.timer,0);assert.equal(action.after.activity,'Bersih');
  assert.equal(use(lid.id,'close',1).after.current,0);
});
