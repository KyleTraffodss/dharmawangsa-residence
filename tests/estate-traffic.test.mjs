import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {makeGame} from '../src/game/index.ts';
import {SceneIndex} from '../src/game/scene.ts';
import {Box} from '../src/game/geometry.ts';
import {vehicleDimensions,vehicleContains} from '../src/game/vehicles.ts';
import {createTraffic,trafficPaths} from '../src/game/traffic-paths.ts';
import {stepTraffic} from '../src/game/traffic.ts';
const dt=1/60;
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
function box(v){
 const d=vehicleDimensions(v.kind);
 return new Box({id:v.id,zone:'',size:[d.width,d.height-.096,d.length],position:[v.position[0],v.position[1]+(d.height+.096)/2,v.position[2]],rotation:[0,v.yaw,0],collider:true,material:''});
}
function safe(v,scene,others){
 const d=vehicleDimensions(v.kind),c=Math.cos(v.yaw),s=Math.sin(v.yaw);
 assert.ok(v.position.every(Number.isFinite)&&Number.isFinite(v.speed));
 assert.equal(v.occupied,true);assert.equal(v.driver,'ai');
 assert.ok(v.speed>=-.001&&v.speed<=d.maxSpeed+.001);
 for(const x of [-d.width/2,0,d.width/2])for(const z of [-d.length/2,0,d.length/2]){
  const p=[v.position[0]+x*c+z*s,v.position[1],v.position[2]-x*s+z*c];
  assert.ok(scene.portableSafe(p));assert.ok(!scene.poolAt(p[0],p[2],-.10));
 }
 const b=box(v);
 for(const obstacle of scene.around(v.position[0],v.position[2],Math.hypot(d.width/2,d.length/2)+.25))if(obstacle.piece.collider)assert.ok(!b.overlaps(obstacle,.001),'penetrated '+obstacle.piece.id);
 for(const other of others)assert.ok(!b.overlaps(box(other),.001),'overlapping '+other.id);
}
const move=(v,scene,others,n,pedestrian)=>{for(let i=0;i<n;i++){stepTraffic(v,dt,scene,others,pedestrian);if(i%10===0||i===n-1)safe(v,scene,others);}};
const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
test('Bounded AI registry is deterministic, occupied, and never available for player entry',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());
 const ai=g.vehicles.filter(v=>v.driver==='ai'),parked=g.vehicles.filter(v=>v.driver!=='ai');
 assert.equal(ai.length,3);assert.deepEqual(ai.map(v=>v.kind).sort(),['car','car','motor']);
 assert.equal(parked.length,2);assert.ok(parked.every(v=>!v.occupied));
 assert.equal(new Set(g.vehicles.map(v=>v.id)).size,g.vehicles.length);
 assert.deepEqual(ai,createTraffic());assert.deepEqual(createTraffic(),createTraffic());
 for(const v of ai){const route=trafficPaths[v.traffic.route];assert.ok(route.length>4);assert.deepEqual(v.position,route[0]);assert.equal(v.traffic.waypoint,1);safe(v,g.scene,g.vehicles.filter(o=>o!==v));}
 const v=ai[0];assert.ok(g.teleport([v.position[0]+1.6,0,v.position[2]],Math.PI/2));
 assert.equal(g.nearVehicle,undefined);assert.equal(g.vehicle,undefined);
 assert.equal(g.act('enter-vehicle').ok,false);
 assert.ok(!g.actions.some(a=>a.id==='enter-vehicle'));
 g.reset();assert.deepEqual(g.vehicles.filter(v=>v.driver==='ai'),createTraffic());
});
test('Native fixed-tick estate traffic advances each actor and steers around a road corner',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());
 const ai=g.vehicles.filter(v=>v.driver==='ai'),parked=g.vehicles.filter(v=>v.driver!=='ai');
 const initial=ai.map(v=>({position:[...v.position],yaw:v.yaw,wheel:v.wheelRotation,waypoint:v.traffic.waypoint}));
 const parkedInitial=parked.map(v=>structuredClone(v));const turned=new Set(),advanced=new Set();
 // 45 simulated seconds, not a wall-clock wait; sufficient for the next perimeter bends.
 for(let i=0;i<2700;i++){
  const previous=ai.map(v=>[...v.position]);g.step(dt,{});
  for(let k=0;k<ai.length;k++){
   const v=ai[k];assert.ok(dist(previous[k],v.position)<.3,'teleported AI');
   if(angle(v.yaw,initial[k].yaw)>.45)turned.add(v.id);
   if(v.traffic.waypoint!==initial[k].waypoint&&dist(initial[k].position,v.position)>10)advanced.add(v.id);
   if(i%20===0||i===2699)safe(v,g.scene,g.vehicles.filter(o=>o!==v));
  }
 }
 assert.equal(advanced.size,ai.length,'traffic failed to advance on perimeter');
 assert.equal(turned.size,ai.length,'traffic failed to steer through a perimeter corner');
 assert.ok(ai.every((v,k)=>v.wheelRotation!==initial[k].wheel));
 assert.deepEqual(parked,parkedInitial,'AI altered parked player vehicles');
 assert.equal(g.vehicle,undefined);
});
test('AI yields to a pedestrian and resumes when the lane clears',()=>{
 const scene=new SceneIndex(buildWorld(),{}),v=createTraffic()[0],start=[...v.position],ped=[start[0],0,start[2]-9];
 for(let i=0;i<960;i++){
  stepTraffic(v,dt,scene,[],ped);
  assert.ok(!vehicleContains(ped,v,.285),'traffic contacted pedestrian');
  if(i%20===0)safe(v,scene,[]);
 }
 assert.ok(dist(v.position,start)>1,'AI never drove toward pedestrian');
 assert.ok(v.position[2]>ped[2]&&Math.abs(v.speed)<.1,'did not yield before passing pedestrian');
 const stopped=[...v.position];move(v,scene,[],360);
 assert.ok(v.position[2]<stopped[2]-2&&dist(v.position,stopped)>2,'failed to resume after pedestrian cleared');
});
test('AI yields to a stationary player vehicle and resumes without overlap',()=>{
 const scene=new SceneIndex(buildWorld(),{}),v=createTraffic()[0],start=[...v.position];
 const obstacle={id:'test.player',kind:'car',position:[start[0],0,start[2]-13],yaw:0,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:true};
 move(v,scene,[obstacle],960);
 assert.ok(dist(v.position,start)>1,'AI never approached vehicle');
 assert.ok(v.position[2]>obstacle.position[2]&&Math.abs(v.speed)<.1,'did not yield before passing stationary vehicle');
 assert.ok(!box(v).overlaps(box(obstacle),.001));
 const stopped=[...v.position];move(v,scene,[],360);
 assert.ok(v.position[2]<stopped[2]-2&&dist(v.position,stopped)>2,'failed to resume after vehicle cleared');
});