import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {SceneIndex} from '../src/game/scene.ts';
import {Box} from '../src/game/geometry.ts';
import {stepTraffic} from '../src/game/traffic.ts';
import {stepVehicle,vehicleDimensions,vehicleContains} from '../src/game/vehicles.ts';

const dt=1/60;
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
// Exact recorded A135 final DEV state. No actors removed, moved, or ghosted
// during the junction recovery tests; controlled hazard variants are separate.
const recorded=[
 {id:'estate.car',kind:'car',position:[47.252051341474036,0,20.279336465681745],yaw:1.015061020722897,speed:0,steering:0,wheelRotation:2.205471033546526,suspension:0,occupied:true},
 {id:'estate.motor',kind:'motor',position:[59.35,0,23.075],yaw:1.5707963267948966,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:false},
 {id:'traffic.car.01',kind:'car',position:[44.099909124451514,0,21.453540369487783],yaw:-6.618202992127719e-5,speed:0,steering:-5.436474131543664e-5,wheelRotation:-1.4626112938111886,suspension:0,occupied:true,driver:'ai',traffic:{route:'loop-a',waypoint:241}},
 {id:'traffic.car.02',kind:'car',position:[103.89999996880128,0,33.96410987911357],yaw:-3.1415926475462737,speed:4.2,steering:-4.29521159704178e-9,wheelRotation:-.921083896388724,suspension:0,occupied:true,driver:'ai',traffic:{route:'loop-b',waypoint:30}},
 {id:'traffic.motor.01',kind:'motor',position:[44.0996097943522,0,25.40379972126431],yaw:-6.742357031551058e-5,speed:0,steering:.0001535008996838256,wheelRotation:-3.047046066865926,suspension:0,occupied:true,driver:'ai',traffic:{route:'loop-c',waypoint:57}}
];
const setup=()=>({scene:new SceneIndex(buildWorld(),{}),actors:structuredClone(recorded)});
function body(v){
 const d=vehicleDimensions(v.kind),clearance=.096;
 return new Box({id:v.id,zone:'',size:[d.width,d.height-clearance,d.length],
  position:[v.position[0],v.position[1]+(d.height+clearance)/2,v.position[2]],rotation:[0,v.yaw,0],collider:true,material:''});
}
function safe(v,scene,others){
 const d=vehicleDimensions(v.kind),c=Math.cos(v.yaw),s=Math.sin(v.yaw),b=body(v);
 assert.ok(v.position.every(Number.isFinite));
 for(const x of [-d.width/2,0,d.width/2])for(const z of [-d.length/2,0,d.length/2]){
  const p=[v.position[0]+x*c+z*s,v.position[1],v.position[2]-x*s+z*c];
  assert.ok(scene.portableSafe(p),'outside site');
  assert.ok(!scene.poolAt(p[0],p[2],-.10),'over water');
 }
 for(const o of scene.around(v.position[0],v.position[2],Math.hypot(d.width/2,d.length/2)+.25))
  if(o.piece.collider)assert.ok(!b.overlaps(o,.001),'penetrated '+o.piece.id);
 for(const o of others)if(o!==v)assert.ok(!b.overlaps(body(o),.001),'overlapping '+o.id);
}
test('Recorded junction preserves actual player blocking and permits safe reverse with every actor',()=>{
 const {scene,actors}=setup(),p=actors[0],start=[...p.position],others=actors.slice(1);
 for(let i=0;i<60;i++) {stepVehicle(p,{forward:1,right:1},dt,scene,others);safe(p,scene,others);}
 assert.ok(dist(start,p.position)<.001,'player clipped stopped AI');
 assert.equal(p.speed,0);
 assert.equal(p.occupied,true);
 for(let i=0;i<30;i++) {stepVehicle(p,{},dt,scene,others);safe(p,scene,others);}
 for(let i=0;i<60;i++) {stepVehicle(p,{forward:-1},dt,scene,others);safe(p,scene,others);}
 assert.ok(p.speed<-.1&&dist(start,p.position)>1,'reverse recovery failed');
 assert.equal(p.occupied,true);
});
test('Recorded stationary lateral crossing lets AI creep safely instead of permanent reciprocal wait',()=>{
 function run(){
  const {scene,actors}=setup(),a=actors[2],start=[...a.position],others=actors.filter(o=>o!==a);
  for(let i=0;i<180;i++){
   const prev=[...a.position];stepTraffic(a,dt,scene,others);
   assert.ok(dist(prev,a.position)<.08,'AI teleported');
   assert.ok(a.speed>=0&&a.speed<=.901,'creep exceeded safe speed');
   assert.ok(a.occupied&&a.driver==='ai');
   safe(a,scene,others);
  }
  assert.ok(dist(start,a.position)>1,'AI did not clear stationary crossing');
  assert.ok(a.position[2]<start[2]-1,'AI did not move forward on lane');
  return a;
 }
 assert.deepEqual(run(),run(),'junction recovery nondeterministic');
});
test('Junction creep never bypasses inline, moving lateral, or pedestrian hazards',()=>{
 for(const kind of ['inline','moving','pedestrian']){
  const {scene,actors}=setup(),a=actors[2],p=actors[0],start=[...a.position],others=actors.filter(o=>o!==a);
  let pedestrian;
  if(kind==='inline'){p.position=[a.position[0],0,16.45354];p.yaw=0;}
  if(kind==='moving')p.speed=.3;
  if(kind==='pedestrian')pedestrian=[44.1,0,19];
  for(let i=0;i<180;i++){
   stepTraffic(a,dt,scene,others,pedestrian);
   safe(a,scene,others);
   if(pedestrian)assert.ok(!vehicleContains(pedestrian,a,.285),'pedestrian contact');
  }
  assert.ok(dist(start,a.position)<.01,kind+' hazard bypassed');
  assert.ok(Math.abs(a.speed)<.01);
 }
});
