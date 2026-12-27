import { trafficPaths } from '../../src/game/traffic-paths.ts';

// Keyboard-only QA pilot. Arc-length projection prevents dense waypoints from
// being skipped on the inside of a bend. The real native vehicle contacts
// remain authoritative; this module never sets pose, speed or traffic state.
const point=(x,z)=>[x,0,z];
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const arc=(cx,cz,r,a,b)=>Array.from({length:13},(_,i)=>point(cx+r*Math.cos(a+(b-a)*i/12),cz+r*Math.sin(a+(b-a)*i/12)));
export function driveRoute(start){
 // Match the native perimeter's 5.5m bend radius. The old 3.9m entry plus
 // delayed binary steering drove the left-front wheel onto non-road support.
 const westStart=arc(49.6,14.275,5.5,Math.PI/2,Math.PI);
 const loop=trafficPaths['loop-a'];
 const cut=loop.findIndex((p,i)=>i>loop.length*.65&&p[0]===44.1&&p[2]<28);
 if(cut<0)throw Error('Could not derive return junction from native traffic route');
 const entry=arc(49.6,27.9,5.5,Math.PI,3*Math.PI/2);
 return [start,point(52,19.775),...westStart,...loop.slice(1,cut),...entry,point(53.3,22.4)];
}
export function linePath(route){
 const lengths=[0];
 for(let i=1;i<route.length;i++)lengths.push(lengths.at(-1)+dist(route[i],route[i-1]));
 return {route,lengths};
}
function pointAt(p,s){
 let i=1;while(i<p.route.length-1&&p.lengths[i]<s)i++;
 const n=p.lengths[i]-p.lengths[i-1],t=n?clamp((s-p.lengths[i-1])/n,0,1):0,a=p.route[i-1],b=p.route[i];
 return point(a[0]+(b[0]-a[0])*t,a[2]+(b[2]-a[2])*t);
}
export function routePilot(p,v,previousProgress){
 const total=p.lengths.at(-1);
 let best=Infinity,s=previousProgress,index=1;
 // Project onto only the next short route interval, not a distant parallel
 // segment. Progress is monotone even after a bounded traffic yielding stop.
 for(let i=1;i<p.route.length;i++){
   const a=p.route[i-1],b=p.route[i],n=p.lengths[i]-p.lengths[i-1];
   if(n<1e-6||p.lengths[i]<previousProgress-.1||p.lengths[i-1]>previousProgress+4)continue;
   const t=clamp(((v.position[0]-a[0])*(b[0]-a[0])+(v.position[2]-a[2])*(b[2]-a[2]))/(n*n),0,1);
   const k=p.lengths[i-1]+t*n;
   if(k<previousProgress-.1||k>previousProgress+4)continue;
   const d=dist(v.position,point(a[0]+(b[0]-a[0])*t,a[2]+(b[2]-a[2])*t));
   if(d<best){best=d;s=k;}
 }
 const progress=Math.max(previousProgress,s);
 while(index<p.route.length-1&&p.lengths[index]<progress)index++;
 const target=pointAt(p,Math.min(total,progress+2.15+Math.abs(v.speed)*.35));
 const dx=target[0]-v.position[0],dz=target[2]-v.position[2];
 const error=wrap(v.yaw-Math.atan2(-dx,-dz)),range=Math.max(.4,Math.hypot(dx,dz));
 const desiredSteer=clamp(Math.atan(2.55*2*Math.sin(error)/range),-.66,.66);
 // Pulse key steering only as long as the measured native front-wheel angle
 // is below the pure-pursuit angle, rather than applying sustained full lock.
 const right=Math.abs(desiredSteer)>.045&&Math.sign(desiredSteer)*v.steering<Math.abs(desiredSteer)+.055
   ?Math.sign(desiredSteer):0;
 const p0=pointAt(p,progress),p1=pointAt(p,Math.min(total,progress+2)),p2=pointAt(p,Math.min(total,progress+5.5));
 const heading1=Math.atan2(p1[0]-p0[0],p1[2]-p0[2]),heading2=Math.atan2(p2[0]-p1[0],p2[2]-p1[2]);
 const bend=Math.abs(wrap(heading2-heading1));
 const turning=bend>.14||Math.abs(desiredSteer)>.12;
 // Preview speed before the curve, not after the heading has diverged.
 const desired=Math.min(turning?1.65:4.2,Math.max(.55,(total-progress)*.65));
 return {progress,index,target,crossTrack:best,desired,turning,right,forward:v.speed<desired-.07?1:0,jump:v.speed>desired+.15};
}

// Actual browser CDP gaps release propulsion but must not release the steering
// key unless the next sampled controller decision changes direction/centres.
export function continuousRoutePilot(p,v,previousProgress){
  const q=routePilot(p,v,previousProgress);
  const desired=q.turning?Math.min(q.desired,1.25):q.desired;
  return {...q,desired,forward:v.speed<desired-.07?1:0,jump:v.speed>desired+.15};
}
export function driveKeyPlan(pilot){
  return {steer:pilot.right>0?'d':pilot.right<0?'a':null,
    propulsion:pilot.jump?'space':pilot.forward?'w':null,ms:pilot.turning?120:150};
}
export function rearCorridor(car,vehicles){
  const rear=point(car.position[0]+Math.sin(car.yaw)*4.5,car.position[2]+Math.cos(car.yaw)*4.5);
  const dx=rear[0]-car.position[0],dz=rear[2]-car.position[2],normal=dx*dx+dz*dz;
  const blockers=vehicles.filter(a=>{
    if(a.id===car.id)return false;
    const x=a.position[0]-car.position[0],z=a.position[2]-car.position[2];
    const t=clamp((x*dx+z*dz)/normal,0,1);
    return x*Math.sin(car.yaw)+z*Math.cos(car.yaw)>.2&&Math.hypot(x-dx*t,z-dz*t)<2.7;
  });
  return {rear,blockers,clear:blockers.length===0};
}
