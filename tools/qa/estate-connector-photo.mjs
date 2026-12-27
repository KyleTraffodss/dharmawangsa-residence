import path from 'node:path';
import {mkdirSync,writeFileSync,readFileSync,realpathSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {openLaptopSession} from './a133-diagnostic-helper.mjs';
import {walkPilot} from './estate-walk-route.mjs';
const root=realpathSync(process.cwd()),output=path.resolve(root,process.argv[2]??'vault/sessions/a267-connector-photo');
const inside=(a,b)=>{const rel=path.relative(a,b);return !!rel&&rel!=='..'&&!rel.startsWith('..'+path.sep)&&!path.isAbsolute(rel)};
if(!inside(root,output))throw Error('Output must be inside project');
mkdirSync(output,{recursive:true});if(!inside(root,realpathSync(output)))throw Error('Unsafe output');
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),dist=(p,q)=>Math.hypot(p[0]-q[0],p[2]-q[2]);
const target=[25.907561661069295,0,21.628329116518216],originalYaw=-3.0681,pitch=-.0672;
const report={commit:'b72c8c7',productCommit:'8013ba0',target,originalYaw,pitch,mode:'DEV real pointer/keyboard only, separate visual evidence not timed FPS',started:new Date().toISOString(),attempts:[],captures:[],errors:[]};
let session;async function state(){const [q,v]=[await session.qualify(),await session.snap()];if(!q.ok||!v?.ready||v.mode!=='play'||v.vehicle||v.quality!=='low'||!v.pointerLocked)throw Error('Physical foot qualification failed: '+JSON.stringify({q,mode:v?.mode,quality:v?.quality,pointerLocked:v?.pointerLocked}));return {q,v};}
async function walk(t,tolerance){const end=Date.now()+85000;let stuck=0;while(Date.now()<end){const {v}=await state();const d=dist(v.position,t);if(d<tolerance)return;const p=walkPilot(v,t,tolerance);if(p.done)return;if(p.kind==='wait')await sleep(p.ms);else await session.press(p.key,p.ms);const n=(await state()).v;report.attempts.push({target:t,pilot:p,position:n.position,remaining:dist(n.position,t)});stuck=dist(v.position,n.position)<.015?stuck+1:0;if(stuck>12)throw Error('Walk motionless '+JSON.stringify(n.position));}throw Error('Walk deadline '+JSON.stringify(t));}
async function pitchKey(up,ms){const k=up?'ArrowUp':'ArrowDown',n=up?38:40,p={key:k,code:k,windowsVirtualKeyCode:n,nativeVirtualKeyCode:n};await session.send('Input.dispatchKeyEvent',{...p,type:'rawKeyDown'});try{await sleep(ms);}finally{await session.send('Input.dispatchKeyEvent',{...p,type:'keyUp'});}}
async function aim(yaw){for(let i=0;i<24;i++){const {v}=await state(),e=wrap(yaw-v.cameraYaw),dy=pitch-v.cameraPitch;if(Math.abs(e)<.035&&Math.abs(dy)<.025)return;if(Math.abs(e)>=.035)await session.press(e>0?'q':'r',Math.min(450,Math.max(25,Math.abs(e)*650)));else await pitchKey(dy>0,Math.min(300,Math.max(25,Math.abs(dy)*600)));}throw Error('Aim tolerance exceeded');}
const pose=v=>({position:v.position,yaw:v.cameraYaw,pitch:v.cameraPitch,keys:v.keys,velocity:v.velocity,frameMs:v.frameMs});
const stablePose=(a,b)=>dist(a.position,b.position)<=.05&&Math.abs(wrap(a.cameraYaw-b.cameraYaw))<=.015&&Math.abs(a.cameraPitch-b.cameraPitch)<=.015&&a.keys?.length===0&&b.keys?.length===0;
const matched=(v,yaw)=>dist(v.position,target)<=.40&&Math.abs(v.position[1]-target[1])<=.05&&Math.abs(wrap(v.cameraYaw-yaw))<=.065&&Math.abs(v.cameraPitch-pitch)<=.05;
async function capture(name,yaw){
 // Source uses game.cameraYaw/Pitch directly in display.render each frame.
 // Wait for released controls and settled actual snapshots across rendered
 // frames, not just the first in-tolerance orientation after keyup.
 const settleDeadline=Date.now()+14000,observations=[];let before,prev,count=0;
 await aim(yaw);
 while(Date.now()<settleDeadline){
   await session.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))');
   const current=await state();observations.push(pose(current.v));
   if(matched(current.v,yaw)&&prev&&stablePose(prev.v,current.v))count++;else count=0;
   if(count>=3){before=current;break;}
   if(!matched(current.v,yaw)&&current.v.keys?.length===0){await aim(yaw);count=0;prev=undefined;}
   else prev=current;
   await sleep(180);
 }
 if(!before){report.captures.push({name,stable:false,observations,error:'Photo pose did not settle'});throw Error('Photo pose did not settle');}
 const time=await session.evaluate("document.querySelector('.d-clock')?.getAttribute('aria-label')??null");
 const f=await session.screenshot(name),after=await state();
 const stable=stablePose(before.v,after.v)&&matched(after.v,yaw);
 report.captures.push({name,position:before.v.position,yaw:before.v.cameraYaw,pitch:before.v.cameraPitch,quality:before.v.quality,zone:before.v.zone,time,canvas:before.q.canvas,viewport:before.q.viewport,renderer:before.q.renderer,stable,positionError:dist(before.v.position,target),yawError:Math.abs(wrap(before.v.cameraYaw-yaw)),pitchError:Math.abs(before.v.cameraPitch-pitch),before:pose(before.v),after:pose(after.v),drift:{position:dist(before.v.position,after.v.position),yaw:Math.abs(wrap(before.v.cameraYaw-after.v.cameraYaw)),pitch:Math.abs(before.v.cameraPitch-after.v.cameraPitch)},observations,file:path.basename(f.path),bytes:statSync(f.path).size,sha256:createHash('sha256').update(readFileSync(f.path)).digest('hex')});
 if(!stable)throw Error('Photo pose drift');
}
try{session=await openLaptopSession({mode:'dev',quality:'low',output,deadlineMs:230000});report.preflight=await session.qualify();await walk([25.9,0,19],.32);await walk(target,.12);await capture('connector-south-original-pose',originalYaw);await capture('connector-north-opposed',wrap(originalYaw+Math.PI));report.status='PASS capture only, review required';}
catch(e){report.status='UNVERIFIED';report.errors.push(String(e?.stack??e));process.exitCode=1;}finally{if(session){await session.close();report.session=session.report;}report.finished=new Date().toISOString();report.exitCode=process.exitCode??0;writeFileSync(path.join(output,'connector-photo-report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,preflight:report.preflight,captures:report.captures,errors:report.errors,attempts:report.attempts.length,exitCode:report.exitCode}));}
