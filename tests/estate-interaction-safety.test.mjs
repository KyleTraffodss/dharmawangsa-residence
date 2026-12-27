import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {makeGame} from '../src/game/index.ts';
import {vehicleObstructsBoxes} from '../src/game/vehicles.ts';
import {reach} from './qa/probes.mjs';
test('Closing actual driveway gate reverses before sweeping into a stationary dynamic SUV',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());const gate=g.scene.byId.get('EXT_STREET-02');
 assert.ok(g.objects[gate.id].current>.99);assert.ok(g.teleport([6.9,0,12.22],-Math.PI/2));
 assert.ok(g.act('enter-vehicle').ok);const hero=g.vehicle;
 for(let i=0;i<89;i++)g.step(1/60,{forward:1});for(let i=0;i<120;i++)g.step(1/60,{jump:true});
 assert.ok(hero.position[2]>15&&hero.position[2]<19,'fixture did not occupy gate trajectory');
 assert.ok(g.act('exit-vehicle').ok);assert.ok(g.teleport([0,0,19],0));
 assert.ok(g.household.act(gate,'close',g.environment).ok);
 let obstructed=false;
 for(let i=0;i<180;i++){
  g.step(1/60,{});assert.ok(!vehicleObstructsBoxes(hero,g.scene.boxes.get(gate.id)),'gate swept through SUV body');
  if(g.drainEvents().some(e=>e.id===gate.id&&e.verb==='obstructed'))obstructed=true;
 }
 assert.ok(obstructed,'physical obstruction did not trigger');assert.equal(g.objects[gate.id].value,1);assert.ok(g.objects[gate.id].current>.99);
});
test('Failed actual cooktop placement never starts heat, food timer, or releases ingredient',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());
 const food=g.world.entities.find(e=>e.family==='GF_KITCHEN-14'&&e.kind==='carry'),hob=g.world.entities.find(e=>e.family==='GF_KITCHEN-07'&&e.effect==='cooktop');
 assert.ok(food&&hob);assert.ok(reach(g,food));assert.ok(g.act('grab').ok);
 assert.ok(g.teleport(g.world.spawn,0)); // real blocked/out-of-reach placement precondition
 const beforeHob=structuredClone(g.objects[hob.id]),beforeFood=structuredClone(g.objects[food.id]);
 const result=g.household.act(hob,'cook',g.environment);
 assert.equal(result.ok,false);assert.equal(g.held?.id,food.id);
 assert.deepEqual(g.objects[hob.id],beforeHob);assert.deepEqual(g.objects[food.id],beforeFood);
});
test('Cooking link survives save, rejects pickup while heated, cancels with heat and completes only while active',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());
 const food=g.world.entities.find(e=>e.family==='GF_KITCHEN-14'&&e.kind==='carry'),hob=g.world.entities.find(e=>e.family==='GF_KITCHEN-07'&&e.effect==='cooktop');
 assert.ok(reach(g,food));assert.ok(g.act('grab').ok);assert.ok(reach(g,hob));assert.ok(g.act('cook').ok);
 const f=()=>g.objects[food.id],heat=()=>g.objects[hob.id];
 assert.equal(f().cookingOn,hob.id);assert.ok(f().timer&&heat().timer);
 assert.equal(g.household.act(food,'grab',g.environment).ok,false);
 assert.ok(!g.household.actions(food).some(a=>a.id==='grab'));
 const saved=g.snapshot();assert.ok(g.restore(saved));assert.equal(f().cookingOn,hob.id);
 const bad=structuredClone(saved);bad.objects[food.id].cookingOn='car.start';
 const before=g.snapshot();assert.equal(g.restore(bad),false);const after=g.snapshot();after.savedAt=before.savedAt;assert.deepEqual(after,before);
 assert.ok(g.household.act(hob,'stop',g.environment).ok);
 assert.equal(f().timer,0);assert.equal(f().cookingOn,undefined);assert.equal(f().activity,'Siap dimasak');
 for(let i=0;i<1000;i++)g.step(1/60,{});
 assert.notEqual(f().activity,'Matang');assert.equal(f().finished,false);
 assert.ok(reach(g,food));assert.ok(g.act('grab').ok);assert.ok(reach(g,hob));assert.ok(g.act('cook').ok);
 for(let i=0;i<1000;i++)g.step(1/60,{});
 assert.equal(f().activity,'Matang');assert.equal(f().cookingOn,undefined);assert.equal(f().timer,0);assert.ok(f().finished);
});