import type { V3 } from '../contract.ts';
import type { SceneIndex } from './scene.ts';
import type { InputFrame, VehicleState } from './types.ts';
import { stepVehicle, vehicleDimensions } from './vehicles.ts';
import { trafficPaths } from './traffic-paths.ts';

const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
const wrap=(n:number)=>Math.atan2(Math.sin(n),Math.cos(n));
const distance=(x:number,z:number,p:V3)=>Math.hypot(p[0]-x,p[2]-z);
// A vehicle centre near our lane centre is a queue leader, even for a narrow motor.
// A genuinely lateral crossing must retain the existing swept-safe creep policy.
const queueCentre=(lateral:number,width:number)=>lateral<=Math.max(1.2,width/2+.5);
type RouteSegment={dx:number;dz:number;len:number;len2:number};
/** Routes are the fixed, readonly estate polylines; compute only their static
 * geometry once rather than recomputing lengths for every actor/tick. */
const routeSegments=new WeakMap<readonly V3[],readonly RouteSegment[]>();
function segmentsFor(path:readonly V3[]):readonly RouteSegment[]{
  let segments=routeSegments.get(path);
  if(!segments){
    segments=path.map((b,i)=>{
      const a=path[(i+path.length-1)%path.length],dx=b[0]-a[0],dz=b[2]-a[2];
      return {dx,dz,len:Math.hypot(dx,dz),len2:dx*dx+dz*dz};
    });
    routeSegments.set(path,segments);
  }
  return segments;
}

/** Select a target on the route polyline, not just the next densely sampled point.
 * Progress is monotonic modulo the loop and only advances when a waypoint is
 * reached or passed close to its incoming segment. */
function pursuit(state:VehicleState,path:readonly V3[],lookahead:number):[number,number,number]{
  const n=path.length,segments=segmentsFor(path),traffic=state.traffic!,x=state.position[0],z=state.position[2];
  let i=Number.isInteger(traffic.waypoint)?((traffic.waypoint%n)+n)%n:1;
  for(let count=0;count<Math.min(n,12);count++){
    const a=path[(i+n-1)%n],b=path[i],{dx,dz,len}=segments[i];
    if(len<1e-6){i=(i+1)%n;continue;}
    const along=((x-a[0])*dx+(z-a[2])*dz)/len;
    const lateral=Math.abs((x-a[0])*dz-(z-a[2])*dx)/len;
    if(distance(x,z,b)<.35||(along>=len&&lateral<1.4)){i=(i+1)%n;continue;}
    break;
  }
  traffic.waypoint=i;
  const a=path[(i+n-1)%n],{dx,dz,len2}=segments[i];
  const t=len2>1e-8?clamp(((x-a[0])*dx+(z-a[2])*dz)/len2,0,1):0;
  let px=a[0]+dx*t,pz=a[2]+dz*t,left=lookahead;
  for(let count=0;count<n;count++){
    const q=path[i],seg=count===0?Math.hypot(q[0]-px,q[2]-pz):segments[i].len;
    if(seg>1e-6&&left<=seg)return [px+(q[0]-px)*left/seg,pz+(q[2]-pz)*left/seg,traffic.waypoint];
    left-=seg;px=q[0];pz=q[2];i=(i+1)%n;
  }
  return [px,pz,traffic.waypoint];
}

/** Forward free distance along a short vehicle corridor. The width and length of
 * another vehicle are projected from its actual yaw; lateral vehicles do not
 * permanently freeze the lane. Ground-level pedestrians get a wider safety gap. */
