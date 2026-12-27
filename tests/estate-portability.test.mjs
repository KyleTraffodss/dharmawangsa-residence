import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {dirname,join,resolve,relative,win32,posix} from 'node:path';
import {fileURLToPath} from 'node:url';

const base=resolve(fileURLToPath(new URL('.',import.meta.url)));
const worker=join(base,'v2-creative-audit-stores.mjs');
const auditDirectory=/^v2-creative-audit-data-[A-Za-z0-9]{6}$/;

// Platform path contract, including project directories with whitespace.
test('audit storage path contract remains native across Windows and POSIX',()=>{
  for(const [path,root] of [[win32,'C:\\Users\\QA User\\Project\\tests'],[posix,'/home/qa user/project/tests']]){
    const valid=path.join(root,'v2-creative-audit-data-Ab9x2K','storage.db');
    const owned=path.relative(root,path.dirname(valid));
    assert.equal(path.isAbsolute(valid),true);
    assert.equal(path.basename(valid),'storage.db');
    assert.match(owned,auditDirectory);
    for(const invalid of [
      path.join(root,'v2-creative-audit-data-Ab9x2K','nested','storage.db'),
      path.join(root,'v2-creative-audit-data-Ab9x2','storage.db'),
      path.join(root,'other','storage.db'),
      path.join(root,'..','v2-creative-audit-data-Ab9x2K','storage.db'),
    ]) assert.doesNotMatch(path.relative(root,path.dirname(invalid)),auditDirectory);
  }
});

// Exercise the actual worker guard without running the expensive save roundtrip.
// A deliberately unknown phase differentiates admission from rejection.
test('native audit worker admits only its scoped temporary database argument',()=>{
  const dir=mkdtempSync(join(base,'v2-creative-audit-data-'));
  assert.equal(dirname(resolve(dir)),base);
  assert.match(relative(base,dir),auditDirectory);
  const invoke=(storagePath)=>{
    const args=['--experimental-webstorage','--experimental-strip-types'];
    if(storagePath!==undefined)args.push('--localstorage-file='+storagePath);
    const result=spawnSync(process.execPath,[...args,worker,'guard-regression-only'],
      {cwd:base,encoding:'utf8',timeout:20000});
    assert.equal(result.error,undefined,result.error?.message);
    assert.equal(result.signal,null);
    assert.notEqual(result.status,0,'Unknown worker phase must not succeed');
    return result.stderr;
  };
  try{
    const database=join(dir,'storage.db');
    const admitted=invoke(database);
    assert.match(admitted,/Unknown worker phase/);
    assert.doesNotMatch(admitted,/Run from the audit test only/);
    for(const bad of [undefined,relative(base,database),join(dir,'wrong.db'),join(dir,'nested','storage.db')]){
      const rejected=invoke(bad);
      assert.match(rejected,/Run from the audit test only/);
      assert.doesNotMatch(rejected,/Unknown worker phase/);
    }
  }finally{
    // Only this test's newly created direct child can be recursively removed.
    assert.equal(dirname(resolve(dir)),base);
    assert.match(relative(base,dir),auditDirectory);
    rmSync(dir,{recursive:true,force:true});
  }
});
