import path from 'node:path';
import { mkdirSync,readFileSync,writeFileSync,realpathSync,statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { openLaptopSession } from './a133-diagnostic-helper.mjs';

const root=realpathSync(process.cwd());
const baselineCommit='cb0a615';
const poses=[
  {name:'spawn-original',at:[0,19],yaw:0,pitch:0,clock:'15:48'},
  {name:'villa-far',at:[21,19],look:[61.5,-15.5],pitch:0,clock:'15:48'},
  {name:'villa-front',via:[[45.5,19]],at:[45.5,-15.5],look:[61.5,-15.5],pitch:0,clock:'15:48'},
  {name:'villa-side',via:[[45.5,-24.5]],at:[61.5,-24.5],look:[61.5,-15.5],pitch:0,clock:'15:48'},
  {name:'villa-rear',via:[[74,-24.5]],at:[74,-15.5],look:[61.5,-15.5],pitch:0,clock:'15:48'},
  {name:'north-horizon',via:[[74,-24.5]],at:[74,-28.5],yaw:0,pitch:0,clock:'15:48'},
  {name:'east-gate',via:[[102.5,-28.5],[102.5,22.4]],at:[111.5,22.4],yaw:-Math.PI/2,pitch:0,clock:'15:48'},
  {name:'south-horizon',via:[[102.5,22.4],[102.5,54.5]],at:[74,54.5],yaw:Math.PI,pitch:0,clock:'15:48'},
  {name:'common-facility',via:[[45.5,54.5],[45.5,22.4]],at:[53.3,22.4],look:[82,22.4],pitch:0,clock:'15:48'},
  {name:'villa-glass-dusk',via:[[45.5,22.4],[45.5,-14.392]],at:[52,-14.392],look:[61.5,-15.5],pitch:0,clock:'17:45',dusk:true},
];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const dist=(p,q)=>Math.hypot(p[0]-q[0],p[2]-q[2]);
const args=process.argv.slice(2);
function within(base,p){const r=path.relative(base,p);return r&&r!=='..'&&!r.startsWith('..'+path.sep)&&!path.isAbsolute(r);}
function outputFolder(arg){
  const p=path.resolve(root,arg);if(!within(root,p))throw Error('Output must be inside this checkout');
  // Check existing ancestor before creating, then verify actual target.
  let a=p;while(true){try{a=realpathSync(a);break;}catch(e){if(e.code!=='ENOENT')throw e;a=path.dirname(a);}}
  if(a!==root&&!within(root,a))throw Error('Output resolves outside this checkout');
  mkdirSync(p,{recursive:true});if(!within(root,realpathSync(p)))throw Error('Output resolves outside this checkout');return p;
}
function reportWrite(p,name,v){writeFileSync(path.join(p,name),JSON.stringify(v,null,2)+'\n');}
function compare(a,b){
 const names=poses.map(p=>p.name);
 const lodComparison=a.commit===b.commit&&a.quality!==b.quality;
 const rows=names.map(name=>{
   const l=a.captures?.find(x=>x.name===name),r=b.captures?.find(x=>x.name===name);
   if(!l||!r)return {name,matched:false,reason:'Missing qualified capture'};
   const position=dist(l.position,r.position),y=Math.abs(l.position[1]-r.position[1]),yaw=Math.abs(wrap(l.yaw-r.yaw)),pitch=Math.abs(l.pitch-r.pitch);
   const same=(k)=>JSON.stringify(l[k])===JSON.stringify(r[k]);
   const settingsMatch=(lodComparison?['clock','viewport','renderer','vendor','cameraMode','environmentLabel']:['quality','clock','viewport','canvas','renderer','vendor','cameraMode','environmentLabel']).every(same);
   const valid=!!l.qualified&&!!r.qualified&&l.stable&&r.stable;
   return {name,position,y,yaw,pitch,settingsMatch,valid,matched:valid&&settingsMatch&&position<=.40&&y<=.05&&yaw<=.065&&pitch<=.05,
      left:l.screenshot,right:r.screenshot};
 });
 return {baseline:a.commit,candidate:b.commit,quality:[a.quality,b.quality],lodComparison,allMatched:rows.every(x=>x.matched),rows,
    visualPass:'UNVERIFIED: inspect PNGs side-by-side; matching telemetry is not a visual quality pass',
    performanceGate:'NOT EVALUATED: DEV diagnostic RAF only'};
}
async function capture(){
 const [quality,commit,out='vault/sessions/estate-realism-visual-'+new Date().toISOString().replace(/[:.]/g,'-')]=args;
 if(!['low','high'].includes(quality)||! /^[a-f0-9]{7,40}$/i.test(commit??'')||args.length>3)throw Error('Usage: node estate-realism-visual.mjs low|high <verified-checkout-commit> [output]');
 const output=outputFolder(out);
 const report={schema:1,commit,commitSource:'Caller-supplied; confirm checkout separately',baselineCommit,quality,mode:'DEV real visible keyboard play; no game state setters',started:new Date().toISOString(),captures:[],errors:[],visualPass:'UNVERIFIED',performanceGate:'NOT EVALUATED: DEV diagnostic only'};
 let s,stage='physical preflight';
 async function state(){
   const q=await s.qualify(),v=await s.snap();
   if(!q.ok||!v?.ready||v.mode!=='play'||v.vehicle||v.quality!==quality||!v.position?.every(Number.isFinite)||![v.yaw,v.cameraYaw,v.cameraPitch].every(Number.isFinite))
      throw Error('Physical visibility/foot play qualification failed: '+JSON.stringify({q,mode:v?.mode,vehicle:v?.vehicle?.id,quality:v?.quality}));
   return {q,v};
 }
 async function walk(at){
   const until=Date.now()+55000;let stagnant=0;
   while(Date.now()<until){
     const {v}=await state(),dx=at[0]-v.position[0],dz=at[1]-v.position[2],d=Math.hypot(dx,dz);
     if(d<.22)return;
     const f=-Math.sin(v.yaw)*dx-Math.cos(v.yaw)*dz,r=Math.cos(v.yaw)*dx-Math.sin(v.yaw)*dz;
     const key=Math.abs(f)>Math.abs(r)?(f>0?'w':'s'):(r>0?'d':'a');
     await s.press(key,Math.min(650,Math.max(25,d*120)));
     const n=(await state()).v;stagnant=Math.hypot(at[0]-n.position[0],at[1]-n.position[2])<d-.012?0:stagnant+1;
     if(stagnant>=7)throw Error('No waypoint progress at '+JSON.stringify({target:at,position:n.position,obstacle:n.obstacleId,zone:n.zone}));
   }
   throw Error('Waypoint deadline '+JSON.stringify(at));
 }
 // The existing helper handles W/A/S/D and Q/R. Arrow pitch keys use actual
 // CDP key codes because that helper's special-key table excludes up/down.
 async function pitchKey(up,ms){
   const key=up?'ArrowUp':'ArrowDown',n=up?38:40;
   const p={key,code:key,windowsVirtualKeyCode:n,nativeVirtualKeyCode:n};
   await s.send('Input.dispatchKeyEvent',{...p,type:'rawKeyDown'});
   try{await sleep(ms);}finally{await s.send('Input.dispatchKeyEvent',{...p,type:'keyUp'});}
 }
 async function aim(p){
   for(let i=0;i<24;i++){
     const {v}=await state(),desired=p.look?Math.atan2(v.position[0]-p.look[0],v.position[2]-p.look[1]):p.yaw;
     const e=wrap(desired-v.cameraYaw),pitch=p.pitch-v.cameraPitch;
     if(Math.abs(e)<=.035&&Math.abs(pitch)<=.025)return;
     if(Math.abs(e)>.035)await s.press(e>0?'q':'r',Math.min(450,Math.max(25,Math.abs(e)*650)));
     else await pitchKey(pitch>0,Math.min(300,Math.max(25,Math.abs(pitch)*600)));
   }
   throw Error('Camera aim tolerance not achieved for '+p.name);
 }
 async function button(label){
   const coords=await s.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===${JSON.stringify(label)}&&!x.disabled);const r=b?.getBoundingClientRect();return r?.width&&r.height?{x:r.x+r.width/2,y:r.y+r.height/2}:null})()`);
   if(!coords)throw Error('Visible UI control missing: '+label);await s.click(coords.x,coords.y);await sleep(200);
 }
 async function dusk(){
   await s.press('escape',75);await sleep(300);await button('Waktu dan cuaca');await button('Senja');await button('Terapkan');await button('Lanjut bermain');await sleep(500);await state();
 }
 async function clock(){
   const label=await s.evaluate("document.querySelector('.d-clock')?.getAttribute('aria-label')??null");
   return {clock:label?.match(/\\b\\d{2}:\\d{2}\\b/)?.[0]??null,environmentLabel:label};
 }
 try{
   s=await openLaptopSession({mode:'dev',quality,output,deadlineMs:850000});
   report.preflight=await s.qualify();if(!report.preflight.ok)throw Error('Preflight rejected: '+JSON.stringify(report.preflight));
   for(const p of poses){
     stage=p.name;
     for(const w of p.via??[])await walk(w);await walk(p.at);await aim(p);
     if(p.dusk){await dusk();await aim(p);}
     await sleep(500);const before=await state(),time=await clock();
     if(time.clock!==p.clock)throw Error('Clock mismatch '+JSON.stringify({expected:p.clock,actual:time}));
     await s.sampleStart();await sleep(5000);const frames=await s.sampleEnd();
     if(!frames.valid)throw Error('Invalid physical frame interval: '+JSON.stringify(frames));
     const file=await s.screenshot(p.name),after=await state(),postTime=await clock();
     const stable=dist(before.v.position,after.v.position)<=.05&&Math.abs(before.v.position[1]-after.v.position[1])<=.02&&Math.abs(wrap(before.v.cameraYaw-after.v.cameraYaw))<=.015&&Math.abs(before.v.cameraPitch-after.v.cameraPitch)<=.015&&time.clock===postTime.clock&&JSON.stringify(before.q.canvas)===JSON.stringify(after.q.canvas);
     if(!stable)throw Error('Unstable physical capture '+p.name);
     report.captures.push({name:p.name,target:p.at,position:before.v.position,yaw:before.v.cameraYaw,pitch:before.v.cameraPitch,zone:before.v.zone,quality,
       ...time,viewport:before.q.viewport,canvas:before.q.canvas,renderer:before.q.renderer,vendor:before.q.vendor,cameraMode:'foot',stable,qualified:true,frames,
       screenshot:{name:path.basename(file.path),bytes:statSync(file.path).size,sha256:createHash('sha256').update(readFileSync(file.path)).digest('hex')}});
   }
   report.captureStatus='PASS: qualified capture set only; visual review still required';
 }catch(e){report.captureStatus='BLOCKED';report.errors.push({stage,error:String(e?.stack??e)});process.exitCode=1;}
 finally{if(s){await s.close();report.session=s.report;}report.finished=new Date().toISOString();report.exitCode=process.exitCode??0;reportWrite(output,'realism-visual-report.json',report);console.log(JSON.stringify(report));}
}
if(args[0]==='--plan'){console.log(JSON.stringify({baselineCommit,poses,notes:'Plan only, no hardware session or write'},null,2));}
else if(args[0]==='--compare'){
 if(args.length!==4)throw Error('Usage: --compare <first-report.json> <second-report.json> <output-folder>');
 const a=JSON.parse(readFileSync(path.resolve(args[1]),'utf8')),b=JSON.parse(readFileSync(path.resolve(args[2]),'utf8'));
 const result=compare(a,b);reportWrite(outputFolder(args[3]),'pose-comparison.json',result);console.log(JSON.stringify(result,null,2));if(!result.allMatched)process.exitCode=1;
}else await capture();
