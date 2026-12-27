import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {makeGame} from '../src/game/index.ts';
import {vehicleContains} from '../src/game/vehicles.ts';
import {HEIGHT,RADIUS} from '../src/game/scene.ts';
import {validateWorld} from './qa/world.mjs';

test('Hero SUV is the real drivable carport vehicle, leaves via gate, brakes, exits and resumes walking',t=>{
  const world=buildWorld(),game=makeGame(world);t.after(()=>game.dispose());
  const hero=game.vehicles.find(v=>v.id==='estate.hero-car');
  assert.ok(hero);assert.deepEqual(hero.position,[8.5,.003,12.22]);
  assert.equal(hero.yaw,Math.PI);
  assert.ok(!world.pieces.some(p=>p.zone==='EXT_CARPORT'&&p.material.startsWith('car.')),'duplicate static car mesh or collider');
  const legacyIds=['car.door.driver','car.door.guest','car.seat.driver','car.seat.guest','car.tailgate','car.start','car.headlights','car.horn'];
  const initialParts=new Map();
  for(const id of legacyIds){
    const alias=world.entities.find(e=>e.id===id);
    assert.ok(alias,id+' live interaction identity lost');
    assert.ok(!(alias.pieces??[]).length,id+' duplicates geometry in the dynamic rig');
    assert.ok(game.objects[id],id+' legacy state lost');
    initialParts.set(id,[...game.scene.byId.get(id).position]);
  }
  assert.ok(game.teleport([6.9,0,12.22],-Math.PI/2));
  assert.equal(game.nearVehicle?.id,hero.id);
  assert.ok(game.actions.some(action=>action.id==='enter-vehicle'),'explicit driving action missing alongside native interactions');
  assert.ok(game.act('enter-vehicle').ok);assert.equal(game.vehicle,hero);
  const originalPosition=[...hero.position],originalYaw=hero.yaw;
  for(let i=0;i<145;i++)game.step(1/60,{forward:1});
  assert.ok(hero.position[2]>20,'failed to leave original carport through gate');
  const theta=hero.yaw-originalYaw,c=Math.cos(theta),s=Math.sin(theta);
  for(const [id,rest] of initialParts){
    const dx=rest[0]-originalPosition[0],dz=rest[2]-originalPosition[2];
    const expected=[hero.position[0]+dx*c+dz*s,hero.position[1]+rest[1]-originalPosition[1],hero.position[2]-dx*s+dz*c];
    const entity=game.scene.byId.get(id),box=game.scene.boxes.get(id)[0];
    assert.ok(Math.hypot(...expected.map((n,i)=>n-entity.position[i]))<.0001,id+' stale interaction anchor after driving');
    assert.ok(Math.hypot(...expected.map((n,i)=>n-box.center[i]))<.0001,id+' interaction ray proxy did not move');
    assert.equal(box.piece.collider,false,id+' duplicate collision body in the hero rig');
  }
  assert.equal(game.zone?.id,'EXT_STREET');
  assert.equal(game.cameraYaw,hero.yaw);assert.deepEqual(game.player.position,hero.position);
  assert.ok(hero.speed>2);assert.equal(game.act('exit-vehicle').ok,false);
  for(let i=0;i<120;i++)game.step(1/60,{jump:true});
  assert.ok(Math.abs(hero.speed)<.01);assert.ok(game.act('exit-vehicle').ok);
  assert.equal(game.vehicle,undefined);assert.equal(game.player.mode,'walk');
  assert.ok(!vehicleContains(game.player.position,hero,RADIUS));assert.ok(!game.scene.blocked(game.player.position,HEIGHT,RADIUS));
  const before=[...game.player.position];
  for(let i=0;i<12;i++)game.step(1/60,{right:1});
  assert.ok(Math.hypot(game.player.position[0]-before[0],game.player.position[2]-before[2])>.02,'walking after leaving SUV failed');
});