function freeAhead(state:VehicleState,others:readonly VehicleState[],pedestrian:V3|undefined,reverse=false):number{
  const own=vehicleDimensions(state.kind),x=state.position[0],z=state.position[2];
  const sinYaw=Math.sin(state.yaw),cosYaw=Math.cos(state.yaw);
  const direction=reverse?-1:1;
  const fx=-sinYaw*direction,fz=-cosYaw*direction,rx=cosYaw,rz=-sinYaw;
  let gap=Infinity;
  function inspect(px:number,pz:number,halfWidth:number,halfLength:number,margin:number,lateralMargin=margin){
    const dx=px-x,dz=pz-z,along=dx*fx+dz*fz,lateral=Math.abs(dx*rx+dz*rz);
    if(along+halfLength<=0||lateral>own.width/2+halfWidth+lateralMargin)return;
    gap=Math.min(gap,along-own.length/2-halfLength-margin);
  }
  if(pedestrian&&Math.abs(pedestrian[1]-state.position[1])<1.5)
    inspect(pedestrian[0],pedestrian[2],.285,.285,.45);
  for(const other of others){
    if(other===state||other.id===state.id||Math.abs(other.position[1]-state.position[1])>1.5)continue;
    const d=vehicleDimensions(other.kind),angle=other.yaw-state.yaw;
    const c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
    const w=(d.width*c+d.length*s)/2,l=(d.length*c+d.width*s)/2;
    // Leave a manoeuvring player enough room to correct or reverse instead of tailgating.
    const lateral=Math.abs((other.position[0]-x)*rx+(other.position[2]-z)*rz);
    const margin=!reverse&&!other.driver&&other.occupied&&other.speed<=2&&queueCentre(lateral,own.width) ? .35+2.4 : .35;
    inspect(other.position[0],other.position[2],w,l,margin,.35);
    // Brief prediction for crossing vehicles, but don't predict a following
    // vehicle into the front of this one when it is travelling in the same lane.
    if(s>.35&&Math.abs(other.speed)>.1)
      inspect(other.position[0]-Math.sin(other.yaw)*other.speed*.65,other.position[2]-Math.cos(other.yaw)*other.speed*.65,w,l,margin,.35);
  }
  return gap;
}

/** Only a stationary, crossing vehicle whose centre lies outside our lane can
 * request a bounded creep. The ordinary forward corridor still protects every
 * other actor, while stepVehicle always checks the actual swept OBB of ALL
 * vehicles and solid support. No creep while a pedestrian is present. */
const crossingWait=new WeakMap<VehicleState,number>();
function crossingCreep(state:VehicleState,dt:number,others:readonly VehicleState[],pedestrian:V3|undefined,gap:number):boolean{
  if(pedestrian||gap>.6||Math.abs(state.speed)>1.05){crossingWait.delete(state);return false;}
  const own=vehicleDimensions(state.kind),rx=Math.cos(state.yaw),rz=-Math.sin(state.yaw);
  const conservative=others.filter(other=>{
    if(other===state||other.id===state.id)return true;
    const lateral=Math.abs((other.position[0]-state.position[0])*rx+(other.position[2]-state.position[2])*rz);
    return Math.abs(other.speed)>.05||Math.abs(Math.sin(other.yaw-state.yaw))<.35||lateral<=own.width/2+.5||(!other.driver&&other.occupied&&queueCentre(lateral,own.width));
  });
  if(conservative.length===others.length||freeAhead(state,conservative,pedestrian)<1.2){crossingWait.delete(state);return false;}
  const waited=(crossingWait.get(state)??0)+Math.min(dt,.25);
  crossingWait.set(state,waited);
  return waited>=.8&&waited<=4.8;
}
// A stopped, angled occupied player may need to reverse from a tight bend.
// Reserve a short rear corridor, including queued vehicles behind each other.
// Reverse only at walking speed with an existing swept vehicle collision check,
// and only when the driver is already stopped and no pedestrian is present.
const courtesyWait=new WeakMap<VehicleState,{elapsed:number;travel:number}>();
const COURTESY_CLEARANCE=2.8,COURTESY_QUEUE_GAP=.9;
function courtesyBackoff(state:VehicleState,dt:number,scene:SceneIndex,others:readonly VehicleState[],pedestrian:V3|undefined):boolean{
  const own=vehicleDimensions(state.kind),x=state.position[0],z=state.position[2];
  const fx=-Math.sin(state.yaw),fz=-Math.cos(state.yaw),rx=Math.cos(state.yaw),rz=-Math.sin(state.yaw);
  const projection=(other:VehicleState)=>{
    const d=vehicleDimensions(other.kind),angle=other.yaw-state.yaw;
    const c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
    return {along:(other.position[0]-x)*fx+(other.position[2]-z)*fz,lateral:Math.abs((other.position[0]-x)*rx+(other.position[2]-z)*rz),
      width:(d.width*c+d.length*s)/2,length:(d.length*c+d.width*s)/2};
  };
  if(pedestrian){courtesyWait.delete(state);return false;}
  let player:VehicleState|undefined,nearest=Infinity;
  for(const other of others){
    if(other.driver||!other.occupied||Math.abs(other.speed)>.35||Math.abs(other.position[1]-state.position[1])>1.5||
      Math.abs(Math.sin(other.yaw-state.yaw))<.25)continue;
    const p=projection(other);
    if(p.along>0&&p.along<14&&queueCentre(p.lateral,own.width)&&p.lateral<=own.width/2+p.width+.35&&p.along<nearest){player=other;nearest=p.along;}
  }
  if(!player){courtesyWait.delete(state);return false;}
  const p=projection(player);
  let wanted=p.length+COURTESY_CLEARANCE+own.length/2;
  // Account for the future retreat of vehicles between this driver and the
  // angled player, not just their current position. This releases the tail of
  // the queue first while the rear collision/corridor still protects everyone.
  for(const other of others){
    if(other.id===state.id||other.driver!=='ai'||Math.abs(other.position[1]-state.position[1])>1.5||
      Math.cos(other.yaw-state.yaw)<.9)continue;
    const q=projection(other);
    if(q.along>0&&q.along<p.along&&q.lateral<=own.width/2+q.width+.35)wanted+=2*q.length+COURTESY_QUEUE_GAP;
  }
  const deficit=wanted-p.along;
  let wait=courtesyWait.get(state);
  if(!wait&&deficit<=.08)return false;
  if(!wait&&state.speed>.15)return false; // regular braking first
  if(!wait){wait={elapsed:0,travel:0};courtesyWait.set(state,wait);}
  wait.elapsed+=Math.min(dt,.25);
  // Stop waiting/retreating reactively, never steer around/through another actor.
  // Once a reserve has been created, hold it until the player completes the
  // manoeuvre; no continuous reverse/retry cycle if the rear stays blocked.
  const remaining=Math.min(deficit,4.2-wait.travel);
  const rear=freeAhead(state,others,undefined,true);
  const target=wait.elapsed>=.65&&wait.elapsed<=9&&remaining>.07&&rear>.45
    ?Math.min(.7,Math.sqrt(Math.max(0,2*1.3*(rear-.45))),Math.sqrt(Math.max(0,2*1.3*(remaining-.07)))):0;
  const brake=target===0||state.speed>0||-state.speed>target+.08;
  const before=state.position;
  stepVehicle(state,{forward:-target/own.reverseSpeed,right:0,jump:brake},dt,scene,others);
  wait.travel+=Math.hypot(state.position[0]-before[0],state.position[2]-before[2]);
  crossingWait.delete(state);
  return true;
}
/** Deterministic native traffic driver. Never sets position directly; the same
 * swept collision, support and steering physics as player-driven vehicles is
 * used, with a short pursuit target and conservative yielding. */
