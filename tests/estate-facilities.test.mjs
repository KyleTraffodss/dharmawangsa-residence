import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {ESTATE_FACILITY_LAYOUT} from '../src/world/facilities/index.ts';
import {PARKING_LAYOUT} from '../src/world/facilities/parking.ts';
import {SceneIndex, RADIUS, STEP, HEIGHT} from '../src/game/scene.ts';
import {Walker} from '../src/game/player.ts';
import {defaults} from '../src/contract.ts';

const groups=['clubhouse','parking','park'];
const family=id=>groups.find(g=>id.startsWith('facility.'+g+'.'));
const extent=p=>[p.position[0]-p.size[0]/2,p.position[0]+p.size[0]/2,p.position[2]-p.size[2]/2,p.position[2]+p.size[2]/2];
const overlaps=(a,b)=>a[0]<b[1]-.001&&a[1]>b[0]+.001&&a[2]<b[3]-.001&&a[3]>b[2]+.001;
const enclosed=(a,b)=>a[0]>=b[0]-.001&&a[1]<=b[1]+.001&&a[2]>=b[2]-.001&&a[3]<=b[3]+.001;

test('Dry facilities are uniquely identified, grounded, and respect the established common-area boundaries',()=>{
 const w=buildWorld();
 for(const key of ['pieces','entities','zones'])assert.equal(new Set(w[key].map(p=>p.id)).size,w[key].length,'duplicate '+key);
 assert.deepEqual(w.spawn,[0,0,19]);
 assert.ok(w.pool,'original private pool missing');
 assert.ok(w.entities.some(e=>e.id==='EXT_STREET-01'),'original gate missing');
 for(let i=1;i<=6;i++)assert.ok(w.zones.some(z=>z.id.startsWith('VILLA_'+String(i).padStart(2,'0')+'_')),'villa missing '+i);
 for(const group of groups){
  const pieces=w.pieces.filter(p=>family(p.id)===group);
  assert.ok(pieces.length>=12,'incomplete facility '+group);
  const zonePrefix='EXT_FACILITY_'+group.toUpperCase();
  for(const p of pieces){
   assert.ok(w.palette[p.material],'unknown facility material '+p.id);
   assert.ok(w.zones.some(z=>z.id===p.zone)&&p.zone.startsWith(zonePrefix),'wrong facility zone '+p.id);
   assert.ok(p.size.every(n=>Number.isFinite(n)&&n>0)&&p.position.every(Number.isFinite),'bad dimensional values '+p.id);
   assert.ok(enclosed(extent(p),ESTATE_FACILITY_LAYOUT[group]),'piece outside facility envelope '+p.id);
   assert.ok(!overlaps(extent(p),ESTATE_FACILITY_LAYOUT.futurePool),'dry facility encroaches on future pool '+p.id);
  }
  for(const entity of w.entities.filter(e=>family(e.id)===group)){
   assert.ok(w.zones.some(z=>z.id===entity.zone),'missing entity zone '+entity.id);
   for(const p of entity.pieces??[])assert.ok(pieces.some(x=>x.id===p),'missing entity component '+p);
  }
 }
 const pool=w.pools?.find(p=>p.id==='facility.pool');
 assert.ok(pool,'reserved basin must be a registered communal pool');
 const poolPieces=w.pieces.filter(p=>p.id.startsWith('facility.pool.'));
 assert.ok(poolPieces.length>0,'communal pool has no native pieces');
 for(const p of poolPieces)assert.ok(enclosed(extent(p),ESTATE_FACILITY_LAYOUT.futurePool),'pool geometry outside reservation '+p.id);
 assert.equal(PARKING_LAYOUT.cars.length,3);
 assert.equal(PARKING_LAYOUT.motorcycles.length,3);
 assert.ok(PARKING_LAYOUT.accessible[1]-PARKING_LAYOUT.accessible[0]>=3.5);
});

