import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Residence} from '../src/game/index.ts';
import {buildWorld} from '../src/world/index.ts';
import {walkPilot,walkVehicleOverlap,walkVehicleSegment} from '../tools/qa/estate-walk-route.mjs';
const bounds={minX:-15.715,maxX:114.715,minZ:-41.715,maxZ:69.715};
const park=[
 {id:'estate.car',kind:'car',position:[58.35,0,19.775],yaw:Math.PI/2,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:false},
 {id:'estate.motor',kind:'motor',position:[59.35,0,23.075],yaw:Math.PI/2,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:false}
];
// exact A264 drive-report.last and initial actors; independent of raw evidence files.
const final={
 position:[45.04643105526683,0,20.82430032251124],yaw:-1.7241,pitch:-.4179,vehicles:[...park,
 {id:'traffic.car.01',kind:'car',position:[103.90000000025827,0,40.699840772190285],yaw:-3.141592652313942,speed:4.2,steering:1.8914835000379205e-9,wheelRotation:-1.5085683767734626,suspension:0,occupied:true,driver:'ai',traffic:{route:'loop-a',waypoint:145}},
 {id:'traffic.car.02',kind:'car',position:[44.09977007692842,0,23.185226400084385],yaw:-9.27702547920055e-5,speed:0,steering:4.82319202479272e-5,wheelRotation:2.340538521718321,suspension:0,occupied:true,driver:'ai',traffic:{route:'loop-b',waypoint:130}},
 {id:'traffic.motor.01',kind:'motor',position:[104.02707520896458,0,-18.599007779597713],yaw:3.0979879472345058,speed:4.6,steering:-.005566482538729489,wheelRotation:-1.4576942439551166,suspension:0,occupied:true,driver:'ai',traffic:{route:'loop-c',waypoint:165}}
 ]};
const initial={position:[0,.005999999999999998,19],yaw:0,pitch:0,vehicles:[...park,
 {id:'traffic.car.01',kind:'car',position:[44.1,0,14.839555555555556],yaw:0,speed:1.0133333333333334,steering:0,wheelRotation:.5013888888888889,suspension:-.0013333333333333337,occupied:true,driver:'ai',traffic:{route:'loop-a',waypoint:1}},
 {id:'traffic.car.02',kind:'car',position:[103.9,0,-5.839555555555556],yaw:Math.PI,speed:1.0133333333333334,steering:-5.245378916284337e-16,wheelRotation:.5013888888888889,suspension:-.0013333333333333337,occupied:true,driver:'ai',traffic:{route:'loop-b',waypoint:1}},
 {id:'traffic.motor.01',kind:'motor',position:[79.78941666666667,0,56],yaw:Math.PI/2,speed:1.33,steering:0,wheelRotation:.7261494252873565,suspension:-.0017500000000000016,occupied:true,driver:'ai',traffic:{route:'loop-c',waypoint:1}}
 ]};
