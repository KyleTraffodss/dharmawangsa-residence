import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {at,byFamily,families,zones,seed,verifyKit,parseCSV} from './qa/common.mjs';
import {checkFile,checkPins,checkPublic,checkSource} from './qa/assets.mjs';
import {analyzeGLB} from './qa/glb.mjs';
import {FrameProbe} from '../scripts/qa-timings.ts';

test('Q25 · frozen denominator: 159 families, 332 verb requirements, 15 zones + world, 30 scenarios',()=>{
  assert.equal(families.length,159);
  assert.equal(byFamily.size,159);
  assert.equal(zones.length,15);
  assert.deepEqual(['P0','P1','P2'].map(p=>{
    const entries=families.filter(f=>f.priority===p);
    return [entries.length,entries.reduce((a,f)=>a+f.required.length,0)];
  }),[[42,85],[112,234],[5,13]]);
  for(const f of families){
    assert.ok(f.label&&f.zone&&f.required.every(Boolean));
    assert.equal(new Set(f.required).size,f.required.length);
  }
  assert.deepEqual(seed.scenarios.map(s=>s[0]),Array.from({length:30},(_,i)=>'Q'+String(i+1).padStart(2,'0')));
});
if(existsSync(at('spec/SHA256SUMS.txt'))){
  test('G0 · all private source digests match; no owner pictures required in redistributable source',()=>{
    const result=verifyKit();
    assert.equal(result.checked,39);assert.equal(result.referenceImages,18);
    const owner=readFileSync(at('spec/references/original/01-exterior-and-plans.jpg'));
    assert.throws(()=>checkFile('innocent-name.jpg',owner),/Private image/);
  });
}
test('Q26 · reject private files, literal remote requests and tampered/truncated GLB',()=>{
  assert.throws(()=>checkFile('input/.env',Buffer.from('x')),/Private/);
  assert.throws(()=>checkFile('v.css',Buffer.from('body {background: url(https://invalid.example/x.jpg)}')),/Remote/);
  assert.throws(()=>checkFile('a.js',Buffer.from("fetch('https://invalid.example/never')")),/Remote/);
  assert.throws(()=>analyzeGLB(Buffer.from('glTF')),/signature/);
  const header=Buffer.alloc(32);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(500,8);
  assert.throws(()=>analyzeGLB(header),/Truncated/);
  assert.deepEqual(parseCSV('\uFEFFa,b\r\n1,"comma, quote ""and""\nline"\r\n'),[{a:'1',b:'comma, quote "and"\nline'}]);
  assert.throws(()=>parseCSV('x,y\n1'),/Bad CSV/);
});
test('Q26 · public files contain no exact reference copies; check media headers and embedded scene data',()=>{
  assert.ok(checkPublic().checked>0,'No runtime public files found');
});
test('Q27 · lock integrity, exact versions, authored runtime source scan',()=>{
  assert.ok(checkPins().entries>0);
  assert.ok(checkSource().checked>0);
});
test('Q19 instrument only · interval arithmetic, uncapped stalls, focus gap excluded, no fabricated warmup FPS',()=>{
  const probe=new FrameProbe(24);
  assert.equal(probe.report().fps,null);
  for(const t of [0,10,20,20,30,40,50,60,70,80,90,100])probe.sample(t);
  probe.pause();
  for(const t of [1000,1010,1020,1030,1040,1050,1060,1070,1080,1180,1330])probe.sample(t);
  const report=probe.report();
  assert.equal(report.sampleCount,20);assert.equal(report.activeMs,430);
  assert.equal(report.medianMs,10);assert.equal(report.p95Ms,100);
  assert.equal(report.slow100,1); assert.equal(report.maxMs,150);
  assert.ok(Math.abs(report.fps-20000/430)<1e-9);
  probe.reset();
  assert.equal(probe.report().p95Ms,null);
  for(let i=0;i<60;i++)probe.sample(3*i);
  assert.equal(probe.report().distributionCount,24);
  assert.equal(probe.report().sampleCount,59);
});
