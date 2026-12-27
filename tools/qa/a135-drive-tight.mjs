import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { openLaptopSession } from './a133-diagnostic-helper.mjs';
import { trafficPaths } from '../../src/game/traffic-paths.ts';

const root=process.cwd(), tag=new Date().toISOString().replace(/[:.]/g,'-');
const output=path.resolve(root,process.argv[2]??'vault/sessions/estate-drive-'+tag);
if(!output.startsWith(root+path.sep))throw Error('Choose output inside project');
mkdirSync(output,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const point=(x,z)=>[x,0,z];
const stageLimit=()=>Date.now()+90000;
const report={started:new Date().toISOString(),mode:'DEV read-only diagnostics; real keyboard controls',performanceGate:'NOT EVALUATED: DEV diagnostic FPS only',stages:[],errors:[],status:'UNVERIFIED'};
let session,stage='launch',held=new Set(),sampling=false;
async function release(){if(!session)return;for(const k of [...held]){try{await session.key(k,false)}finally{held.delete(k);}}}
async function hold(keys,ms){
 try{for(const k of keys){await session.key(k,true);held.add(k);}await sleep(ms);}
 finally{await release();}
}
async function state(){
 const s=await session.snap();
 if(!s?.ready||s.mode!=='play'||!s.position?.every(Number.isFinite)||!Number.isFinite(s.yaw))
   throw Error('DEV state unavailable or not playing: '+JSON.stringify(s));
 const visible=await session.evaluate('document.visibilityState');
 if(visible!=='visible')throw Error('Game page not visible: '+visible);
 return s;
}
async function record(name,fn){
 stage=name;
 const r={name,initial:await state(),attempts:[]};report.stages.push(r);
 try{await session.sampleStart();sampling=true;await fn(r);r.ok=true;}
 finally{
   await release();
   if(sampling){sampling=false;try{r.frames=await session.sampleEnd()}catch(e){r.framesError=String(e);}}
   if(r.ok&&!r.frames?.valid){r.ok=false;r.reason=r.frames?.reason??r.framesError??'Invalid frame qualification';}
   try{r.final=await session.snap();await session.screenshot(name+'-'+(r.ok?'reached':'failed'));}
   catch(e){r.captureError=String(e);}
 }
 if(!r.ok)throw Error('Stage invalid: '+(r.reason??name));
}
async function walk(x,z,r,tolerance=.7){
 const target=point(x,z);let noProgress=0;const end=stageLimit();
 while(Date.now()<end){
   const s=await state();if(s.vehicle)throw Error('Walking requested while seated');
   const d=dist(s.position,target);if(d<tolerance)return;
   const dx=x-s.position[0],dz=z-s.position[2],yaw=s.yaw;
   const f=-Math.sin(yaw)*dx-Math.cos(yaw)*dz,q=Math.cos(yaw)*dx-Math.sin(yaw)*dz;
   const k=Math.abs(f)>Math.abs(q)?(f>0?'w':'s'):(q>0?'d':'a');
   await hold([k],Math.min(650,Math.max(tolerance<.15?22:80,d*(tolerance<.15?95:115))));
   const n=await state(),remaining=dist(n.position,target);
   r.attempts.push({kind:'walk',key:k,target,position:n.position,zone:n.zone,remaining});
   noProgress=remaining<d-.025?0:noProgress+1;
   if(noProgress>9)throw Error('Walk stalled near '+JSON.stringify(n.position)+' toward '+JSON.stringify(target));
 }
 throw Error('Walk timeout toward '+JSON.stringify(target));
}
async function brake(){
 for(let i=0;i<12;i++){const s=await state();if(!s.vehicle)throw Error('Vehicle missing while braking');if(Math.abs(s.vehicle.speed)<.08)return;await hold(['space'],180);}
 throw Error('Vehicle did not stop');
}
const arc=(cx,cz,r,a,b)=>Array.from({length:13},(_,i)=>point(cx+r*Math.cos(a+(b-a)*i/12),cz+r*Math.sin(a+(b-a)*i/12)));
function driveRoute(start){
 const westStart=arc(48,15.875,3.9,Math.PI/2,Math.PI);
 const loop=trafficPaths['loop-a'];
 const cut=loop.findIndex((p,i)=>i>loop.length*.65&&p[0]===44.1&&p[2]<28);
 if(cut<0)throw Error('Could not derive return junction from native traffic route');
 const entry=arc(49.6,27.9,5.5,Math.PI,3*Math.PI/2);
 return [start,point(52,19.775),...westStart,...loop.slice(0,cut),...entry,point(53.3,22.4)];
}
async function follow(route,r){
 let i=1,stalls=0,best=Infinity;const end=Date.now()+300000;
 while(Date.now()<end){
   const s=await state(),v=s.vehicle;if(!v||v.id!=='estate.car')throw Error('Expected occupied car');
   const pos=v.position;
   while(i<route.length-1&&dist(pos,route[i])<1.15){i++;best=Infinity;stalls=0;}
   const remaining=dist(pos,route.at(-1));
   if(i===route.length-1&&remaining<1.1){await brake();return;}
   let j=i;const lookahead=2.1+Math.abs(v.speed)*.3;
   while(j<route.length-1&&dist(pos,route[j])<lookahead)j++;
   // Keep progress monotone even after passing a densely spaced waypoint.
   if(j>i&&dist(pos,route[j])<dist(pos,route[i])){i=j;best=Infinity;stalls=0;}
   const target=route[j],dx=target[0]-pos[0],dz=target[2]-pos[2],heading=Math.atan2(-dx,-dz);
   const error=wrap(heading-v.yaw),steer=Math.abs(error)>.10?(error>0?'a':'d'):null;
   const desired=i===route.length-1?Math.max(.9,Math.min(2.6,remaining)):Math.abs(error)>.22?2.6:5.2;
   const forward=v.speed>desired+.5?'space':v.speed<desired?'w':null;
   const keys=[forward,steer].filter(Boolean);
   if(keys.length)await hold(keys,Math.abs(error)>.25?180:240);else await sleep(160);
   const n=await state(),nv=n.vehicle;if(!nv)throw Error('Vehicle exited unexpectedly');
   const d=dist(nv.position,route[i]);
   if(d<best-.12){best=d;stalls=0;}else stalls++;
   r.attempts.push({kind:'drive',index:i,target,keys,vehicle:nv,zone:n.zone,remaining:dist(nv.position,route.at(-1)),trafficCount:n.trafficCount,movingTrafficCount:n.movingTrafficCount});
   if(stalls>45)throw Error('Driving stalled or yielded too long at waypoint '+i+' '+JSON.stringify(nv.position));
 }
 throw Error('Drive route deadline exceeded');
}
try{
 session=await openLaptopSession({mode:'dev',output,quality:'low',deadlineMs:360000});
 const qualification=await session.qualify();
 report.qualification=qualification;
 if(qualification===false||qualification?.valid===false||qualification?.ok===false)throw Error('Hardware qualification failed: '+JSON.stringify(qualification));
 report.initial=await state();await session.screenshot('00-original-spawn');
 await record('01-walk-to-car',async r=>{
   for(const [x,z] of [[45.5,19],[45.5,22.4],[52.5,22.4],[55.55,19.775]])await walk(x,z,r,.32); await walk(55.86,19.775,r,.10);
   const s=await state(),car=s.vehicles.find(v=>v.id==='estate.car');
   if(!car||car.occupied||dist(s.position,car.position)>2.65)throw Error('Parked car not within interaction range');
   const prompt=await session.evaluate('(()=>{const p=document.querySelector(\'.d-prompt\');return p&&!p.hidden&&p.getClientRects().length?p.innerText:null})()'); r.interactionPrompt=prompt; if(!prompt?.includes('Masuk mobil'))throw Error('Actual Masuk mobil action unavailable: '+JSON.stringify(prompt)); await session.press('e',120);await sleep(250);
   const n=await state();if(n.vehicle?.id!=='estate.car'||!n.vehicle.occupied)throw Error('E did not enter the actual car');
 });
 await record('02-throttle-brake-reverse',async r=>{
   const a=(await state()).vehicle;await hold(['w'],700);const b=(await state()).vehicle;
   if(b.speed<=.1||dist(a.position,b.position)<.12)throw Error('Forward throttle did not move');
   await brake();const c=(await state()).vehicle;
   await hold(['s'],450);const d=(await state()).vehicle;
   if(d.speed>=-.05||dist(c.position,d.position)<.05)throw Error('Reverse did not move');
   await brake();r.exercise={before:a,forward:b,stopped:c,reverse:d};
 });
 await record('03-car-perimeter-loop',async r=>{
   const v=(await state()).vehicle;
   r.path=driveRoute(v.position);await follow(r.path,r);
   const s=await state();if(dist(s.vehicle.position,point(53.3,22.4))>2)throw Error('Car did not return to public parking');
 });
 await record('04-exit-and-immediate-wasd',async r=>{
   await brake();await session.press('e',120);await sleep(180);
   const s=await state();if(s.vehicle||s.posture==='seated')throw Error('E did not return to walking');
   const v=s.vehicles.find(v=>v.id==='estate.car');
   const dx=s.position[0]-v.position[0],dz=s.position[2]-v.position[2];
   const f=-Math.sin(s.yaw)*dx-Math.cos(s.yaw)*dz,q=Math.cos(s.yaw)*dx-Math.sin(s.yaw)*dz;
   const k=Math.abs(f)>Math.abs(q)?(f>0?'w':'s'):(q>0?'d':'a');
   await hold([k],300);const n=await state();
   if(dist(n.position,s.position)<.06)throw Error('Immediate WASD after exit did not move');
   r.recoveredWith=k;
 });
 await record('05-walk-to-facility',async r=>{
   for(const [x,z] of [[56,29.5],[60,29.5],[74,29.5],[74,16],[79.4,16],[79.4,22.3],[81.7,22.3]])await walk(x,z,r,.5);
   const s=await state();if(!s.zone?.startsWith('EXT_FACILITY_PARK'))throw Error('Park/pavilion zone not reached');
   r.trafficActors=s.trafficActors;
   r.driverStateVerified=s.trafficActors.length>0&&s.trafficActors.every(v=>v.driver==='ai'&&v.occupied);
 });
 report.status='PASS: actual car route and pedestrian recovery';report.motor='UNVERIFIED in browser: native motor regression is separate';report.visualDriverReview='UNVERIFIED: screenshots require visual review';process.exitCode=0;
}catch(e){report.errors.push({stage,error:String(e?.stack??e)});report.status='UNVERIFIED: '+stage;process.exitCode=1;}
finally{
 try{await release();if(session){try{report.last=await session.snap();await session.screenshot('final-'+(process.exitCode?'failed':'reached'));}catch(e){report.errors.push({stage:'final-capture',error:String(e)});}await session.close();report.session=session.report;}}
 catch(e){report.errors.push({stage:'cleanup',error:String(e)});process.exitCode=1;}
 report.finished=new Date().toISOString();report.exitCode=process.exitCode??0;writeFileSync(path.join(output,'drive-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}
