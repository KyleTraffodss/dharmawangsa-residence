import test from 'node:test';
import assert from 'node:assert/strict';
import {SaveStore,parseSave,sanitizeSettings} from '../src/game/index.ts';
import {createMusicAudio} from '../src/ui/audio-music.ts';
import {raw,sha,session,checkPrior} from './v2-creative-audit-tools.mjs';

const legacy=()=>JSON.parse(raw);
const absent=settings=>{
  assert.equal(Object.hasOwn(settings,'music'),false,'Omitted music key was injected');
  assert.equal(Object.hasOwn(settings,'muted'),false,'Omitted mute key was injected');
};
const compare=(actual,expected)=>assert.deepEqual(actual,expected);

test('legacy v1 audio preferences remain absent through native parser, export and import',()=>{
  assert.equal(sha(raw),'26129761ce7b47b7dd4bdaab1043f5705de2f6f4db07c13937f577e3044b39c2');
  const source=legacy(),store=new SaveStore();
  absent(source.settings);
  const parsed=parseSave(source);
  assert.ok(parsed);
  compare(parsed.settings,source.settings);
  absent(parsed.settings);
  const imported=store.import(store.export(parsed));
  assert.ok(imported);
  compare(imported.settings,source.settings);
  absent(imported.settings);
  compare(sanitizeSettings(source.settings),source.settings);
  // The actual music controller must not allocate sound nodes when flags are absent.
  const ctx={state:'running',currentTime:0,createGain(){assert.fail('Legacy save unexpectedly started music');}};
  const music=createMusicAudio(ctx,{});
  music.update({settings:imported.settings});
  music.dispose();
});

test('explicit booleans survive restore/snapshot and legacy restore clears previously enabled flags',async t=>{
  const g=await session(t,false),store=new SaveStore(),source=legacy();
  for(const [music,muted] of [[true,true],[false,false],[true,false],[false,true]]){
    const settings={...source.settings,music,muted};
    const incoming=store.import(store.export({...source,settings}));
    assert.ok(incoming);
    assert.ok(g.restore(incoming));
    compare(g.settings,settings);
    compare(g.snapshot().settings,settings);
    compare(store.import(store.export(g.snapshot())).settings,settings);
  }
  assert.ok(g.restore(store.import(raw)));
  absent(g.settings);
  absent(g.snapshot().settings);
  checkPrior(g);
});

test('SaveStore write/read uses an isolated localStorage double and preserves optional-key shape',async t=>{
  const memory=new Map();
  const fallback={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
  for(const [name,value] of [['indexedDB',undefined],['localStorage',fallback]]){
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,value});
    t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else delete globalThis[name];});
  }
  const writer=new SaveStore(),reader=new SaveStore(),source=legacy();
  t.after(async()=>{await writer.close();await reader.close();});
  assert.ok(await writer.write(source));
  assert.equal(writer.backend,'localStorage');
  const old=await reader.read();
  assert.ok(old);
  compare(old.settings,source.settings);
  absent(old.settings);
  for(const booleans of [{music:true,muted:false},{music:false,muted:true}]){
    const settings={...source.settings,...booleans};
    assert.ok(await writer.write({...source,savedAt:source.savedAt+1,settings}));
    const updated=await reader.read();
    assert.ok(updated);
    compare(updated.settings,settings);
  }
  assert.ok(await writer.write({...source,savedAt:source.savedAt+2}));
  const restored=await reader.read();
  assert.ok(restored);
  compare(restored.settings,source.settings);
  absent(restored.settings);
});

test('malformed optional values are omitted, while a valid sibling retains its exact boolean',()=>{
  const source=legacy(),store=new SaveStore();
  for(const bad of [null,0,1,'false','true',[],{},undefined]){
    const invalid={...source.settings,music:bad,muted:bad};
    const parsed=parseSave({...source,settings:invalid});
    assert.ok(parsed);
    compare(parsed.settings,source.settings);
    absent(parsed.settings);
    const sibling=store.import(store.export({...source,settings:{...source.settings,music:bad,muted:false}}));
    assert.ok(sibling);
    assert.equal(Object.hasOwn(sibling.settings,'music'),false);
    compare(sibling.settings,{...source.settings,muted:false});
  }
});
