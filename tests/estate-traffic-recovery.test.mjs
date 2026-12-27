import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {SceneIndex} from '../src/game/scene.ts';
import {Box} from '../src/game/geometry.ts';
import {stepTraffic} from '../src/game/traffic.ts';
import {stepVehicle,vehicleDimensions,vehicleContains} from '../src/game/vehicles.ts';

const dt=1/60;
// Actual A241 drive-report stages[2].attempts.at(-1).before. Fixture is self-contained;
// no test relies on the intentionally untracked physical JSON, screenshots or browser.
const recorded=[
 {id:'estate.car',kind:'car',position:[43.17146944453701,0,17.38078839571789],yaw:.5022617764552954,speed:0,steering:.053295022632095373,wheelRotation:-.16743558243679083,suspension:0,occupied:true},
 {id:'estate.motor',kind:'motor',position:[59.35,0,23.075],yaw:Math.PI/2,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:false},
 {id:'traffic.car.01',kind:'car',position:[103.90000000051148,0,40.930481588553825],yaw:-3.1415926524767515,speed:4.2,steering:1.8902399820215696e-9,wheelRotation:-.9321620305692555,suspension:0,occupied:true,driver:'ai',traffic:{route:'loop-a',waypoint:145}},
 {id:'traffic.car.02',kind:'car',position:[44.09969952253481,0,24.328922130207424],yaw:-.00010826602282550534,speed:0,steering:.0000953036971405886,wheelRotation:-1.3809332183619154,suspension:0,occupied:true,driver:'ai',traffic:{route:'loop-b',waypoint:129}},
 {id:'traffic.motor.01',kind:'motor',position:[44.09992356056258,0,20.374348837280312],yaw:-.00006442715837908423,speed:0,steering:-.000033891437785600155,wheelRotation:1.7295174917716807,suspension:0,occupied:true,driver:'ai',traffic:{route:'loop-c',waypoint:61}}
];
const setup=()=>({scene:new SceneIndex(buildWorld(),{}),actors:structuredClone(recorded)});
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
function body(v){
 const d=vehicleDimensions(v.kind),clearance=.096;
 return new Box({id:v.id,zone:'',size:[d.width,d.height-clearance,d.length],
 position:[v.position[0],v.position[1]+(d.height+clearance)/2,v.position[2]],rotation:[0,v.yaw,0],collider:true,material:''});
}
function safe(v,scene,others){
 const d=vehicleDimensions(v.kind),c=Math.cos(v.yaw),s=Math.sin(v.yaw),b=body(v);
 assert.ok(v.position.every(Number.isFinite)&&Number.isFinite(v.speed));
 for(const x of [-d.width/2,0,d.width/2])for(const z of [-d.length/2,0,d.length/2]){
  const p=[v.position[0]+x*c+z*s,v.position[1],v.position[2]-x*s+z*c];
  assert.ok(scene.portableSafe(p),'outside playable bounds');
  assert.ok(!scene.poolAt(p[0],p[2],-.10),'over water');
 }
 for(const o of scene.around(v.position[0],v.position[2],Math.hypot(d.width/2,d.length/2)+.25))
  if(o.piece.collider)assert.ok(!b.overlaps(o,.001),'penetrated '+o.piece.id);
 for(const o of others)if(o.id!==v.id)assert.ok(!b.overlaps(body(o),.001),'overlapping '+o.id);
}
test('A241 exact snapshot preserves front wheel support rejection and actual rear traffic collision',()=>{
 for(const right of [-1,0,1]){
  for(const real of [false,true]){
   const {scene,actors}=setup(),p=actors[0],others=real?actors.slice(1):[],start=[...p.position];
   for(let i=0;i<120;i++){stepVehicle(p,{forward:1,right},dt,scene,others);safe(p,scene,others);}
   assert.ok(dist(start,p.position)<1e-8,'unsupported front motion');
   assert.equal(p.speed,0);
  }
  for(const real of [false,true]){
   const {scene,actors}=setup(),p=actors[0],others=real?actors.slice(1):[],start=[...p.position];
   for(let i=0;i<120;i++){
    const prev=[...p.position];stepVehicle(p,{forward:-1,right},dt,scene,others);
    assert.ok(dist(prev,p.position)<.1,'reverse teleported');
    safe(p,scene,others);
   }
   if(real){
    assert.ok(dist(start,p.position)<.001,'reverse penetrated actual rear traffic');
    assert.equal(p.speed,0);
   }else{
    assert.ok(dist(start,p.position)>5,'supported reverse unexpectedly blocked');
    assert.ok(p.speed<-.1);
   }
  }
 }
});

