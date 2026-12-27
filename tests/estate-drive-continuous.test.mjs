import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {SceneIndex} from '../src/game/scene.ts';
import {stepVehicle,vehicleDimensions} from '../src/game/vehicles.ts';
import {stepTraffic} from '../src/game/traffic.ts';
import {Box} from '../src/game/geometry.ts';
import {driveRoute,linePath,continuousRoutePilot,driveKeyPlan,rearCorridor} from '../tools/qa/estate-drive-route.mjs';

// Exact A266 initial and final physical vehicle snapshots embedded to keep
// the test independent of private raw reports.
const initial=[
 {
  "id": "estate.car",
  "kind": "car",
  "position": [
   57.50349999999998,
   0,
   19.775
  ],
  "yaw": 1.5707963267948966,
  "speed": 0,
  "steering": 0,
  "wheelRotation": 2.6453124999999957,
  "suspension": 0,
  "occupied": true
 },
 {
  "id": "estate.motor",
  "kind": "motor",
  "position": [
   59.35,
   0,
   23.075
  ],
  "yaw": 1.5707963267948966,
  "speed": 0,
  "steering": 0,
  "wheelRotation": 0,
  "suspension": 0,
  "occupied": false
 },
 {
  "id": "traffic.car.01",
  "kind": "car",
  "position": [
   60.34848510984661,
   0,
   55.99998869019697
  ],
  "yaw": 1.5707999223962352,
  "speed": 4.2,
  "steering": 4.1452040306827765e-7,
  "wheelRotation": -1.4617596901201493,
  "suspension": 0,
  "occupied": true,
  "driver": "ai",
  "traffic": {
   "route": "loop-a",
   "waypoint": 196
  }
 },
 {
  "id": "traffic.car.02",
  "kind": "car",
  "position": [
   58.068617570512934,
   0,
   -30.0277389697505
  ],
  "yaw": -1.592561759294204,
  "speed": 4.2,
  "steering": -0.020387212581502,
  "wheelRotation": -3.0880408459292563,
  "suspension": 0,
  "occupied": true,
  "driver": "ai",
  "traffic": {
   "route": "loop-b",
   "waypoint": 187
  }
 },
 {
  "id": "traffic.motor.01",
  "kind": "motor",
  "position": [
   103.90000000045517,
   0,
   43.345683942051515
  ],
  "yaw": -3.14159265240633,
  "speed": 4.6,
  "steering": 8.587078238044545e-10,
  "wheelRotation": -1.4767992857622048,
  "suspension": 0,
  "occupied": true,
  "driver": "ai",
  "traffic": {
   "route": "loop-c",
   "waypoint": 211
  }
 }
];
const recorded=[
 {
  "id": "estate.car",
  "kind": "car",
  "position": [
   43.303170950589895,
   0,
   16.697599186494323
  ],
  "yaw": 0.7244958718092308,
  "speed": 0,
  "steering": 0,
  "wheelRotation": -0.5487723879924683,
  "suspension": 0,
  "occupied": true
 },
 {
  "id": "estate.motor",
  "kind": "motor",
  "position": [
   59.35,
   0,
   23.075
  ],
  "yaw": 1.5707963267948966,
  "speed": 0,
  "steering": 0,
  "wheelRotation": 0,
  "suspension": 0,
  "occupied": false
 },
 {
  "id": "traffic.car.01",
  "kind": "car",
  "position": [
   44.09974341606104,
   0,
   24.26002214250795
  ],
  "yaw": -0.00010693893634988978,
  "speed": 0,
  "steering": 0.00004533765632540695,
  "wheelRotation": 2.333503754673694,
  "suspension": 0,
  "occupied": true,
  "driver": "ai",
  "traffic": {
   "route": "loop-a",
   "waypoint": 239
  }
 },
 {
  "id": "traffic.car.02",
  "kind": "car",
  "position": [
   103.8999999972444,
   0,
   39.16036185695871
  ],
  "yaw": -3.1415926508583483,
  "speed": 4.2,
  "steering": 2.8775399161411582e-9,
  "wheelRotation": 2.750603662411702,
  "suspension": 0,
  "occupied": true,
  "driver": "ai",
  "traffic": {
   "route": "loop-b",
   "waypoint": 33
  }
 },
 {
  "id": "traffic.motor.01",
  "kind": "motor",
  "position": [
   44.09998387963564,
   0,
   28.212792650079166
  ],
  "yaw": 0.00030018212422761525,
  "speed": 0,
  "steering": 0.00038468145517148297,
  "wheelRotation": -0.1668582097654649,
  "suspension": 0,
  "occupied": true,
  "driver": "ai",
  "traffic": {
   "route": "loop-c",
   "waypoint": 55
  }
 }
];

