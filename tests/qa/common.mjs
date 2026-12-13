import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync, lstatSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {resolve, relative, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

export const root = fileURLToPath(new URL('../../', import.meta.url));
export const at = (...names) => resolve(root, ...names);
export const sha = content => createHash('sha256').update(content).digest('hex');
export const readJSON = file => JSON.parse(readFileSync(file, 'utf8'));
export const seed = readJSON(at('tests/qa/seed.json'));
export const families = seed.families.map(([id,priority,label,verbs]) => ({
  id, zone:id.slice(0,-3), priority, label, required:verbs.split('|')
}));
export const byFamily = new Map(families.map(f => [f.id,f]));
export const zones = [...new Set(families.map(f=>f.zone))].filter(zone=>zone!=='WORLD_SYSTEMS');

export function filesUnder(base) {
  function* walk(dir) {
    for (const entry of readdirSync(dir, {withFileTypes:true})) {
      const path = resolve(dir,entry.name);
      assert.ok(!entry.isSymbolicLink(), 'Symlink not permitted in artifact tree: '+entry.name);
      if (entry.isDirectory()) yield* walk(path);
      else if (entry.isFile()) yield relative(base,path).split(sep).join('/');
      else assert.fail('Not a regular file: '+entry.name);
    }
  }
  assert.ok(lstatSync(base).isDirectory(), 'Missing directory: '+base);
  return [...walk(base)].sort();
}

// Reproducible, path-sensitive. Timestamps, host paths and filesystem order are not encoded.
export function inventory(base) {
  const files=filesUnder(base).map(path=>{
    const body=readFileSync(resolve(base,path));
    return {path,bytes:body.length,sha256:sha(body)};
  });
  const manifest=files.map(f=>f.sha256+'  '+f.path+'\n').join('');
  return {files, bytes:files.reduce((n,f)=>n+f.bytes,0), sha256:sha(manifest)};
}

// Small RFC-4180 reader for the owner's BOM/CRLF files and local provenance registers.
export function parseCSV(text) {
  text=text.replace(/^\uFEFF/,'');
  const rows=[];
  let field='', row=[], quoted=false;
  for(let i=0;i<text.length;i++) {
    const c=text[i];
    if(quoted) {
      if(c==='\"' && text[i+1]==='\"'){field+='\"';i++;}
      else if(c==='\"') quoted=false;
      else field+=c;
    } else if(c==='\"') {
      assert.equal(field,'','Quote inside plain CSV cell'); quoted=true;
    } else if(c===','){row.push(field);field='';}
    else if(c==='\r'||c==='\n') {
      if(c==='\r'&&text[i+1]==='\n') i++;
      if(row.length || field) rows.push([...row,field]);
      row=[]; field='';
    } else field+=c;
  }
  assert.ok(!quoted,'Truncated CSV quote');
  if(row.length || field) rows.push([...row,field]);
  const [keys,...data]=rows;
  assert.ok(keys && keys.length && new Set(keys).size===keys.length, 'Missing or duplicate CSV columns');
  return data.map((values,i)=>{
    assert.equal(values.length,keys.length,'Bad CSV record '+(i+2));
    return Object.fromEntries(keys.map((key,j)=>[key,values[j]]));
  });
}
export const readCSV=file=>parseCSV(readFileSync(file,'utf8'));

export function writeCSV(path,rows,keys=Object.keys(rows[0])) {
  const esc = value => {
    const s=String(value??'');
    const safe=/^[\t\r\n ]*[=+@]/.test(s) || /^-\D/.test(s) ? "'"+s : s;
    return /[",\r\n]/.test(safe) ? '"'+safe.replaceAll('"','""')+'"' : safe;
  };
  const lines=[keys,...rows.map(row=>keys.map(k=>row[k]))];
  writeFileSync(path,lines.map(row=>row.map(esc).join(',')).join('\r\n')+'\r\n');
}

export function verifyKit(base = at('spec')) {
  if (!existsSync(base)) throw Error('Owner specification not included; use frozen seed for source-only builds.');
  const manifest=readFileSync(resolve(base,'SHA256SUMS.txt'),'utf8');
  assert.equal(sha(manifest),seed.manifestSha256,'Manifest itself changed');
  const entries=manifest.trimEnd().split(/\r?\n/).map(line=>{
    const m=/^([0-9a-f]{64})  (.+)$/.exec(line);
    assert.ok(m,'Invalid SHA256SUMS record');
    const path=resolve(base,m[2]);
    assert.ok(path.startsWith(resolve(base)+sep)&&lstatSync(path).isFile(),'Unexpected manifest path');
    assert.equal(sha(readFileSync(path)),m[1],'Brief changed: '+m[2]);
    return m[2];
  });
  assert.deepEqual(seed.families,readCSV(resolve(base,'production/interaction-catalog.csv')).map(row=>[
    row.family_id,row.priority,row.object_or_system,row.required_actions
  ]),'Requirement seed changed');
  assert.deepEqual(seed.scenarios,readCSV(resolve(base,'production/qa-scenarios.csv')).map(row=>[
    row.test_id,row.area,row.method
  ]),'Scenario seed changed');
  return {checked:entries.length,referenceImages:entries.filter(f=>f.endsWith('.jpg')).length,manifest:seed.manifestSha256};
}
