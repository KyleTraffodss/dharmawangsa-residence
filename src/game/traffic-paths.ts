import type { V3 } from '../contract.ts';
import type { VehicleKind, VehicleState } from './types.ts';

// The clockwise perimeter uses the left lane in Indonesian traffic.
// Corners remain entirely within the joined 7m road slabs: WEST [42,49],
// EAST [99,106], NORTH [-32,-25], SOUTH [51,58]. No gate detour.
const west=44.1,east=103.9,north=-30,south=56,r=5.5;
const points:V3[]=[];
const point=(x:number,z:number):V3=>[x,0,z];
function line(x:number,z:number):void {
  const prev=points.at(-1);
  if(!prev){points.push(point(x,z));return;}
  const n=Math.max(1,Math.ceil(Math.hypot(x-prev[0],z-prev[2])/1.4));
  for(let i=1;i<=n;i++)points.push(point(prev[0]+(x-prev[0])*i/n,prev[2]+(z-prev[2])*i/n));
}
function corner(cx:number,cz:number,start:number):void {
  const n=16;
  for(let i=1;i<=n;i++){
    const a=start+i*Math.PI/(2*n);
    points.push(point(cx+r*Math.cos(a),cz+r*Math.sin(a)));
  }
}
line(west,15);
line(west,north+r);
corner(west+r,north+r,Math.PI);
line(east-r,north);
corner(east-r,north+r,Math.PI*1.5);
line(east,-6);
const second=points.length-1;
line(east,south-r);
corner(east-r,south-r,0);
line(80,south);
const third=points.length-1;
line(west+r,south);
corner(west+r,south-r,Math.PI/2);
// Close without duplicating waypoint zero to preserve cyclic advancement.
const end=points.at(-1)!;
const count=Math.ceil((end[2]-15)/1.4);
for(let i=1;i<count;i++)points.push(point(west,end[2]+(15-end[2])*i/count));
function rotate(start:number):readonly V3[]{return [...points.slice(start),...points.slice(0,start)];}
export const trafficPaths:Readonly<Record<string,readonly V3[]>>={
  'loop-a':rotate(0),'loop-b':rotate(second),'loop-c':rotate(third),
};
function actor(id:string,kind:VehicleKind,route:string):VehicleState {
  const [a,b]=trafficPaths[route];
  return {id,kind,position:[...a],yaw:Math.atan2(a[0]-b[0],a[2]-b[2]),
    speed:0,steering:0,wheelRotation:0,suspension:0,occupied:true,driver:'ai',traffic:{route,waypoint:1}};
}
/** Fixed, spaced three-actor pool; no random spawn into a building or player bay. */
export function createTraffic():VehicleState[]{
  return [actor('traffic.car.01','car','loop-a'),actor('traffic.car.02','car','loop-b'),actor('traffic.motor.01','motor','loop-c')];
}
