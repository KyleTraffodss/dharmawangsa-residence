import type { V3 } from '../contract.ts';
import { Box, clamp } from './geometry.ts';
import type { SceneIndex } from './scene.ts';
import type { InputFrame, VehicleKind, VehicleState } from './types.ts';

type Dimensions={ width:number; length:number; height:number; wheelbase:number; wheelRadius:number; maxSpeed:number; reverseSpeed:number; acceleration:number; brake:number; maxSteer:number };
const dimensions:Record<VehicleKind,Dimensions>={
  car:{width:1.82,length:4.15,height:1.56,wheelbase:2.55,wheelRadius:.32,maxSpeed:12,reverseSpeed:4.2,acceleration:3.2,brake:8,maxSteer:.66},
  motor:{width:.68,length:1.9,height:1.45,wheelbase:1.28,wheelRadius:.29,maxSpeed:13.5,reverseSpeed:2,acceleration:4.2,brake:7,maxSteer:.78},
};
export function vehicleDimensions(kind:VehicleKind):Readonly<Dimensions>{return dimensions[kind];}
const axis=(n:number|undefined)=>Number.isFinite(n)?clamp(n!,-1,1):0;
const toward=(v:number,target:number,delta:number)=>v<target?Math.min(v+delta,target):Math.max(v-delta,target);
const wrap=(n:number)=>Math.atan2(Math.sin(n),Math.cos(n));
function local(position:V3,yaw:number,x:number,z:number):V3{
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return [position[0]+x*c+z*s,position[1],position[2]-x*s+z*c];
}
export function vehicleContains(pos:V3,vehicle:VehicleState,pad=0):boolean{
  const d=dimensions[vehicle.kind],dx=pos[0]-vehicle.position[0],dz=pos[2]-vehicle.position[2];
  const c=Math.cos(vehicle.yaw),s=Math.sin(vehicle.yaw);
  return Math.abs(dx*c-dz*s)<=d.width/2+pad&&Math.abs(dx*s+dz*c)<=d.length/2+pad
    &&pos[1]>=vehicle.position[1]-pad&&pos[1]<=vehicle.position[1]+d.height+pad;
}
function footprintBox(state:VehicleState,position:V3,yaw:number){
  const d=dimensions[state.kind],clearance=.096;
  return new Box({id:state.id,zone:'',size:[d.width,d.height-clearance,d.length],
    position:[position[0],position[1]+(d.height+clearance)/2,position[2]],rotation:[0,yaw,0],collider:true,material:''});
}
function poseGround(state:VehicleState,position:V3,yaw:number,scene:SceneIndex,others:readonly VehicleState[]):number|undefined{
  const d=dimensions[state.kind],halfW=d.width/2,halfL=d.length/2;
  const near=scene.around(position[0],position[2],Math.hypot(halfW,halfL)+.25);
  // A site edge or pool may undercut any side of the chassis, not just its centre.
  for(const x of [-halfW,0,halfW])for(const z of [-halfL,0,halfL]){
    const p=local(position,yaw,x,z);
    if(!scene.portableSafe(p)||scene.poolAt(p[0],p[2],-.10))return undefined;
  }
  // Height must come from actual solid support at each wheel. 7.5 cm estate
  // crossings are legal; the 11 cm protective curbs are not climbable.
  const wheelX=state.kind==='car'?halfW-.13:0;
  const supports:number[]=[];
  for(const x of state.kind==='car'?[-wheelX,wheelX]:[0])for(const z of [-d.wheelbase/2,d.wheelbase/2]){
    const p=local(position,yaw,x,z);
    const ground=scene.support(p,.13,near,.09);
    if(!ground.piece||ground.pool||ground.stair||Math.abs(ground.y-state.position[1])>.09)return undefined;
    const surface=ground.piece.surface??'';
    if(!/asphalt|stone|concrete|paving|batu/i.test(surface))return undefined;
    supports.push(ground.y);
  }
  const ground=Math.max(...supports);
  if(ground-Math.min(...supports)>.09)return undefined;
  const box=footprintBox(state,[position[0],ground,position[2]],yaw);
  for(const b of near)if(b.piece.collider&&box.overlaps(b,.001))return undefined;
  for(const other of others){
    if(other===state||other.id===state.id)continue;
    if(box.overlaps(footprintBox(other,other.position,other.yaw),.001))return undefined;
  }
  return ground;
}
/** Moving world fixtures must respect live vehicle hulls, not only the walker. */
export function vehicleObstructsBoxes(state:VehicleState,boxes:readonly Box[]):boolean{
  const hull=footprintBox(state,state.position,state.yaw);
  return boxes.some(b=>b.piece.collider&&hull.overlaps(b,.001));
}
/** Saved parking uses the same footprint, surface and collision constraints as driving. */
export function parkedPoseSafe(state:VehicleState,scene:SceneIndex,others:readonly VehicleState[]):boolean{
  const ground=poseGround(state,state.position,state.yaw,scene,others);
  return ground!==undefined&&Math.abs(ground-state.position[1])<.01;
}
/** Native fixed-step bicycle simulation, with conservative swept oriented box
 * contacts. Positive input.right turns toward the world-relative right axis.
 * All speed, suspension and wheel angles are SI metres/seconds/radians. */
