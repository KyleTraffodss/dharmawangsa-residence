import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaults} from '../src/contract.ts';
import {parseSave,SaveStore,sanitizeSettings} from '../src/game/save.ts';

const pose={position:[.4,3.85,-1],pitch:.21,yaw:-1.1};
const specimen=()=>({version:1,savedAt:123456789,player:structuredClone(pose),
  environment:{hour:20.5,weather:'rain',running:false},settings:{...defaults,fov:98,sfx:.31},
  objects:{lamp:{value:1,current:1},mug:{value:0,current:0,position:[2,4.7,-2],rotation:[0,1,0],fill:.4},
           oven:{value:1,current:1,timer:13.5,temperature:170,finished:false}}});

test('Q12 · field-preserving schema roundtrip and independent data ownership',()=>{
  const src=specimen(), store=new SaveStore();
  const data=store.import(store.export(src));
  assert.deepEqual(JSON.parse(JSON.stringify(data)),src);
  data.objects.mug.position[0]=7;
  data.player.position[1]=99;
  data.settings.master=.08;
  assert.deepEqual(src,specimen());
  assert.equal(Object.getPrototypeOf(data.objects),null);
});
test('Q13 · reject unknown versions, corrupt vectors, mode references, timers and oversized UTF-8 payloads',()=>{
  const store=new SaveStore();
  const base=specimen();
  const bad=[null,[],{},0,'x',{...base,version:99},{...base,savedAt:NaN},
    {...base,environment:{hour:24.1,weather:'rain',running:true}},
    {...base,environment:{...base.environment,weather:'snow'}},
    {...base,player:{...base.player,position:[0,1,Infinity]}},
    {...base,player:{...base.player,position:[2,3]}},
    {...base,player:{...base.player,pitch:200}},{...base,held:'not-a-registered-entry'},
    {...base,held:'mug',resting:'lamp',returnTo:pose},{...base,resting:'lamp'},{...base,objects:JSON.parse('{"__proto__":{"value":0,"current":0}}')},
    {...base,objects:{constructor:{value:0,current:0}}},
    {...base,objects:Object.fromEntries(Array.from({length:2501},(_,i)=>[String(i),{value:0,current:0}]))}];
  for(const patch of [{timer:-1},{level:Infinity},{value:1.1},{channel:100},{fill:-1},
                      {activity:'<bad>'},{position:[0,'3',5]},{finished:'true'}]){
    bad.push({...base,objects:{item:{value:0,current:0,...patch}}});
  }
  for(const [i,entry] of bad.entries())assert.equal(parseSave(entry),null,'Accepted invalid sample '+i);
  assert.equal(store.import('{"version":1'),null);
  assert.equal(store.import(JSON.stringify({...base,extra:'🌴'.repeat(161000)})),null,'Size bound must count bytes');
  assert.throws(()=>store.export({...base,version:0}));
  assert.deepEqual(base,specimen());
});
test('Q13/Q15 · sanitize out-of-range camera, volume and malformed quality without throwing',()=>{
  const data=sanitizeSettings({master:300,sfx:-1,ambience:NaN,fov:-9,sensitivity:0,textScale:91,
    reducedMotion:'true',quality:{toString:null},unexpected:123});
  assert.equal(data.master,1);assert.equal(data.sfx,0);assert.equal(data.ambience,defaults.ambience);
  assert.ok(data.fov>=70&&data.fov<=110);assert.ok(data.sensitivity>0);assert.ok(data.textScale<=2);
  assert.equal(data.quality,defaults.quality);assert.ok(!('unexpected' in data));
  assert.equal(data.reducedMotion,defaults.reducedMotion);
});
test('Q12/Q13 · missing IDB, storage denied, separate fallback slots and simulated quota failure (in-memory double)',async t=>{
  const memory=new Map();
  let quota=false;
  const fallback={getItem:k=>memory.get(k)??null,
    setItem(k,v){if(quota)throw Error('Quota');memory.set(k,v);},removeItem:k=>memory.delete(k)};
  for(const [name,value] of [['indexedDB',undefined],['localStorage',fallback]]){
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,value});
    t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else delete globalThis[name];});
  }
  const writer=new SaveStore(),initial=specimen();
  assert.equal(await writer.read(),null);
  assert.ok(await writer.write(initial));assert.equal(writer.backend,'localStorage');
  assert.ok(await writer.writeBackup(initial));
  const update=specimen();update.savedAt++;update.objects.mug.fill=.7;
  assert.ok(await writer.write(update));await writer.close();
  const reader=new SaveStore();
  assert.equal((await reader.read()).objects.mug.fill,.7);
  assert.equal((await reader.readBackup()).objects.mug.fill,.4);
  quota=true;
  assert.equal(await reader.write(initial),false);
  assert.equal((await reader.read()).objects.mug.fill,.7,'Failed write lost prior record');
  assert.ok(await reader.clear());assert.equal(await reader.read(),null);
  assert.equal((await reader.readBackup()).objects.mug.fill,.4);
  for(const key of memory.keys())memory.set(key,'{');
  assert.equal(await reader.readBackup(),null);await reader.close();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('Access denied');}});
  const denied=new SaveStore();
  assert.equal(await denied.write(initial),false);assert.equal(await denied.read(),null);
  assert.deepEqual(denied.import(denied.export(initial)),parseSave(initial));
  await denied.close();
});
