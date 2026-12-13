/**
 * Verify the installed source and an isolated build of the same candidate.
 * Does not start a listener, change the main build, use a browser, or modify
 * the earlier QA reports. Run 'npm run build' in the source root first.
 *
 * node tests/v2-release-build.mjs --offline --write
 */
import assert from 'node:assert/strict';
import {existsSync,cpSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {at,inventory,readJSON,sha} from './qa/common.mjs';
import {verifyRelease} from './qa/assets.mjs';

const flags=new Set(process.argv.slice(2));
for(const f of flags)assert.ok(['--write','--offline'].includes(f),'Unsupported option '+f);
const npm=process.platform==='win32'?'npm.cmd':'npm';
const version=spawnSync(npm,['--version'],{encoding:'utf8',shell:process.platform==='win32'}).stdout.trim();
const included=['package.json','package-lock.json','index.html','tsconfig.json','vite.config.js','vite.config.ts','vite.config.mjs','src','public','scripts','tests','art'];
const withSpec=existsSync(at('spec/SHA256SUMS.txt'));
const snapshot=()=>sha(included.filter(name=>existsSync(at(name))).map(name=>{
  const v=['src','tests','public','scripts','art'].includes(name)?
    inventory(at(name)).files.filter(p=>!p.path.includes('__pycache__/')&&!p.path.endsWith('.pyc')).map(p=>[p.path,p.sha256]):
    sha(readFileSync(at(name)));
  return JSON.stringify([name,v])+'\n';
}).join(''));
const sourceBefore=snapshot(),audit=verifyRelease();
assert.equal(audit.dist.files.filter(f=>f.path.startsWith('qa-')||f.path.includes('/tests/')).length,0,'Local QA surface leaked into dist');
const dir=mkdtempSync(join(tmpdir(),'v2-release-'));
const settings={encoding:'utf8',timeout:240000,maxBuffer:4*1024*1024,shell:process.platform==='win32'};
function command(cwd,args){
  const out=spawnSync(npm,args,{...settings,cwd});
  if(out.status!==0){
    console.error((out.stdout||'').slice(-5000),(out.stderr||'').slice(-2000));
    assert.fail('npm '+args.join(' ')+' failed: '+(out.status??out.signal));
  }
  const result={command:'npm '+args.join(' '),status:out.status};
  if(args[0]==='test'){
    for(const name of ['tests','pass','fail','cancelled','skipped','todo']){
      const match=out.stdout.match(new RegExp('(?:^|\\n)(?:ℹ|#) '+name+' (\\d+)'));
      assert.ok(match,'No Node test summary for '+name);
      result[name]=Number(match[1]);
    }
    assert.ok(result.tests>0&&result.tests===result.pass,'No test may silently skip');
  }
  const warnings=(out.stderr+'\n'+out.stdout).split(/\r?\n/).filter(t=>/deprecated parameters|larger than 500 kB|^warn(?:ing)?:/i.test(t));
  if(warnings.length)result.warnings=[...new Set(warnings)];
  console.log(JSON.stringify(result));return result;
}
try{
  const local=[command(at('.'),['run','typecheck']),command(at('.'),['test'])];
  for(const name of included){
    if(existsSync(at(name)))cpSync(at(name),join(dir,name),{recursive:true,filter:s=>!s.includes('__pycache__')&&!s.endsWith('.pyc')});
  }
  assert.equal(existsSync(join(dir,'spec')),false);
  const clean=[command(dir,['ci','--no-audit','--no-fund','--ignore-scripts',...(flags.has('--offline')?['--offline']:[])]),
    command(dir,['run','typecheck']),command(dir,['test']),command(dir,['run','build'])];
  assert.equal(local[1].pass,clean[2].pass+(withSpec?1:0),'Unexpected test count difference in source-only copy');
  const rebuilt=inventory(join(dir,'dist'));
  const diff=rebuilt.files.filter(f=>!audit.dist.files.some(g=>g.path===f.path&&g.sha256===f.sha256));
  assert.deepEqual(diff.map(f=>f.path),[],'Mismatching fresh distribution files');
  assert.equal(rebuilt.sha256,audit.dist.sha256,'A fresh build differs from the provided dist directory');
  const sourceAfter=snapshot();
  assert.equal(sourceBefore,sourceAfter,'Source inputs changed during audit; rerun on fixed revision');
  assert.equal(inventory(at('dist')).sha256,audit.dist.sha256,'The main build changed concurrently');
  const baseline=readJSON(at('docs/qa/production.json')).dist;
  const report={
    scope:'Source tests, V1 migration, local asset paths and licenses, file digests, clean install and build. No listener, browser, mobile hardware or frame profiling.',
    platform:process.platform,architecture:process.arch,node:process.version,npm:version,withPrivateIntegrityTest:withSpec,
    local,clean,sourceBefore,sourceAfter,
    publicAssets:audit.assets.checked,rights:audit.rights,sourceScan:audit.source,pins:audit.pins,
    result:{sameSHA256:rebuilt.sha256,sameFiles:rebuilt.files.length,rawBytes:rebuilt.bytes,gzipSumBytes:audit.dist.gzipAllBytes,
      deltaBytesVsV1:rebuilt.bytes-baseline.bytes,deltaGzipSumVsV1:audit.dist.gzipAllBytes-baseline.gzipAllBytes,
      bytesScope:'Sum of distributed files, not first-load transfer or actual compressed network bytes.'},
    digests:rebuilt.files
  };
  console.log(JSON.stringify(report.result));
  if(flags.has('--write'))writeFileSync(at('docs/qa/v2-release-build.json'),JSON.stringify(report,null,2)+'\n');
}finally{
  // This directory is unique to this invocation and contains only its own
  // temporary clean copy. It never points at the supplied build or project.
  rmSync(dir,{recursive:true,force:true});
}
