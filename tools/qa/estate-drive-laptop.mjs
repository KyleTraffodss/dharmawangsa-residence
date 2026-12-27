import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { openLaptopSession } from './a133-diagnostic-helper.mjs';
import { driveRoute,linePath,continuousRoutePilot,driveKeyPlan,rearCorridor } from './estate-drive-route.mjs';
import { walkPilot } from './estate-walk-route.mjs';

const root=process.cwd(), tag=new Date().toISOString().replace(/[:.]/g,'-');
const args=process.argv.slice(2),profile=args.includes('--profile');
const outputArg=args.find(a=>!a.startsWith('--'));
if(args.some(a=>a.startsWith('--')&&a!=='--profile')||args.filter(a=>!a.startsWith('--')).length>1)throw Error('Usage: node tools/qa/estate-drive-laptop.mjs [output] [--profile]');
const output=path.resolve(root,outputArg??'vault/sessions/estate-drive-'+tag);
if(!output.startsWith(root+path.sep))throw Error('Choose output inside project');
mkdirSync(output,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const point=(x,z)=>[x,0,z];
const stageLimit=()=>Date.now()+90000;
const report={started:new Date().toISOString(),mode:'DEV read-only diagnostics; real keyboard controls',profile,performanceGate:'NOT EVALUATED: DEV diagnostic FPS only',stages:[],errors:[],status:'UNVERIFIED'};
let session,stage='launch',held=new Set(),sampling=false;
async function release(keys=[...held]){
 if(!session)return;let failure;
 for(const k of keys){if(!held.has(k))continue;try{await session.key(k,false);held.delete(k);}catch(e){failure??=e;}}
 if(failure)throw failure;
}
async function down(k){if(!k||held.has(k))return;held.add(k);await session.key(k,true);}
async function drivePulse(plan){
 const started=performance.now(),prior=[...held],events=[];
 for(const k of ['a','d'])if(k!==plan.steer&&held.has(k)){await release([k]);events.push({key:k,down:false,atMs:performance.now()-started});}
 if(plan.steer&&!held.has(plan.steer)){await down(plan.steer);events.push({key:plan.steer,down:true,atMs:performance.now()-started});}
 let propulsionMs=0;
 try{
   if(plan.propulsion){await down(plan.propulsion);events.push({key:plan.propulsion,down:true,atMs:performance.now()-started});}
   const before=performance.now();await sleep(plan.ms);propulsionMs=performance.now()-before;
 }finally{
   if(plan.propulsion){await release([plan.propulsion]);events.push({key:plan.propulsion,down:false,atMs:performance.now()-started});}
 }
 return {phase:'continuous-steer',prior,plan,events,propulsionMs,elapsedMs:performance.now()-started,held:[...held]};
}
async function hold(keys,ms){
 try{for(const k of keys){await down(k);}await sleep(ms);}
 finally{await release();}
}
async function state(){
 const {s,visible}=await session.evaluate("({s:globalThis.__ESTATE_QA__?.snapshot()??null,visible:document.visibilityState==='visible'&&document.hasFocus()})");
 if(!s?.ready||s.mode!=='play'||!s.pointerLocked||!s.position?.every(Number.isFinite)||!Number.isFinite(s.yaw))
   throw Error('DEV state unavailable or not playing: '+JSON.stringify(s));
 if(!visible)throw Error('Game page not visible/focused');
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
   try{r.final=await session.snap();if(profile&&r.frames?.valid)r.cpuProfile=await session.evaluate('globalThis.__ESTATE_PERF__?.snapshot() ?? null');await session.screenshot(name+'-'+(r.ok?'reached':'failed'));}
   catch(e){r.captureError=String(e);}
 }
 if(!r.ok)throw Error('Stage invalid: '+(r.reason??name));
}
async function walk(x,z,r,tolerance=.7){
 const target=point(x,z);let noProgress=0,noMotion=0,detours=0,waits=0;const end=stageLimit();
 while(Date.now()<end){
   const s=await state();if(s.vehicle)throw Error('Walking requested while seated');
   const d=dist(s.position,target);if(d<tolerance)return;
   const pilot=walkPilot(s,target,tolerance);
   if(pilot.kind==='wait')await sleep(pilot.ms);else await hold([pilot.key],pilot.ms);
   const n=await state(),remaining=dist(n.position,target),moved=dist(s.position,n.position);
   r.attempts.push({kind:'walk',key:pilot.key??null,target,position:n.position,zone:n.zone,remaining,pilot:pilot.kind,blockers:pilot.blockers,detourPath:pilot.path,reason:pilot.reason});
   noMotion=moved<.015?noMotion+1:0;
   if(pilot.kind==='detour'){detours++;noProgress=0;}else if(pilot.kind==='wait'){waits++;noProgress++;}else{noProgress=remaining<d-.025?0:noProgress+1;}
   if(detours>80||waits>15||noMotion>12||noProgress>9)throw Error('Walk stalled near '+JSON.stringify(n.position)+' toward '+JSON.stringify(target)+'; bounded detours='+detours+', waits='+waits+', motionless='+noMotion);
 }
 throw Error('Walk timeout toward '+JSON.stringify(target));
}
async function brake(){
 await release();
 for(let i=0;i<12;i++){const s=await state();if(!s.vehicle)throw Error('Vehicle missing while braking');if(Math.abs(s.vehicle.speed)<.08)return;await hold(['space'],180);}
 throw Error('Vehicle did not stop');
}
function segmentDistance(p,a,b){
 const dx=b[0]-a[0],dz=b[2]-a[2],norm=dx*dx+dz*dz;
 const t=norm?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[2]-a[2])*dz)/norm)):0;
 return Math.hypot(p[0]-a[0]-dx*t,p[2]-a[2]-dz*t);
}
async function recoverTraffic(route,i,r,deadline){
 await release();
 // One bounded yield maneuver. Actual collision/controller remains authoritative.
 const start=await state(),v=start.vehicle;
 if(!v||Math.abs(v.speed)>.15)throw Error('Recovery requires stopped car');
 const nearby=(start.trafficActors??[]).filter(a=>dist(a.position,v.position)<7);
 const rec={kind:'bounded-recovery',waypoint:i,before:start,target:route[i],nearby,reason:nearby.length?'traffic or edge stall':'supported-edge stall, no nearby traffic required'};r.attempts.push(rec);
 await brake();
 const settled=await state(),car=settled.vehicle;
 // Conservative rear corridor check; native swept collision still governs motion.
 const corridor=rearCorridor(car,settled.vehicles);rec.rearCorridor=corridor;
 if(!corridor.clear)throw Error('Recovery rear traffic corridor not clear');
 await hold(['s'],1000);
 const reversed=await state();rec.reversed=reversed;
 if(!reversed.vehicle||reversed.vehicle.speed>=-.05||dist(car.position,reversed.vehicle.position)<.35||dist(car.position,reversed.vehicle.position)>2.2)
   throw Error('Recovery reverse did not move safely');
 await brake();rec.stopped=await state();
 if(!rec.stopped.vehicle||dist(car.position,rec.stopped.vehicle.position)>3.2)throw Error('Recovery total reverse distance exceeded bound');
 const clearUntil=Math.min(deadline,Date.now()+12000);
 while(Date.now()<clearUntil){
   const n=await state(),p=n.vehicle?.position;
   if(!p)throw Error('Car exited during recovery');
   let j=i;while(j<route.length-1&&dist(p,route[j])<4.5)j++;
   const conflicts=(n.trafficActors??[]).filter(a=>dist(a.position,p)<9&&segmentDistance(a.position,p,route[j])<3.2);
   rec.clearance={position:p,target:route[j],traffic:conflicts,checkedAt:new Date().toISOString()};
   if(!conflicts.length){rec.success=true;await session.screenshot('traffic-recovery-clear');return dist(car.position,p);}
   await sleep(250);
 }
 throw Error('Recovery timed out waiting for traffic clearance at waypoint '+i);
}
async function follow(route,r){
 const path=linePath(route),total=path.lengths.at(-1);
 let progress=0,earnedProgress=0,progressMark=0,lastProgressAt=Date.now(),recovered=false,lastPulseEnded=null,lastPulseStarted=null;
 const end=Date.now()+300000;
 while(Date.now()<end){
   const s=await state(),v=s.vehicle;if(!v||v.id!=='estate.car')throw Error('Expected occupied car');
   const pilot=continuousRoutePilot(path,v,progress);
   progress=pilot.progress;
   const remaining=dist(v.position,route.at(-1));
   if(progress>=total-.8&&remaining<1.1){await brake();return;}
   const plan=driveKeyPlan(pilot),keys=[plan.propulsion,plan.steer].filter(Boolean);
   const pulseStart=performance.now(),gapBeforeMs=lastPulseEnded===null?null:pulseStart-lastPulseEnded,cycleIntervalMs=lastPulseStarted===null?null:pulseStart-lastPulseStarted;
   lastPulseStarted=pulseStart;
   const command=await drivePulse(plan);lastPulseEnded=performance.now();
   // Steering stays held during the CDP read/decision gap. Propulsion is
   // released independently; actual transient times and native angle recorded.

   const n=await state(),nv=n.vehicle;if(!nv)throw Error('Vehicle exited unexpectedly');
   const next=continuousRoutePilot(path,nv,progress);
   progress=next.progress;earnedProgress=Math.max(earnedProgress,progress);
   if(progress>=progressMark+.12){progressMark=progress;lastProgressAt=Date.now();}
   r.attempts.push({kind:'drive',index:next.index,target:pilot.target,keys,command,actualIntervalMs:command.elapsedMs,gapBeforeMs,cycleIntervalMs,stateReadMs:performance.now()-lastPulseEnded,steeringBefore:v.steering,steeringAfter:nv.steering,snapshotKeys:n.keys,recovered,vehicle:nv,zone:n.zone,
     remaining:dist(nv.position,route.at(-1)),progress,earnedProgress,total,crossTrack:Number.isFinite(next.crossTrack)?next.crossTrack:null,
     desiredSpeed:pilot.desired,turning:pilot.turning,trafficCount:n.trafficCount,movingTrafficCount:n.movingTrafficCount});
   if(Date.now()-lastProgressAt>14000){
     if(recovered)throw Error('Driving stalled after one bounded recovery at waypoint '+next.index+' '+JSON.stringify(nv.position));
     recovered=true;if(profile)r.stallProfile=await session.evaluate('globalThis.__ESTATE_PERF__?.snapshot() ?? null');
     const retreat=await recoverTraffic(route,next.index,r,end);
     // Reacquire a bounded interval behind the already earned route progress.
     progress=Math.max(0,progress-Math.min(4,retreat+.65));lastPulseStarted=lastPulseEnded=null;
     progressMark=progress;lastProgressAt=Date.now();
   }
 }
 throw Error('Drive route deadline exceeded');
}

try{
 session=await openLaptopSession({mode:'dev',output,quality:'low',profile,deadlineMs:360000});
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
 try{try{await release();}catch(e){report.errors.push({stage:'key-release',error:String(e)});process.exitCode=1;}if(session){try{report.last=await session.snap();await session.screenshot('final-'+(process.exitCode?'failed':'reached'));}catch(e){report.errors.push({stage:'final-capture',error:String(e)});}await session.close();report.session=session.report;}}
 catch(e){report.errors.push({stage:'cleanup',error:String(e)});process.exitCode=1;}
 report.finished=new Date().toISOString();report.exitCode=process.exitCode??0;writeFileSync(path.join(output,'drive-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}
