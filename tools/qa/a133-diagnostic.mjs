import { openLaptopSession } from './a133-diagnostic-helper.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args=process.argv.slice(2), manual=args.includes('--manual');
const scaleArg=args.find(a=>a.startsWith('--perf-scale=')),perfScale=scaleArg===undefined?undefined:Number(scaleArg.slice('--perf-scale='.length));
if(args.includes('--perf-scale')||(perfScale!==undefined&&(!Number.isFinite(perfScale)||perfScale<.55||perfScale>.85)))throw Error('Use --perf-scale=NUMBER from .55 to .85 for a diagnostic only');
const profile=args.includes('--profile')||perfScale!==undefined;
const tag=new Date().toISOString().replace(/[:.]/g,'-');
const root=process.cwd();
const output=path.resolve(root,args.find(a=>!a.startsWith('--'))??'vault/sessions/estate-prod-'+tag);
const rel=path.relative(root,output);
if(!rel||rel.startsWith('..'+path.sep)||path.isAbsolute(rel)||rel==='..')throw Error('Use an output directory inside the project');
mkdirSync(output,{recursive:true});
const report={mode:'production preview',quality:'low',manual,profile,diagnosticFixedScale:perfScale??null,segments:[],errors:[],gate:'UNVERIFIED',start:new Date().toISOString()};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const hud=async s=>s.evaluate(`(()=>{const r=document.querySelector('.d-room'),v=document.querySelector('.d-vehicle-speed');return {zone:r?.textContent?.trim()??null,speed:v&&!v.hidden?v.textContent?.trim():null,visible:document.visibilityState,focused:document.hasFocus(),playing:!!document.querySelector('.d-shell')?.classList.contains('is-play')};})()`);
function stats(rows){
 const d=rows.map(x=>x.dt).filter(x=>Number.isFinite(x)&&x>0).sort((a,b)=>a-b),n=d.length;
 if(!n)return null;
 const total=d.reduce((a,b)=>a+b,0),slow=d.slice(-Math.max(1,Math.ceil(n*.01)));
 return {frames:n,ms:total,fps:n*1000/total,medianMs:n%2?d[(n-1)/2]:(d[n/2-1]+d[n/2])/2,p95Ms:d[Math.ceil(n*.95)-1],onePercentLowFps:1000/(slow.reduce((a,b)=>a+b,0)/slow.length)};
}
async function measure(s,name,seconds,action){
 const rec={name,seconds,observed:[],status:'UNVERIFIED'};
 report.segments.push(rec);
 rec.before=await hud(s);await s.screenshot(name+'-before');
 await s.sampleStart();
 const begun=Date.now();
 try{
  if(action) await action();
  while(Date.now()-begun<seconds*1000){
   await sleep(Math.min(1000,Math.max(0,seconds*1000-(Date.now()-begun))));
   rec.observed.push({elapsedMs:Date.now()-begun,...await hud(s)});
  }
 }finally{
  const raw=await s.evaluate(`(()=>{const x=window.__laptopSampler;if(!x)return [];x.stop();return x.rows})()`);
  const sample=await s.sampleEnd();rec.sample=sample;
  rec.metrics=sample.valid?stats(raw):null;
  rec.profile=profile&&sample.valid?await s.evaluate('globalThis.__ESTATE_PERF__?.snapshot() ?? null'):null;
  if(profile)rec.profileNote='Opt-in rolling CPU stages and RAF; not GPU execution timing or necessarily the full segment. Actual canvas and scale recorded. Diagnostic only.';
  rec.after=await hud(s);
  await s.screenshot(name+'-after');
  if(!sample.valid||!rec.metrics||rec.metrics.ms<seconds*1000-750||rec.observed.some(x=>x.visible!=='visible'||!x.focused||!x.playing)){rec.status='INVALID';rec.reason=sample.reason??'Insufficient visible playing interval';}
  else rec.status='MEASURED';
 }
 return rec;
}
let session;
try{
 session=await openLaptopSession({mode:'preview',quality:'low',output,deadlineMs:360000,profile,perfScale});
 report.session=session.report;
 const initial=await session.qualify();
 if(!initial.ok)throw Error('Production qualification failed: '+JSON.stringify(initial));
 await sleep(1500);
 const spawn=await measure(session,'static-spawn',12);
 if(spawn.status==='MEASURED'){
  spawn.contextEvidence=spawn.before.zone;
  spawn.staticClaim='No scripted inputs; check before/after screenshots for same spawn; production has no position telemetry.';
  spawn.atLeast30=spawn.metrics.fps>=30;
  if(perfScale!==undefined)spawn.diagnosticOnly='Fixed scale matched-pixel diagnostic, not acceptance';
 }
 if(manual){
  const instructions=[
   ['walking','Walk from spawn along road toward estate connector; start moving during the interval.',12],
   ['road','Continue walking along the estate road, passing traffic.',12],
   ['driving','Enter a playable car, then drive along the road at steady speed.',15],
   ['carport','Exit safely, return to original carport and walk there.',15]
  ];
  for(const [name,description,seconds] of instructions){
   console.log('\nMANUAL SEGMENT: '+description+' Prepare now; measurement begins in 20 seconds. Keep game visible and focused.');
   await sleep(20000);
   const rec=await measure(session,name,seconds);
   rec.contextEvidence={before:rec.before,after:rec.after,zoneChanged:rec.before.zone!==rec.after.zone,positiveVehicleSpeed:rec.observed.some(x=>parseFloat(x.speed)>0)};
   rec.motionEvidence=name==='driving'?(rec.contextEvidence.positiveVehicleSpeed?'HUD reports positive vehicle speed at sampled times':'No positive speed observed'):'HUD zone samples and screenshots only; production has no position telemetry';
   rec.status=rec.status==='MEASURED'?'MEASURED_MANUAL_CONTEXT_UNVERIFIED':rec.status;
   rec.review='Human review of screenshots, zone labels and segment activity required before accepting representative path FPS.';
  }
 }else{
  for(const name of ['walking','road','driving','carport'])report.segments.push({name,status:'UNVERIFIED',reason:'Production does not expose position; use --manual with an active, visible desktop to collect guided measurements and review screenshots.'});
 }
 report.gate='UNVERIFIED: production segment/context must all be confirmed, no pooled average accepted';
 process.exitCode=1; // partial evidence must not be mistaken for full hardware acceptance
}catch(e){report.errors.push(String(e?.stack??e));process.exitCode=1;}
finally{
 if(session){try{await session.close();}catch(e){report.errors.push('Close: '+String(e));}}
 report.finished=new Date().toISOString();
 writeFileSync(path.join(output,'production-perf-report.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
}

setTimeout(()=>process.exit(process.exitCode??0),500);