const dt=1/60,dist=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
async function game(snapshot){
 const g=new Residence(buildWorld());await g.ready;g.vehicles=structuredClone(snapshot.vehicles);
 assert.ok(g.walker.warp(snapshot.position,snapshot.yaw,snapshot.pitch,0));
 return g;
}
function step(g,input){
 const before=[...g.player.position],actors=g.vehicles.map(v=>[...v.position]);
 g.step(dt,input);
 assert.ok(dist(before,g.player.position)<.05,'walker teleported');
 assert.ok(g.player.grounded,'walk left supported ground');
 assert.ok(g.vehicles.every(v=>!walkVehicleOverlap(g.player.position,v)),'pedestrian vehicle overlap');
 for(let i=0;i<actors.length;i++)assert.ok(dist(actors[i],g.vehicles[i].position)<.15,'vehicle teleported');
}
function follow(g,target,tolerance,idle=3){
 const seen=[];let noMotion=0,detours=0,waits=0;
 for(let n=0;n<400;n++){
  const s={position:[...g.player.position],yaw:g.player.yaw,vehicles:g.vehicles,bounds};
  const pilot=walkPilot(s,target,tolerance);
  if(pilot.done){assert.ok(dist(g.player.position,target)<tolerance);return seen;}
  assert.ok(pilot.visited===undefined||pilot.visited<=729,'unbounded search');
  const input={forward:pilot.key==='w'?1:pilot.key==='s'?-1:0,right:pilot.key==='d'?1:pilot.key==='a'?-1:0};
  for(let j=0;j<Math.ceil(pilot.ms*60/1000);j++)step(g,input);
  for(let j=0;j<idle;j++)step(g,{});
  noMotion=dist(s.position,g.player.position)<.015?noMotion+1:0;
  detours+=pilot.kind==='detour'?1:0;waits+=pilot.kind==='wait'?1:0;
  assert.ok(detours<=80&&waits<=15&&noMotion<=12,'pilot exceeded real harness bounds');
  seen.push({kind:pilot.kind,key:pilot.key,position:[...g.player.position]});
 }
 assert.fail('native pedestrian route not completed');
}
test('A264 exact live snapshot: direct approach stalls, pilot retreats then reaches original target with all actors',async()=>{
 const target=[45.5,0,22.4],blocker=final.vehicles.find(v=>v.id==='traffic.car.02');
 assert.equal(walkVehicleOverlap(final.position,blocker),false);
 assert.equal(walkVehicleOverlap(target,blocker),false);
 assert.equal(walkVehicleSegment(final.position,target,blocker),true);
 const old=await game(final);
 try{for(let i=0;i<60;i++)step(old,{right:1});assert.ok(dist(old.player.position,final.position)<1e-8);}
 finally{old.dispose();}
 const g=await game(final);
 try{
  const route=follow(g,target,.32);
  assert.equal(route[0].kind,'detour');assert.equal(route[0].key,'a');
  assert.ok(route[0].position[2]<final.position[2]-.2,'first movement must retreat');
  assert.ok(route.some(a=>a.key==='w'&&a.kind==='detour'),'sideways clearing motion absent');
  assert.equal(g.vehicles.length,5);assert.deepEqual(g.vehicles.slice(0,2),park);
  assert.ok(dist(g.player.position,target)<.32);
 }finally{g.dispose();}
});
test('A264 full initial spawn-to-car walking goals remain reachable with actual traffic and parked vehicles',async()=>{
 const g=await game(initial);
 try{
  for(const [x,z,tolerance] of [[45.5,19,.32],[45.5,22.4,.32],[52.5,22.4,.32],[55.55,19.775,.32],[55.86,19.775,.10]])follow(g,[x,0,z],tolerance);
  assert.equal(g.nearVehicle?.id,'estate.car');
  assert.equal(g.vehicles.length,5);assert.deepEqual(g.vehicles.slice(0,2),park);
 }finally{g.dispose();}
});
test('Pilot recomputes from actual vehicle positions and bounds failure explicitly without inventing movement',()=>{
 const target=[45.5,0,22.4],s={...structuredClone(final),bounds};
 assert.equal(walkPilot(s,target,.32).kind,'detour');
 s.vehicles.find(v=>v.id==='traffic.car.02').position=[44.1,0,40];
 assert.equal(walkPilot(s,target,.32).kind,'direct');
 const closed=[[-1.3,0],[1.3,0],[0,-2.5],[0,2.5]].map(([x,z],i)=>({id:'car'+i,kind:'car',position:[x,0,z],yaw:0}));
 const trapped={position:[0,0,0],yaw:0,vehicles:closed,bounds};
 assert.ok(closed.every(v=>!walkVehicleOverlap(trapped.position,v)));
 const pilot=walkPilot(trapped,[0,0,6],.32);
 assert.equal(pilot.kind,'wait');assert.equal(pilot.key,undefined);assert.ok(pilot.visited<=729);
 assert.equal(pilot.reason,'No bounded dynamic vehicle detour');
});