const dist=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const dt=1/60;
const scene=new SceneIndex(buildWorld(),{});
const path=linePath(driveRoute(initial[0].position)),total=path.lengths.at(-1);
function body(v){const d=vehicleDimensions(v.kind),c=.096;return new Box({id:v.id,zone:'',size:[d.width,d.height-c,d.length],position:[v.position[0],v.position[1]+(d.height+c)/2,v.position[2]],rotation:[0,v.yaw,0],collider:true,material:''});}
function safe(v,actors){
 const b=body(v),d=vehicleDimensions(v.kind);
 for(const o of scene.around(v.position[0],v.position[2],Math.hypot(d.width/2,d.length/2)+.25))if(o.piece.collider)assert.ok(!b.overlaps(o,.001),'penetrated '+o.piece.id);
 for(const o of actors)if(o.id!==v.id)assert.ok(!b.overlaps(body(o),.001),'overlap '+o.id);
 assert.ok(v.position.every(Number.isFinite)&&Number.isFinite(v.speed));
}
function run(actors,hold,gap,progress=0,maxSteps=18000){
 let steps=0,maxCT=0,done=false;
 const p=actors[0];
 function tick(input){
  const prev=actors.map(a=>[...a.position]);
  stepVehicle(p,input,dt,scene,actors);
  for(const a of actors)if(a.driver==='ai')stepTraffic(a,dt,scene,actors);
  for(let i=0;i<actors.length;i++)assert.ok(dist(prev[i],actors[i].position)<.23,'vehicle jumped');
  if(++steps%30===0)for(const a of actors)safe(a,actors);
 }
 while(steps<maxSteps){
   const q=continuousRoutePilot(path,p,progress),plan=driveKeyPlan(q);
   assert.ok(q.progress>=progress&&q.progress-progress<=4.0001);
   progress=q.progress;maxCT=Math.max(maxCT,q.crossTrack);
   if(progress>=total-.8&&dist(p.position,path.route.at(-1))<1.1){done=true;break;}
   const right=plan.steer==='d'?1:plan.steer==='a'?-1:0;
   for(let i=0;i<hold;i++)tick({forward:plan.propulsion==='w'?1:0,jump:plan.propulsion==='space',right});
   // Actual CDP gap: propulsion independent, same steering held.
   for(let i=0;i<gap;i++)tick({right});
 }
 return {done,steps,maxCT,progress};
}
test('A266 full route with sparse propulsion and continuous steering, all exact actual actors',()=>{
 assert.ok(Math.abs(total-297.3885688432599)<.001);
 for(const [hold,gap] of [[7,12],[9,10],[7,6]]){
   const actors=structuredClone(initial),parked=structuredClone(actors[1]);
   const result=run(actors,hold,gap);
   assert.ok(result.done,JSON.stringify({hold,gap,...result}));
   assert.ok(result.maxCT<.55,JSON.stringify(result));
   assert.deepEqual(actors[1],parked);
   for(const a of actors)safe(a,actors);
 }
});
test('A266 exact supported-edge refusal and bounded reverse, no nearby-traffic requirement',()=>{
 const actors=structuredClone(recorded),p=actors[0],start=[...p.position];
 assert.ok(actors.slice(2).every(a=>dist(a.position,p.position)>7));
 assert.equal(rearCorridor(p,actors).clear,true);
 const hazard={...actors[2],id:'hazard',position:[p.position[0]+Math.sin(p.yaw)*3,0,p.position[2]+Math.cos(p.yaw)*3]};
 assert.equal(rearCorridor(p,[...actors,hazard]).clear,false);
 for(let i=0;i<60;i++){stepVehicle(p,{forward:1,right:1},dt,scene,actors);safe(p,actors);}
 assert.ok(dist(start,p.position)<1e-8);assert.equal(p.speed,0);
 // Exact safe reverse from stopped and steering released as harness does.
 p.steering=recorded[0].steering;
 for(let i=0;i<60;i++){stepVehicle(p,{forward:-1},dt,scene,actors);for(const a of actors)if(a.driver==='ai')stepTraffic(a,dt,scene,actors);safe(p,actors);}
 assert.ok(dist(start,p.position)>1.5&&dist(start,p.position)<2.2);
 for(let i=0;i<30;i++){stepVehicle(p,{jump:true},dt,scene,actors);for(const a of actors)if(a.driver==='ai')stepTraffic(a,dt,scene,actors);safe(p,actors);}
 assert.equal(p.speed,0);
 // The path resumes within its bounded backward interval, without teleport.
 const progress=14.468144205915925-Math.min(4,dist(start,p.position)+.65);
 const result=run(actors,7,12,progress,3500);
 assert.ok(result.progress>24,JSON.stringify(result));assert.ok(p.position[2]<13);
});