function advance(walker,scene,x,z,zone){
 const p=walker.player.position,dt=1/60,start=Math.hypot(x-p[0],z-p[2]);
 walker.stop();
 for(let i=0;i<Math.ceil((start/1.78+3)*60);i++){
  const dx=x-p[0],dz=z-p[2],d=Math.hypot(dx,dz);
  if(d<.055)break;
  const scale=Math.min(1,d/.25)/d,before=p[1];
  walker.tick({right:dx*scale,forward:-dz*scale},dt,defaults,'clear');
  assert.ok(scene.portableSafe(p),'outside grounds '+p);
  assert.ok(walker.player.grounded,'lost support '+p);
  assert.ok(Math.abs(p[1]-before)<=STEP+.006,'step too high '+p);
  assert.ok(!scene.blocked(p,HEIGHT,RADIUS),'collision '+p);
 }
 assert.ok(Math.hypot(x-p[0],z-p[2])<.08,'unreachable '+[x,z]+' from '+p);
 if(zone){
  const actual=scene.zoneAt(p);
  assert.equal(actual?.id,zone,'wrong zone at '+p);
  assert.ok(p[0]>=actual.min[0]+.3&&p[0]<=actual.max[0]-.3&&p[2]>=actual.min[2]+.3&&p[2]<=actual.max[2]-.3,'arrival too close to zone boundary '+zone);
  assert.ok(scene.support(p).piece?.surface,'arrival lacks native supporting surface '+zone);
 }
}

test('Actual Walker reaches common parking, clubhouse rooms and park pavilion then returns home',()=>{
 const w=buildWorld(),doors=w.entities.filter(e=>e.id.startsWith('facility.clubhouse.door.')&&e.kind==='hinge');
 assert.equal(doors.length,3,'missing native clubhouse doors');
 const closed=new SceneIndex(w,{});
 for(const e of doors){
  const p=[e.position[0],0,e.position[2]];p[1]=closed.support(p).y;
  assert.ok(closed.blocked(p,HEIGHT,RADIUS),'closed door not solid '+e.id);
 }
 const scene=new SceneIndex(w,Object.fromEntries(doors.map(e=>[e.id,{value:1,current:1}])));
 const walker=new Walker(scene,()=>{});
 const go=(x,z,zone)=>advance(walker,scene,x,z,zone);
 go(45.5,19,'EXT_ESTATE_ROAD_WEST');
 go(45.5,22.4);
 go(53.5,22.4,'EXT_FACILITY_PARKING_AISLE');
 go(53.5,27);
 go(58.2,27,'EXT_FACILITY_PARKING_ACCESSIBLE');
 go(53.5,27);
 go(56,29.5,'EXT_FACILITY_PARKING_WALK');
 go(74,29.5);
 go(74,22.4);
 go(71,22.4,'EXT_FACILITY_CLUBHOUSE_VERANDA');
 go(68.1,22.4,'EXT_FACILITY_CLUBHOUSE_LOUNGE');
 // Walk around the west end of the fully opened entrance door leaf;
 // a straight northbound path from the lounge intersects the real solid hinge.
 go(67.5,22.4);
 go(67.5,20.8);
 go(68.1,20.8);
 go(68.1,17.6,'EXT_FACILITY_CLUBHOUSE_MULTIPURPOSE');
 go(68.1,20.8);
 go(67.5,20.8);
 go(67.5,22.4);
 go(68.1,22.4,'EXT_FACILITY_CLUBHOUSE_LOUNGE');
 go(68.1,26.8,'EXT_FACILITY_CLUBHOUSE_BATH');
 go(68.1,22.4);
 go(71,22.4);
 go(74,22.4);
 go(74,16);
 go(79.4,16,'EXT_FACILITY_PARK');
 go(79.4,22.3,'EXT_FACILITY_PARK');
 go(81.7,22.3,'EXT_FACILITY_PARK_PAVILION');
 go(79.4,22.3);
 go(79.4,16);
 go(74,16);
 go(74,29.5);
 go(56,29.5);
 go(53.5,27);
 go(53.5,22.4);
 go(45.5,22.4);
 go(45.5,19);
 go(45.5,22);
 go(0,22,'EXT_STREET');
 go(0,19);
});