// Actual A241 stage2 initial snapshot (before perimeter). All three active AI
// and parked motor are preserved, not synthesized or removed to make the route pass.
const recordedInitial=[
 {id:'estate.car',kind:'car',position:[57.59230555555556,0,19.775],yaw:Math.PI/2,speed:0,steering:0,wheelRotation:2.367795138888884,suspension:0,occupied:true},
 {id:'estate.motor',kind:'motor',position:[59.35,0,23.075],yaw:Math.PI/2,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:false},
 {id:'traffic.car.01',kind:'car',position:[44.09956208756387,0,27.185045632249466],yaw:.00006130010386090383,speed:4.2,steering:.0002840249985870573,wheelRotation:-.5240093651695301,suspension:0,occupied:true,driver:'ai',traffic:{route:'loop-a',waypoint:237}},
 {id:'traffic.car.02',kind:'car',position:[103.9935756379937,0,-18.18459895661924],yaw:3.1025490663326893,speed:4.2,steering:-.017340159509026943,wheelRotation:-.5270159097194798,suspension:0,occupied:true,driver:'ai',traffic:{route:'loop-b',waypoint:236}},
 {id:'traffic.motor.01',kind:'motor',position:[67.90749639504062,0,56.000107752696096],yaw:1.5707388294180316,speed:4.6,steering:-.000019566063289206492,wheelRotation:.3773995334381648,suspension:0,occupied:true,driver:'ai',traffic:{route:'loop-c',waypoint:9}}
];
import {driveRoute,linePath,routePilot} from '../tools/qa/estate-drive-route.mjs';
test('Changed QA route completes the actual full perimeter through radius-safe bends with every A241 initial actor',()=>{
 const scene=new SceneIndex(buildWorld(),{});
 for(const [hold,idle] of [[9,2],[15,4],[18,5]]){
  const actors=structuredClone(recordedInitial),p=actors[0],parked=structuredClone(actors[1]),path=linePath(driveRoute(p.position));
  const target=path.route.at(-1),total=path.lengths.at(-1);
  assert.ok(Math.abs(total-297.477)<.001,'full perimeter length changed');
  let progress=0,maxCT=0,steps=0,done=false;
  const tick=(input)=>{
   const prev=actors.map(a=>[...a.position]);
   stepVehicle(p,input,dt,scene,actors);
   for(const a of actors)if(a.driver==='ai')stepTraffic(a,dt,scene,actors);
   for(let i=0;i<actors.length;i++)assert.ok(dist(prev[i],actors[i].position)<.23,'actor teleported');
   if(++steps%30===0)for(const a of actors)safe(a,scene,actors);
  };
  while(steps<18000){
   const pilot=routePilot(path,p,progress);
   assert.ok(pilot.progress>=progress,'route progress reversed');
   assert.ok(pilot.progress-progress<=4.0001,'route skipped segment');
   progress=pilot.progress;maxCT=Math.max(maxCT,pilot.crossTrack);
   if(progress>=total-.8&&dist(target,p.position)<1.1){done=true;break;}
   for(let i=0;i<hold;i++)tick({forward:pilot.forward,right:pilot.right,jump:pilot.jump});
   for(let i=0;i<idle;i++)tick({});
  }
  assert.ok(done,'perimeter not completed within keyboard budget, progress '+progress);
  assert.ok(maxCT<.55,'route cut unsafe cross-track boundary '+maxCT);
  assert.deepEqual(actors[1],parked,'parked motor mutated');
  for(const a of actors)safe(a,scene,actors);
 }
});

// Courtesy reverses a stopped queue only after a player angled across the lane,
// with the same swept collision/support. It must not ghost actors or reverse
// toward a pedestrian. Test all actual actors together in their existing order.
test('A241 rear traffic yields enough for safe player recovery without relocating actors',()=>{
 const {scene,actors}=setup(),p=actors[0],queued=actors.filter(v=>v.id==='traffic.car.02'||v.id==='traffic.motor.01');
 const initial=queued.map(v=>structuredClone(v));
 const start=[...p.position];
 for(let i=0;i<600;i++){
  for(const v of actors)if(v.driver==='ai'){
   const before=[...v.position];stepTraffic(v,dt,scene,actors);
   assert.ok(dist(before,v.position)<.12,'AI teleported');
   assert.ok(v.speed>=-.70001,'courtesy exceeded reverse cap');
   safe(v,scene,actors);
  }
  assert.deepEqual(p.position,start,'AI moved stationary player');
 }
 queued.forEach((v,i)=>{
  const n=initial[i];
  assert.ok(v.position[2]-n.position[2]>=2.8,'queue failed to clear rear corridor');
  assert.ok(dist(v.position,n.position)<=4.2001,'courtesy exceeded travel bound');
  assert.ok(Math.abs(v.speed)<.01,'courtesy never settled');
 });
 for(let i=0;i<90;i++){
  const prev=actors.map(v=>[...v.position]);
  stepVehicle(p,i<60?{forward:-.35}:{jump:true},dt,scene,actors);
  for(const v of actors)if(v.driver==='ai')stepTraffic(v,dt,scene,actors);
  for(let k=0;k<actors.length;k++){assert.ok(dist(prev[k],actors[k].position)<.12);safe(actors[k],scene,actors);}
 }
 assert.ok(dist(start,p.position)>1.2,'real traffic corridor still prevented safe reverse');
 assert.equal(p.speed,0);
});
test('Courtesy recovery with a pedestrian present or occupied rear path never backs into hazards',()=>{
 for(const variant of ['pedestrian','rear']){
  const {scene,actors}=setup(),v=actors.find(a=>a.id==='traffic.car.02'),start=[...v.position];
  const pedestrian=variant==='pedestrian'?[44.1,0,27.7]:undefined;
  if(variant==='rear')actors.push({id:'fixture.rear',kind:'car',position:[44.1,0,29.128922130207424],yaw:0,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:false});
  for(let i=0;i<240;i++){
   stepTraffic(v,dt,scene,actors,pedestrian);
   assert.ok(v.speed>=-.00001,'backoff initiated into hazard');
   safe(v,scene,actors);
   if(pedestrian)assert.ok(!vehicleContains(pedestrian,v,.285));
  }
  assert.ok(dist(start,v.position)<.01,'hazard bypassed');
 }
});