test('Legacy seated SUV saves retain live interaction identity and safe native stand',t=>{
  const game=makeGame(buildWorld());t.after(()=>game.dispose());
  const save=game.snapshot(); const safe={position:[7.9,0,12.22],yaw:0,pitch:0};
  save.objects['car.seat.driver']={value:0,current:0};save.resting='car.seat.driver';save.returnTo=safe;save.posture='seated';
  save.player={position:[9.066,.536,12.347],yaw:Math.PI,pitch:0};
  assert.ok(game.restore(save));assert.equal(game.player.mode,'seated');assert.equal(game.vehicle,undefined);
  assert.equal(game.walker.seat?.id,'car.seat.driver');
  const roundtrip=game.snapshot();
  assert.equal(roundtrip.resting,'car.seat.driver');
  for(const id of ['car.door.driver','car.door.guest','car.seat.driver','car.seat.guest','car.tailgate','car.start','car.headlights','car.horn'])
    assert.deepEqual(roundtrip.objects[id],save.objects[id],id+' native object state lost during restore');
  const authoredExit=[...game.walker.seat.exit]; const result=game.act('stand');
  assert.ok(result.ok);
  for(let i=0;i<15;i++)game.step(1/60,{});
  assert.equal(game.player.mode,'walk');assert.equal(game.vehicle,undefined);
  assert.ok(!game.scene.blocked(game.player.position,HEIGHT,RADIUS));
  assert.ok(!vehicleContains(game.player.position,game.vehicles.find(v=>v.id==='estate.hero-car'),RADIUS));
  assert.deepEqual(authoredExit.map(n=>Math.round(n*1000)/1000),[7.047,.003,12.283]); assert.ok(Math.hypot(game.player.position[0]-authoredExit[0],game.player.position[2]-authoredExit[2])<.01);
});
test('Physical world gate proves actual named dynamic rig mesh binding, and rejects fake/unbound entities',()=>{
  const world=buildWorld();
  assert.ok(validateWorld(world));
  const displaced={...world,entities:world.entities.map(e=>e.id==='car.horn'?{...e,position:[900,1,900]}:e)};
  assert.throws(()=>validateWorld(displaced),/Misaligned dynamic interaction: car.horn/);
  const missing={...world,entities:world.entities.filter(e=>e.id!=='car.horn')};
  assert.throws(()=>validateWorld(missing),/Incomplete native dynamic SUV bindings/);
  const fake={...world,entities:[...world.entities,{id:'car.fake',zone:'EXT_CARPORT',kind:'inspect',label:'Fake entity',position:[9,1,12]}]};
  assert.throws(()=>validateWorld(fake),/No physical mesh binding: car.fake/);
});
test('Aligned hero SUV exits and reverses back through open gate; a truly closed gate blocks',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());const h=g.vehicles.find(v=>v.id==='estate.hero-car');
 assert.ok(g.teleport([6.9,0,12.22],-Math.PI/2));assert.ok(g.act('enter-vehicle').ok);
 for(let i=0;i<145;i++)g.step(1/60,{forward:1});assert.ok(h.position[2]>20);
 for(let i=0;i<120;i++)g.step(1/60,{jump:true});assert.equal(h.speed,0);
 for(let i=0;i<300&&h.position[2]>12.4;i++)g.step(1/60,{forward:-1});assert.ok(h.position[2]<12.5,'reverse return failed');
 for(let i=0;i<120;i++)g.step(1/60,{jump:true});assert.ok(h.position[2]<13);
 g.reset();const hero=g.vehicles.find(v=>v.id==='estate.hero-car');
 const gate=g.scene.byId.get('EXT_STREET-02');g.objects[gate.id].current=g.objects[gate.id].value=0;g.scene.update(gate);
 assert.ok(g.teleport([6.9,0,12.22],-Math.PI/2));assert.ok(g.act('enter-vehicle').ok);
 for(let i=0;i<240;i++)g.step(1/60,{forward:1});
 assert.ok(hero.position[2]>13&&hero.position[2]<14.7);assert.equal(hero.speed,0);
});
test('Saved driven SUV reloads exactly parked, rejects invalid off-lot poses and preserves legacy data',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());
 assert.ok(g.teleport([6.9,0,12.22],-Math.PI/2));assert.ok(g.act('enter-vehicle').ok);
 for(let i=0;i<145;i++)g.step(1/60,{forward:1});for(let i=0;i<120;i++)g.step(1/60,{jump:true});
 const save=g.snapshot(),last=save.parkedVehicles.find(v=>v.id==='estate.hero-car');
 assert.ok(last.position[2]>20);assert.ok(g.restore(save));assert.equal(g.vehicle,undefined);
 assert.deepEqual(g.vehicles.find(v=>v.id===last.id).position,last.position);
 assert.ok(!vehicleContains(g.player.position,g.vehicles.find(v=>v.id===last.id),RADIUS));
 const bad=structuredClone(save);bad.parkedVehicles.find(v=>v.id===last.id).position=[1,0,0];
 const before=g.snapshot();assert.equal(g.restore(bad),false);
 const after=g.snapshot();after.savedAt=before.savedAt;assert.deepEqual(after,before);
});