import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {makeGame} from '../src/game/index.ts';
import {SceneIndex,HEIGHT,RADIUS} from '../src/game/scene.ts';
import {vehicleDimensions,vehicleContains,stepVehicle} from '../src/game/vehicles.ts';
import {Box} from '../src/game/geometry.ts';

const dt=1/60;
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const advance=(g,n,input={})=>{for(let i=0;i<n;i++)g.step(dt,input);};
function fixture(kind,position,yaw=0,id='test.'+kind){
 return {id,kind,position:[...position],yaw,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:true};
}
function body(v){
 const d=vehicleDimensions(v.kind), clearance=.096;
 return new Box({id:v.id,zone:'',size:[d.width,d.height-clearance,d.length],
 position:[v.position[0],v.position[1]+(d.height+clearance)/2,v.position[2]],rotation:[0,v.yaw,0],collider:true,material:''});
}
function safe(v,scene,others=[]){
 const d=vehicleDimensions(v.kind),c=Math.cos(v.yaw),s=Math.sin(v.yaw);
 assert.ok(v.position.every(Number.isFinite)&&Number.isFinite(v.speed));
 assert.ok(Math.abs(v.suspension)<=.0650001,'suspension escaped bound');
 assert.ok(Math.abs(v.speed)<=Math.max(d.maxSpeed,d.reverseSpeed)+.0001);
 for(const x of [-d.width/2,0,d.width/2])for(const z of [-d.length/2,0,d.length/2]){
  const p=[v.position[0]+x*c+z*s,v.position[1],v.position[2]-x*s+z*c];
  assert.ok(scene.portableSafe(p),'vehicle footprint outside site '+p);
  assert.ok(!scene.poolAt(p[0],p[2],-.10),'vehicle footprint over water '+p);
 }
 for(const b of scene.around(v.position[0],v.position[2],Math.hypot(d.width/2,d.length/2)+.25))
  if(b.piece.collider)assert.ok(!body(v).overlaps(b,.001),'penetrated '+b.piece.id);
 for(const other of others)assert.ok(!body(v).overlaps(body(other),.001),'parked vehicle penetration');
}

test('Playable car and motor have real distinct parking registrations; original carport is retained',t=>{
 const w=buildWorld(),g=makeGame(w);t.after(()=>g.dispose());
 const parked=g.vehicles.filter(v=>v.driver!=='ai');
 assert.equal(parked.length,3);
 assert.ok(g.vehicles.filter(v=>v.driver==='ai').length<=3);
 assert.deepEqual(parked.map(v=>v.kind).sort(),['car','car','motor']);
 assert.equal(new Set(g.vehicles.map(v=>v.id)).size,g.vehicles.length);
 assert.ok(parked.some(v=>v.id==='estate.hero-car'),'drivable hero SUV missing');
 for(const v of parked){
  assert.equal(v.occupied,false);
  assert.ok(v.id==='estate.hero-car'?g.scene.zoneAt(v.position)?.id==='EXT_CARPORT':g.scene.zoneAt(v.position)?.id.startsWith('EXT_FACILITY_PARKING'));
  safe(v,g.scene,g.vehicles.filter(o=>o!==v));
 }
 assert.equal(g.vehicle,undefined);
 assert.equal(g.nearVehicle,undefined);
 assert.equal(g.act('enter-vehicle').ok,false,'remote entry must fail');
});

for(const kind of ['car','motor'])test('Actual Residence interaction, acceleration, brake and safe exit '+kind,t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());
 const v=g.vehicles.find(v=>v.kind===kind&&v.driver!=='ai'),d=vehicleDimensions(kind);
 // Explicit initial test fixture beside the actual parked vehicle, not a mid-drive warp.
 const p=[v.position[0]-d.length/2-.35,0,v.position[2]];
 assert.ok(g.teleport(p,-Math.PI/2),'unreachable entry fixture');
 assert.equal(g.nearVehicle?.id,v.id);
 assert.ok(g.actions.some(a=>a.id==='enter-vehicle'));
 assert.ok(g.act('use').ok);
 assert.equal(g.vehicle,v);assert.equal(v.occupied,true);
 assert.equal(g.player.mode,'seated');assert.equal(g.cameraYaw,v.yaw);
 assert.notDeepEqual(g.eye,g.player.position);
 const start=[...v.position],wheel=v.wheelRotation;
 advance(g,30,{forward:1});
 assert.ok(v.speed>.1&&dist(v.position,start)>.1,'throttle failed');
 assert.notEqual(v.wheelRotation,wheel);assert.deepEqual(g.player.position,v.position);
 assert.equal(g.act('exit-vehicle').ok,false,'moving exit must fail');
 advance(g,120,{jump:true});assert.ok(Math.abs(v.speed)<.01,'brake failed');
 const saved=g.snapshot();assert.ok(g.scene.portableSafe(saved.player.position));
 assert.ok(!vehicleContains(saved.player.position,v,RADIUS),'snapshot traps player in vehicle');
 assert.ok(g.actions.some(a=>a.id==='exit-vehicle'));
 assert.ok(g.act('use').ok);
 assert.equal(g.vehicle,undefined);assert.equal(v.occupied,false);
 assert.notEqual(g.player.mode,'seated');assert.ok(g.player.grounded);
 assert.ok(!g.scene.blocked(g.player.position,HEIGHT,RADIUS));
 assert.ok(!vehicleContains(g.player.position,v,RADIUS));
 const startWalk=[...g.player.position],x=startWalk[0]-v.position[0],z=startWalk[2]-v.position[2];
 const yaw=g.player.yaw,forward=-Math.sin(yaw)*x-Math.cos(yaw)*z,right=Math.cos(yaw)*x-Math.sin(yaw)*z;
 const scale=Math.max(Math.abs(forward),Math.abs(right));
 advance(g,12,{forward:forward/scale,right:right/scale});
 assert.ok(dist(startWalk,g.player.position)>.05,'WASD after exit did not move the walker');
});

