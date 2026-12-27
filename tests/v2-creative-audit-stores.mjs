/**
 * Worker for native Node Web Storage across processes. It receives only the
 * temporary SQLite file configured by the parent test, never user storage.
 */
import assert from 'node:assert/strict';
import {basename,dirname,isAbsolute,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {SaveStore} from '../src/game/save.ts';
import {session,raw,office,mainKey,backupKey,close,checkPrior,commit} from './v2-creative-audit-tools.mjs';

const phase=process.argv[2];
const storagePrefix='--localstorage-file=';
const storageArg=process.execArgv.find(k=>k.startsWith(storagePrefix));
const storagePath=storageArg?.slice(storagePrefix.length);
const auditBase=fileURLToPath(new URL('.',import.meta.url));
assert.ok(storagePath&&isAbsolute(storagePath)&&basename(storagePath)==='storage.db'&&
  /^v2-creative-audit-data-[A-Za-z0-9]{6}$/.test(relative(auditBase,dirname(storagePath))),
  'Run from the audit test only');
const normalBackup=JSON.stringify({...JSON.parse(raw),savedAt:1699920000000});
const store=new SaveStore(),native=globalThis.localStorage;
const assertLegacyBytes=()=>{
  assert.ok(native.getItem(mainKey)===raw,'Normal bytes changed');
  assert.ok(native.getItem(backupKey)===normalBackup,'Backup bytes changed');
};
const all=[];
async function make(creative){
  const g=await session(null,creative);all.push(g);return g;
}
try{
  if(phase==='create'){
    assert.equal(native.length,0);
    native.setItem(mainKey,raw);native.setItem(backupKey,normalBackup);
    const normal=await make(false);
    const previous=await store.read();
    assert.equal(store.backend,'localStorage');assert.ok(normal.restore(previous));checkPrior(normal);
    assert.equal(await store.read('creative'),null);
    const creative=await make(true);
    commit(creative);
    const saved=creative.snapshot();
    assert.ok(await store.write(saved,'creative'));assertLegacyBytes();
    assert.equal(await store.write(saved),false,'Creative data accepted in main slot');
    assert.equal(await store.writeBackup(saved),false,'Creative data accepted in backup slot');
    assert.equal(await store.write(previous,'creative'),false,'Normal data accepted in creative slot');
    assertLegacyBytes();
    assert.equal(native.length,3);
    console.log(JSON.stringify(saved.objects[office]));
  }else if(phase==='reopen'){
    assertLegacyBytes();
    const creative=await make(true);
    const saved=await store.read('creative');
    assert.equal(saved?.mode,'creative');assert.ok(creative.restore(saved),'Separate process could not reopen edited layout');
    const expected=JSON.parse(process.argv[3]),actual=creative.objects[office];
    close(actual.position,expected.position,'Persisted chair position');
    close(actual.rotation,expected.rotation,'Persisted chair rotation');
    assert.equal(actual.tint,2);
    const normal=await make(false);
    const old=await store.read();
    assert.ok(normal.restore(old));checkPrior(normal);
    const backup=await store.readBackup();
    assert.equal(backup.savedAt,1699920000000);
    assert.ok(!normal.restore(saved),'Creative import overwrote normal game');checkPrior(normal);
    assert.ok(!creative.restore(old),'Normal import overwrote creative game');
    close(creative.objects[office].position,expected.position,'Cross-load modified active editor');
    const ckey=Array.from({length:native.length},(_,i)=>native.key(i)).find(k=>k!==mainKey&&k!==backupKey);
    const unbroken=native.getItem(ckey);
    native.setItem(ckey,raw);assert.equal(await store.read('creative'),null,'Wrong-slot v1 accepted');
    native.setItem(ckey,'{"mode":');assert.equal(await store.read('creative'),null,'Broken JSON accepted');
    native.setItem(ckey,unbroken);assert.ok(await store.read('creative'));
    assert.ok(await store.clear('creative'));
    assert.equal(await store.read('creative'),null);
    assertLegacyBytes();
  }else if(phase==='cleared'){
    assert.equal(native.length,2);assertLegacyBytes();
    assert.equal(await store.read('creative'),null);
    const restored=await make(false);
    assert.ok(restored.restore(await store.read()));checkPrior(restored);
  }else assert.fail('Unknown worker phase');
}finally{
  for(const game of all)game.dispose();
  await store.close();
}
