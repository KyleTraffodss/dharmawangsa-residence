import path from 'node:path';
import { mkdirSync, writeFileSync, realpathSync } from 'node:fs';
import { openLaptopSession } from './laptop-session.mjs';

const root=realpathSync(process.cwd());
const stamp=new Date().toISOString().replace(/[:.]/g,'-');
const output=path.resolve(root,process.argv[2]??'vault/sessions/estate-lod-'+stamp);
const relative=path.relative(root,output);
if(!relative||relative==='..'||relative.startsWith('..'+path.sep)||path.isAbsolute(relative))throw Error('Output must be inside project');
mkdirSync(output,{recursive:true});
const actual=path.relative(root,realpathSync(output));
if(!actual||actual==='..'||actual.startsWith('..'+path.sep)||path.isAbsolute(actual))throw Error('Output resolves outside project');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const planar=(p,x,z)=>Math.hypot(p[0]-x,p[2]-z);
const report={mode:'DEV visual evidence only',started:new Date().toISOString(),sessions:[],poseComparisons:[],errors:[],
  limitation:'No renderer LOD counters exposed through read-only QA snapshot. Screenshots require human visual review; actor flags and distance alone do not prove visible driver, proxy or actual model. DEV RAF is not production FPS.'};
const checkpoints=[['villa-far',21,19],['connector',45.5,19],['villa-near',45.5,-15.5],['traffic',49.6,-15.5],['return-connector',45.5,19],['villa-retreat',21,19]];
const villa=[61.5,-15.5], plot=[51,72,-23,-8];
const plotDistance=p=>Math.hypot(Math.max(plot[0]-p[0],0,p[0]-plot[1]),Math.max(plot[2]-p[2],0,p[2]-plot[3]));
async function state(s){
  const q=await s.qualify(),p=await s.snap();
  if(!q.ok||!p?.position?.every(Number.isFinite)||p.mode!=='play'||p.vehicle)throw Error('Visibility/foot play interrupted: '+JSON.stringify({q,mode:p?.mode,vehicle:p?.vehicle?.id}));
  return p;
}
async function reach(s,name,x,z){
  let previous=Infinity,stalls=0;const end=Date.now()+55000;
  while(Date.now()<end){
    const p=await state(s),dx=x-p.position[0],dz=z-p.position[2],d=Math.hypot(dx,dz);
    if(d<.55)return p;
    stalls=d<previous-.025?0:stalls+1;previous=d;
    if(stalls>=7)throw Error('No waypoint progress '+name+' at '+JSON.stringify(p.position));
    const f=-Math.sin(p.yaw)*dx-Math.cos(p.yaw)*dz,r=Math.cos(p.yaw)*dx-Math.sin(p.yaw)*dz;
    const k=Math.abs(f)>Math.abs(r)?(f>0?'w':'s'):(r>0?'d':'a');
    await s.press(k,Math.min(700,Math.max(60,d*110)));
  }
  throw Error('Waypoint timeout '+name);
}
async function face(s,target){
  for(let i=0;i<22;i++){
    const p=await state(s);
    const desired=Array.isArray(target)?Math.atan2(p.position[0]-target[0],p.position[2]-target[1]):target;
    const err=wrap(desired-p.cameraYaw);
    if(Math.abs(err)<.065)return p;
    await s.press(err>0?'q':'r',Math.max(35,Math.min(500,Math.abs(err)*850)));
  }
  throw Error('Camera aim timeout');
}
async function evidence(s,rec,name,p){
  const q=await s.qualify();if(!q.ok)throw Error('Screenshot preflight '+name);
  const file=await s.screenshot(name);
  const after=await state(s);
  rec.evidence.push({name,file,position:p.position,yaw:p.cameraYaw,pitch:p.cameraPitch,zone:p.zone,quality:p.quality,
    plotDistanceLowerBound:plotDistance(p.position),postCapture:{position:after.position,yaw:after.cameraYaw,zone:after.zone},
    trafficActors:p.trafficActors.map(a=>({id:a.id,kind:a.kind,occupied:a.occupied,driver:a.driver,position:a.position,speed:a.speed,distance:planar(p.position,a.position[0],a.position[2])}))});
}
async function trafficEvidence(s,rec){
  // Traffic travels along the west road. Hold a fixed north-facing camera;
  // capture only an actual occupied actor inside its horizontal viewing cone.
  const p=await face(s,0);
  await evidence(s,rec,'traffic-reference',p);
  const categories=new Set(['near-car','far-car','near-motor','far-motor']);
  const deadline=Date.now()+65000;
  while(categories.size&&Date.now()<deadline){
    const v=await state(s);
    for(const a of v.trafficActors){
      if(!a.occupied||a.driver!=='ai'||Math.abs(a.speed)<.1)continue;
      const d=planar(v.position,a.position[0],a.position[2]);
      const aim=Math.atan2(v.position[0]-a.position[0],v.position[2]-a.position[2]);
      const category=d>5&&d<24?'near-'+a.kind:d>35&&d<65?'far-'+a.kind:null;
      if(!category||!categories.has(category)||Math.abs(wrap(aim-v.cameraYaw))>.38)continue;
      await evidence(s,rec,'traffic-'+category,v);
      rec.trafficCaptures.push({category,actor:a.id,distance:d,position:a.position,occupied:a.occupied});
      categories.delete(category);break;
    }
    await sleep(150);
  }
  rec.unobservedTrafficCategories=[...categories];
}
async function run(quality){
  const rec={quality,evidence:[],trafficCaptures:[],waypoints:[],unobservedTrafficCategories:[],routeVerified:false,visualPass:'UNVERIFIED - manual screenshot review'};
  report.sessions.push(rec);
  let s;
  try{
    s=await openLaptopSession({mode:'dev',quality,output:path.join(output,quality),deadlineMs:360000});
    rec.qualification=await s.qualify();if(!rec.qualification.ok)throw Error('Physical preflight failed');
    for(const [name,x,z] of checkpoints){
      const p=await reach(s,name,x,z);rec.waypoints.push({name,target:[x,z],position:p.position,zone:p.zone});
      if(name==='traffic'){await trafficEvidence(s,rec);continue;}
      if(name.startsWith('villa-')){
        const aimed=await face(s,villa);
        if(aimed.quality!==quality)throw Error('Wrong preset '+aimed.quality);
        // Plot includes the authored envelope so its distance is a conservative lower bound.
        if(name!=='villa-near'&&plotDistance(aimed.position)<=34)throw Error('Far envelope distance not established');
        if(name==='villa-near'&&planar(aimed.position,...villa)>=26)throw Error('Near position not established');
        await evidence(s,rec,name,aimed);
      }
    }
    rec.routeVerified=true;
  }catch(e){rec.error=String(e?.stack??e);throw e;}
  finally{if(s){await s.close();rec.session=s.report;}}
}
try{
  await run('low'); // do not start a second hardware session if the first fails
  await run('high');
  for(const a of report.sessions[0].evidence){
    const b=report.sessions[1].evidence.find(x=>x.name===a.name);if(!b)continue;
    const positionDelta=planar(a.position,b.position[0],b.position[2]);
    const yawDelta=Math.abs(wrap(a.yaw-b.yaw)),pitchDelta=Math.abs(a.pitch-b.pitch);
    report.poseComparisons.push({name:a.name,positionDelta,yawDelta,pitchDelta,matched:positionDelta<=1.1&&yawDelta<=.13&&pitchDelta<=.1});
  }
  report.manualReviewRequired=true;report.visualPass='UNVERIFIED';
}catch(e){report.errors.push(String(e?.stack??e));process.exitCode=1;}
finally{report.finished=new Date().toISOString();report.exitCode=process.exitCode??0;writeFileSync(path.join(output,'lod-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));}