for(const kind of ['car','motor'])test('Native swept bicycle controller accelerates, steers, brakes, reverses and stays grounded '+kind,()=>{
 const scene=new SceneIndex(buildWorld(),{}),v=fixture(kind,[45.5,0,28],0),origin=[...v.position];
 for(let i=0;i<45;i++){stepVehicle(v,{forward:1},dt,scene,[]);safe(v,scene);}
 assert.ok(v.speed>1&&v.position[2]<origin[2]-.25);
 const straightYaw=v.yaw,straightWheel=v.wheelRotation;
 for(let i=0;i<20;i++){stepVehicle(v,{forward:1,right:.5},dt,scene,[]);safe(v,scene);}
 assert.ok(v.steering>.05&&v.yaw<straightYaw-.01,'right steering wrong direction');
 assert.notEqual(v.wheelRotation,straightWheel);
 for(let i=0;i<120;i++){stepVehicle(v,{jump:true},dt,scene,[]);safe(v,scene);}
 assert.ok(Math.abs(v.speed)<.01);
 const stopped=[...v.position];
 for(let i=0;i<35;i++){stepVehicle(v,{forward:-1},dt,scene,[]);safe(v,scene);}
 assert.ok(v.speed<-.1&&dist(v.position,stopped)>.1,'reverse failed');
});

for(const kind of ['car','motor'])test('Native swept contacts reject parked vehicles, site boundary and open communal basin '+kind,()=>{
 const scene=new SceneIndex(buildWorld(),{});
 const moving=fixture(kind,[45.5,0,18],0),parked=fixture('car',[45.5,0,8],0,'parked');
 parked.occupied=false;
 for(let i=0;i<240;i++){stepVehicle(moving,{forward:1},dt,scene,[parked]);safe(moving,scene,[parked]);}
 assert.ok(moving.position[2]<15,'never approached obstacle');
 assert.ok(moving.position[2]>parked.position[2]&&Math.abs(moving.speed)<.1,'passed through parked vehicle');
 // The former x115 edge became a real supported road. Drive continuously
 // across it and stop against the visible eastern T-junction guard;
 // the configured hull must neither cross it nor stop short of contact.
 const edge=fixture(kind,[108,0,22.4],-Math.PI/2);
 const guard=[...scene.around(153.85,22.4,.5)].find(b=>b.piece.collider&&b.piece.id.startsWith('estate.exit-guard.')&&b.min[0]>153);
 assert.ok(guard,'missing solid east exit guard');
 for(let i=0;i<540;i++){stepVehicle(edge,{forward:1},dt,scene,[]);safe(edge,scene);}
 assert.ok(edge.position[0]>115,'old invisible site edge still blocks traffic');
 const nose=edge.position[0]+vehicleDimensions(kind).length/2;
 assert.ok(nose<=guard.min[0]+.001&&nose>guard.min[0]-.15,'vehicle did not reach or penetrated visible guard '+nose);
 assert.ok(Math.abs(edge.speed)<.1,'edge did not stop the vehicle');
 // Basin is an actual hole; deck is wood, deliberately not a driveable surface.
 const p=scene.world.pools.find(p=>p.id==='facility.pool');assert.ok(p);
 const d=vehicleDimensions(kind),near=fixture(kind,[p.min[0]-d.length/2-.15,.035,17.1],-Math.PI/2);
 assert.ok(scene.poolAt(p.min[0]+.1,17.1)===p);
 const initial=near.position[0];
 for(let i=0;i<120;i++){stepVehicle(near,{forward:1},dt,scene,[]);assert.ok(near.position[1]>=0);}
 assert.ok(near.position[0]+d.length/2<=p.min[0]+.001,'vehicle entered uncovered basin');
 assert.ok(near.position[0]>=initial-.01);
});