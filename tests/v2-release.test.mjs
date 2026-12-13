/* Genuine V1 save exports. Captured on the unchanged private V1 source
 * 94de3d3e8cc2f0d5debdac7c36f9ad8122e84822 before V2 edits, without
 * reading the player's browser storage or altering the serialized saves.
 * In a separate engine, real game actions opened the pedestrian gate,
 * moved a tomato to the dining table, sat down, then stood, picked up
 * a journal and rotated it. Only setup poses used validated teleports.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {at,sha} from './qa/common.mjs';
import {wait} from './qa/play.mjs';
import {buildWorld} from '../src/world/index.ts';
import {makeGame,SaveStore} from '../src/game/index.ts';

const bytes=readFileSync(at('tests/v2-release-v1-snapshots.json.gz'));
assert.equal(sha(bytes),'900b6307d790f979d0ffd716bf41bbc29019988e70a1440338279e9fd4d8ed5e','Do not regenerate old saves from a newer build');
const fixture=JSON.parse(gunzipSync(bytes));
const {ids}=fixture;
const world=buildWorld();
const store=new SaveStore();

function equivalent(fresh,old){
  assert.equal(Object.keys(old.objects).length,523);
  for(const id of Object.keys(old.objects)){
    assert.ok(fresh.objects[id],'Lost V1 entity: '+id);
    for(const [field,value] of Object.entries(old.objects[id])){
      // The held object is recomputed in eye space; allow sub-millimetre drift only.
      const result=fresh.objects[id][field];
      if(id===old.held&&field==='position'){
        assert.ok(result&&Math.hypot(...value.map((n,i)=>n-result[i]))<.0001,'Held item moved when restoring');
      }else assert.deepEqual(result,value,id+'.'+field+' changed');
    }
  }
  for(const [name,value] of Object.entries(old.settings))assert.deepEqual(fresh.settings[name],value,'Preference: '+name);
  assert.deepEqual(fresh.environment,old.environment);
  assert.equal(fresh.resting,old.resting);assert.equal(fresh.held,old.held);
  assert.ok(Math.hypot(...old.player.position.map((v,i)=>fresh.player.position[i]-v))<.012,'Player relocated on import');
  assert.equal(fresh.objects[ids.gate].current,1);
  assert.equal(fresh.objects[ids.tomato].position[0],old.objects[ids.tomato].position[0]);
  assert.ok(!fresh.creative?.active,'Legacy save should not enter editor unexpectedly');
}
for(const mode of ['seated','held']){
  test('V2 upgrade · V1 '+mode+' save, 523 original states, custom preferences, two independent loads',async t=>{
    const historic=JSON.parse(fixture[mode]),snapshot=store.import(fixture[mode]);
    assert.equal(historic.version,1);assert.ok(snapshot);
    const g=makeGame(world), h=makeGame(world);t.after(()=>{g.dispose();h.dispose();});
    await Promise.all([g.ready,h.ready]);
    assert.ok(g.restore(snapshot));equivalent(g.snapshot(),historic);
    const rewritten=store.export(g.snapshot());
    assert.ok(Buffer.byteLength(rewritten)<640000,'Save exceeds import cap');
    assert.ok(h.restore(store.import(rewritten)));equivalent(h.snapshot(),historic);
    if(mode==='seated'){
      assert.equal(h.player.mode,'seated');assert.equal(h.zone.id,'GF_DINING');
      assert.equal(h.walker.seat?.id,ids.chair);
      assert.equal(h.act('stand').ok,true);wait(h,.3);
      assert.equal(h.player.mode,'walk');assert.ok(h.player.grounded);assert.ok(!h.scene.blocked(h.player.position));
    }else{
      assert.equal(h.held?.id,ids.book);assert.equal(h.zone.id,'GF_LIVING');
      assert.equal(h.objects[ids.book].rotation[1],Math.PI/4);
      assert.ok(h.act('rotate').ok);assert.notEqual(h.objects[ids.book].rotation[1],Math.PI/4);
      assert.ok(h.act('drop').ok);wait(h,5.5);
      assert.ok(!h.held&&!h.handling.drops.has(ids.book),'Restored book dropped but never settled');
    }
  });
}

test('V2 migration · local fallback retains original slot names and a distinct V1 backup',async t=>{
  const data=new Map([['dharmawangsa-residence.main.v1',fixture.held],['dharmawangsa-residence.backup.v1',fixture.seated]]);
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  t.after(()=>old?Object.defineProperty(globalThis,'localStorage',old):Reflect.deleteProperty(globalThis,'localStorage'));
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>data.get(key)??null,setItem:(key,text)=>data.set(key,text),removeItem:key=>data.delete(key)
  }});
  const storage=new SaveStore(), main=await storage.read(), backup=await storage.readBackup();
  assert.equal(main?.held,ids.book);assert.equal(backup?.resting,ids.chair);
  const g=makeGame(world);t.after(()=>g.dispose());await g.ready;
  assert.ok(g.restore(main));assert.ok(await storage.write(g.snapshot()));
  assert.equal(data.get('dharmawangsa-residence.backup.v1'),fixture.seated);
  const second=new SaveStore();
  assert.equal((await second.read())?.held,ids.book);assert.equal((await second.readBackup())?.resting,ids.chair);
  await storage.close();await second.close();
});

test('V2 integrated · move foyer bench with game input, change finish, undo, save, restore and walk whole furnished property',async t=>{
  const {traverse,aim}=await import('./qa/play.mjs');
  const {reach}=await import('./qa/probes.mjs');
  const creative=()=>makeGame(world,undefined,{creative:true});
  const edit=creative(),resumed=creative(),explore=makeGame(world);
  t.after(()=>{for(const g of [edit,resumed,explore])g.dispose();});
  await Promise.all([edit.ready,resumed.ready,explore.ready]);
  const bench=edit.scene.byId.get('GF_FOYER.int.bench');
  const baseline=structuredClone(edit.objects[bench.id]);
  // Isolated setup. From here the editor is driven through the same control
  // frame and contextual verbs as the player, not direct object mutation.
  assert.ok(edit.teleport([-1.188,0,6.073]));
  aim(edit,bench.position);
  assert.equal(edit.target?.id,bench.id);assert.equal(edit.actions[0].id,'edit');
  const start=[...edit.player.position];assert.ok(edit.act('use').ok);
  wait(edit,.31,{forward:1,right:1});
  assert.deepEqual(edit.player.position,start);
  assert.ok(edit.act('rotate').ok);assert.ok(edit.act('recolor').ok);
  assert.ok(edit.creative.valid,edit.creative.reason);
  const proposal=structuredClone(edit.renderObjects[bench.id]);
  assert.ok(Math.hypot(...proposal.position.map((n,i)=>n-bench.position[i]))>.2);
  assert.ok(Math.abs(proposal.rotation[1])>.2&&proposal.tint>0);
  assert.deepEqual(edit.snapshot().objects[bench.id],baseline,'Uncommitted preview leaked to save');
  assert.ok(edit.act('place').ok);assert.deepEqual(edit.objects[bench.id],proposal);
  assert.ok(edit.act('undo').ok);assert.deepEqual(edit.objects[bench.id],baseline);
  assert.ok(edit.act('redo').ok);assert.deepEqual(edit.objects[bench.id],proposal);
  assert.ok(edit.teleport(world.spawn,world.spawnYaw));
  const saved=store.import(store.export(edit.snapshot()));
  assert.equal(saved.mode,'creative');assert.ok(!explore.restore(saved));
  assert.deepEqual(explore.objects[bench.id],baseline,'Normal game changed by Creative data');
  assert.ok(resumed.restore(saved));
  // From the original spawn now use only look, step and contextual actions.
  const trace=traverse(resumed,world,{laps:2});
  assert.equal(trace.visited.length,15);assert.equal(trace.ascents,3);assert.equal(trace.descents,3);
  assert.equal(resumed.zone.id,'EXT_STREET');assert.deepEqual(resumed.objects[bench.id],proposal);
  assert.ok(reach(resumed,bench));assert.ok(resumed.act('sit').ok);
  assert.equal(resumed.player.mode,'seated');assert.ok(resumed.act('stand').ok);wait(resumed,.3);
  assert.ok(resumed.player.grounded&&!resumed.scene.blocked(resumed.player.position));
  assert.deepEqual(explore.objects[bench.id],baseline);
});
