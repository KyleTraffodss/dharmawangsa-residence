import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {join,extname,posix} from 'node:path';
import {gzipSync} from 'node:zlib';
import {at,filesUnder,readCSV,readJSON,seed,sha,inventory} from './common.mjs';
import {analyzeGLB} from './glb.mjs';

const blockPaths=/(?:^|\/)(?:\.env(?:\..*)?|\.git|node_modules|spec|detail-crops|references|\.npmrc|01-exterior-and-plans\.jpg|02-interior-design\.jpg)(?:\/|$)|\.(?:map|blend\d*|py|zip|pem|p12|key|pfx|crt|config|bak|tmp|log)$/i;
const textual=/\.(?:[cm]?[jt]sx?|html|css|json|svg|txt|xml)$/i;
const secret=/-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|(?:sk-(?:proj-)?|gh[pousr]_|xox[baprs]-)[A-Za-z0-9_-]{32,}|(?:AKIA|ASIA)[A-Z0-9]{16}/;
const externalCalls=/(?:\b(?:fetch|import|(?:new\s+)?(?:WebSocket|EventSource|Worker|SharedWorker)|sendBeacon|url)\s*\(\s*['"\x60]?|\b(?:src|href|action|poster)\s*=\s*['"\x60])\s*(?:[a-z]+:)?\/\//i;
const ambientEval=/\beval\s*\(|new\s+Function\s*\(/;

export function checkFile(path,bytes,{source=false}={}) {
  assert.ok(!blockPaths.test(path)&&!path.split('/').includes('..'),'Private or source file in package: '+path);
  assert.ok(bytes.length>0,'Empty asset: '+path);
  assert.ok(!seed.imageDigests.includes(sha(bytes)),'Private image copied into runtime: '+path);
  if(textual.test(path)){
    const text=bytes.toString('utf8');
    // Never echo a possible credential on failure.
    // Two ASIA-like runs occur inside the official Rapier 0.19.3 binary.
    // Exempt only the exact installed wasm after binary SHA-256 equality.
    const literals=text.replace(/AGFzbQEA[A-Za-z0-9+/=]{10000,}/g,encoded=>{
      const digest=sha(Buffer.from(encoded,'base64'));
      if(digest!=='1ce1c8c4036b4dcd3bde86c6efdb0f270cf5e274979b1de6ab8052947ef166c5')return encoded;
      assert.equal(digest,sha(readFileSync(at('node_modules/@dimforge/rapier3d-compat/rapier_wasm3d_bg.wasm'))));
      return '[verified third-party WASM]';
    });
    assert.ok(!secret.test(literals),'Credential-shaped literal in '+path);
    assert.ok(!externalCalls.test(text),'Remote literal in runtime request/DOM link: '+path);
    if(source){
      assert.ok(!ambientEval.test(text),'Dynamic code execution in authored runtime: '+path);
      assert.ok(!/navigator\.sendBeacon|new\s+(?:WebSocket|EventSource)\s*\(/.test(text),'Unexpected communications channel: '+path);
    }
  }
}
export function checkSource(base=at('src')) {
  const paths=filesUnder(base).filter(f=>textual.test(f));
  assert.ok(paths.length,'No authored source files');
  for(const p of paths)checkFile(p,readFileSync(join(base,p)),{source:true});
  return {checked:paths.length};
}
export function checkPins(root=at('.')) {
  const pkg=readJSON(join(root,'package.json'));
  const lock=readJSON(join(root,'package-lock.json'));
  assert.ok(pkg.private,'Private package flag missing');
  assert.ok(lock.lockfileVersion>=2,'Expected npm lockfile');
  const direct={...pkg.dependencies,...pkg.devDependencies};
  assert.ok(direct.three&&direct.vite&&direct.typescript,'Missing engine/build dependency');
  for(const [name,version] of Object.entries(direct)){
    assert.match(version,/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/,'Not exactly pinned: '+name);
    assert.equal(lock.packages['node_modules/'+name]?.version,version,'Lock mismatch: '+name);
  }
  for(const [path,entry] of Object.entries(lock.packages)){
    if(!path)continue;
    assert.match(entry.integrity??'',/^sha(?:256|384|512)-/,'Missing lock integrity for '+path);
  }
  return {direct,entries:Object.keys(lock.packages).length-1,lockSHA256:sha(readFileSync(join(root,'package-lock.json')))};
}

// Asset register join is mechanical evidence only. It is not an opinion on the license terms.
export function checkRights(runtimePaths,register=at('ASSET_REGISTER.csv')) {
  const rows=readCSV(register),ids=new Set(),paths=new Map();
  for(const row of rows){
    assert.ok(row.asset_id&&!ids.has(row.asset_id),'Duplicate/missing registered ID: '+row.asset_id);
    ids.add(row.asset_id);
    if(!row.runtime_path)continue;
    const clean=row.runtime_path.trim().replace(/^(?:\.\/|\/)?(?:public\/|dist\/)?/,'');
    const matches=runtimePaths.filter(path=>path===clean);
    if(!matches.length)continue; // original source, shader modules and generated chunks may have separate records
    for(const field of ['creator','license_type','redistribution_status','status']) {
      const value=(row[field]??'').trim();
      assert.ok(value&&!/^(?:planned|unknown|unsure|todo|tbc|pending|tbd|unverified|blocked|refused|rejected|\?)$/i.test(value),
        'Check '+field+' for '+row.asset_id);
    }
    for(const path of matches){
      if(!paths.has(path))paths.set(path,[]);
      paths.get(path).push(row.asset_id);
    }
  }
  const missing=runtimePaths.filter(p=>!paths.has(p));
  assert.deepEqual(missing,[],'Runtime files require an explicit rights entry');
  return {registerRows:rows.length,filesMatched:paths.size,unmatched:missing.length};
}

export function checkPublic(base=at('public')) {
  const files=filesUnder(base);
  const models={};
  for(const file of files){
    const body=readFileSync(join(base,file));
    checkFile(file,body);
    const ext=extname(file).toLowerCase();
    if(ext==='.glb')models[file]=analyzeGLB(body);
    if(ext==='.jpg'||ext==='.jpeg')assert.equal(body.readUInt16BE(0),0xffd8,'Not JPEG: '+file);
    if(ext==='.png')assert.equal(body.subarray(0,8).toString('hex'),'89504e470d0a1a0a','Not PNG: '+file);
    if(ext==='.webp')assert.equal(body.toString('ascii',8,12),'WEBP','Not WebP: '+file);
    if(ext==='.wav')assert.equal(body.toString('ascii',8,12),'WAVE','Not WAV: '+file);
    if(ext==='.ogg')assert.equal(body.toString('ascii',0,4),'OggS','Not Ogg: '+file);
  }
  return {checked:files.length,models};
}

export function checkDist(base=at('dist'),publicBase=at('public')){
  const artifact=inventory(base);
  const publicFiles=inventory(publicBase).files;
  const built=new Map(artifact.files.map(f=>[f.path,f.sha256]));
  assert.ok(built.has('index.html'),'Missing production entry');
  for(const f of publicFiles)assert.equal(built.get(f.path),f.sha256,'Missing or changed public file in dist: '+f.path);
  const privateImages=seed.imageDigests;
  let gzipAllBytes=0;
  for (const f of artifact.files) {
    const body=readFileSync(join(base,f.path));
    checkFile(f.path,body);
    if(textual.test(f.path)) {
      for(const embedded of body.toString('utf8').matchAll(/data:image\/(?:jpeg|jpg);base64,([+/=\w]{100,})/gi)){
        assert.ok(!privateImages.includes(sha(Buffer.from(embedded[1],'base64'))),'Embedded owner image in '+f.path);
      }
    }
    gzipAllBytes+=gzipSync(body,{level:6}).length;
  }
  const html=readFileSync(join(base,'index.html'),'utf8');
  const refs=[...html.matchAll(/(?:src|href)=["']([^"']+)["']/gi)].map(m=>m[1].split(/[?#]/)[0]);
  assert.ok(refs.some(x=>x.endsWith('.js')),'No built JS entry');
  for(const ref of refs){
    const path=posix.normalize(ref.replace(/^\//,''));
    assert.ok(built.has(path),'Missing production entry dependency: '+ref);
  }
  const owners=new Set(publicFiles.map(f=>f.path));
  const unknown=artifact.files.filter(f=>!owners.has(f.path)&&!/(?:^index\.html$|\.(?:[cm]?js|css)$)/.test(f.path));
  assert.deepEqual(unknown,[],'Unexpected non-public assets in dist; check new bundled files for rights');
  return {...artifact,gzipAllBytes,publicFiles:publicFiles.length,entryDependencies:refs};
}

export function verifyRelease(){
  const source=checkSource(),pins=checkPins(),assets=checkPublic();
  assert.ok(assets.checked,'No runtime assets');
  const dist=checkDist();
  const notices=['licenses/NOTICES.txt','licenses/three-MIT.txt','licenses/rapier-Apache-2.0.txt'];
  const rights=checkRights(filesUnder(at('public')).filter(p=>!notices.includes(p)));
  const noticeText=readFileSync(at('public',notices[0]),'utf8');
  assert.ok(noticeText.includes('Three.js')&&noticeText.includes('Rapier')&&noticeText.includes('polyhaven.com/license'),'Runtime credits incomplete');
  assert.equal(sha(readFileSync(at('public',notices[1]))),sha(readFileSync(at('node_modules/three/LICENSE'))),'Three.js license differs from installed package');
  assert.equal(sha(readFileSync(at('public',notices[2]))),'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30','Apache-2.0 license body changed');
  rights.noticesCheckedSeparately=notices;
  const glbs={};
  if(existsSync(at('art'))){
    for(const p of filesUnder(at('art')).filter(x=>x.endsWith('.glb')))glbs[p]=analyzeGLB(readFileSync(at('art',p)));
  }
  return {source,pins,assets,editableExports:glbs,rights,dist};
}