export function stepTraffic(state:VehicleState,dt:number,scene:SceneIndex,others:readonly VehicleState[],pedestrian?:V3):void{
  if(state.driver!=='ai'||!state.traffic||!Number.isFinite(dt)||dt<=0)return;
  const path=trafficPaths[state.traffic.route];
  if(!path||path.length<3){stepVehicle(state,{jump:true},dt,scene,others);return;}
  state.occupied=true;
  if(courtesyBackoff(state,dt,scene,others,pedestrian))return;
  const d=vehicleDimensions(state.kind);
  const [tx,tz]=pursuit(state,path,2.05+Math.max(0,state.speed)*.34);
  const dx=tx-state.position[0],dz=tz-state.position[2],range=Math.max(.5,Math.hypot(dx,dz));
  const error=wrap(state.yaw-Math.atan2(-dx,-dz));
  const curvature=2*Math.sin(error)/range;
  const steering=Math.atan(d.wheelbase*curvature);
  const steerLimit=d.maxSteer/(1+Math.pow(Math.abs(state.speed)/7,2));
  const right=clamp(steering/steerLimit,-1,1);
  // Modest estate speeds and lower lateral acceleration around the bends.
  const cornerSpeed=Math.sqrt(2.8/Math.max(.001,Math.abs(curvature)));
  const desired=Math.min(state.kind==='motor'?4.6:4.2,cornerSpeed,Math.abs(error)>1.1?1.45:Infinity);
  const gap=freeAhead(state,others,pedestrian);
  // A low speed cap before an obstacle allows controlled stopping, and
  // releases immediately when the corridor clears. Ordinary pursuit stays forward-only.
  const creep=crossingCreep(state,dt,others,pedestrian,gap);
  const target=creep?Math.min(.9,desired):clamp(Math.sqrt(Math.max(0,2*2.5*(gap-.55))),0,desired);
  const brake=(!creep&&gap<=.6)||state.speed>target+.15;
  const input:InputFrame={forward:target/d.maxSpeed,right,jump:brake};
  stepVehicle(state,input,dt,scene,others);
}