export function stepVehicle(state:VehicleState,input:InputFrame,dt:number,scene:SceneIndex,others:readonly VehicleState[]):void{
  if(!Number.isFinite(dt)||dt<=0)return;
  const d=dimensions[state.kind];
  // Bound large frame gaps and internally subdivide for safe standalone calls;
  // the engine normally supplies its fixed 1/60 second interval.
  const duration=Math.min(dt,.25),count=Math.max(1,Math.ceil(duration/(1/60)),Math.ceil(Math.abs(state.speed)*duration/.095));
  const h=duration/count,throttle=axis(input.forward),right=axis(input.right);
  for(let i=0;i<count;i++){
    const oldSpeed=state.speed;
    const desired=throttle>=0?d.maxSpeed*throttle:d.reverseSpeed*throttle;
    const opposing=Math.abs(oldSpeed)>.04&&Math.sign(oldSpeed)!==Math.sign(throttle)&&throttle!==0;
    const rate=input.jump?d.brake:opposing?d.brake:throttle===0?1.7:d.acceleration;
    // A direction reversal must brake through zero before applying drive torque.
    state.speed=toward(oldSpeed,input.jump||opposing?0:desired,rate*h);
    const steerLimit=d.maxSteer/(1+Math.pow(Math.abs(state.speed)/7,2));
    state.steering=toward(state.steering,right*steerLimit,2.8*h);
    const travel=(oldSpeed+state.speed)*.5*h;
    if(Math.abs(travel)<1e-7){state.suspension=toward(state.suspension,0,h*.6);continue;}
    // Positive steering is a turn to local +X; native yaw decreases on right turns.
    const dyaw=-travel*Math.tan(state.steering)/d.wheelbase;
    const mid=state.yaw+dyaw*.5,yaw=wrap(state.yaw+dyaw);
    const p:V3=[state.position[0]-Math.sin(mid)*travel,state.position[1],state.position[2]-Math.cos(mid)*travel];
    const ground=poseGround(state,p,yaw,scene,others);
    if(ground===undefined){
      state.speed=0;state.suspension=toward(state.suspension,0,h*.6);
      continue;
    }
    const change=ground-state.position[1];
    p[1]=ground;
    state.position=p;state.yaw=yaw;
    state.wheelRotation=wrap(state.wheelRotation+travel/d.wheelRadius);
    const target=clamp(change*.65-(state.speed-oldSpeed)*.025,-.065,.065);
    state.suspension=toward(state.suspension,target,h*.35);
  }
}
