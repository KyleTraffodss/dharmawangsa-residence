import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {makeGame} from '../src/game/index.ts';
import {SceneIndex,HEIGHT,RADIUS} from '../src/game/scene.ts';
import {piecePose} from '../src/game/geometry.ts';
import {vehicleObstructsBoxes} from '../src/game/vehicles.ts';
import {ESTATE_DETAIL_LOTS,ESTATE_DETAIL_CLEARANCE,detailWorldPosition} from '../src/world/estate-details/layout.ts';
import {aim} from './qa/play.mjs';

const nativeGates=w=>w.entities.filter(e=>e.effect==='villa-drive-gate'||e.effect==='villa-ped-gate');
const gatesFor=(w,lot)=>['drive-a','drive-b','ped'].map(tag=>w.entities.find(e=>e.id==='villa.'+lot.id+'.gate.'+tag));
const panel=(w,e)=>w.pieces.find(p=>e.pieces.includes(p.id)&&p.id.includes('-panel.'));
const local=(lot,[x,y,z])=>{const sign=lot.facing==='west'?1:-1;return [sign*(z-lot.centerZ),y,-sign*(x-lot.centerX)]};
const state=(w,value)=>Object.fromEntries(nativeGates(w).map(e=>[e.id,{value,current:value}]));
const bounds=(p,center)=>({min:center.map((v,i)=>v-p.size[i]/2),max:center.map((v,i)=>v+p.size[i]/2)});
const intersects=(a,b,axis)=>Math.min(a.max[axis],b.max[axis])-Math.max(a.min[axis],b.min[axis]);

test('18 native gate entities, valid open and closed physical poses and no exposed coplanar gate faces',()=>{
 const w=buildWorld(),open=new SceneIndex(w,state(w,1)),closed=new SceneIndex(w,state(w,0));
 assert.equal(nativeGates(w).length,18);
 const ids=new Set(w.pieces.map(p=>p.id));
 for(const lot of ESTATE_DETAIL_LOTS){
  const entities=gatesFor(w,lot),[a,b,ped]=entities;
  assert.ok(entities.every(e=>e?.kind==='slider'&&e.initial===1&&e.pieces.every(id=>ids.has(id))));
  assert.equal(a.family,b.family);assert.notEqual(a.family,ped.family);
  for(const e of entities){
   const p=panel(w,e);assert.ok(p?.collider);
   const openPose=piecePose(p,e,{value:1,current:1}),closedPose=piecePose(p,e,{value:0,current:0});
   assert.notDeepEqual(openPose.position,closedPose.position);
   const [x,y,z]=local(lot,openPose.position),[d,h,width]=p.size;
   for(const r of [ESTATE_DETAIL_CLEARANCE.walk,ESTATE_DETAIL_CLEARANCE.drive]){
    assert.ok(Math.min(x+width/2,r.maxX)-Math.max(x-width/2,r.minX)<=.001||
     Math.min(z+d/2,r.maxZ)-Math.max(z-d/2,r.minZ)<=.001,e.id+' blocked default-open access');
   }
   // Gate pieces are owned, not leftover static collision duplicates.
   assert.ok(w.pieces.filter(p=>e.pieces.includes(p.id)).every(p=>p.parent===e.id),e.id);
  }
  const drive=detailWorldPosition(lot,[-4.50,.075,9.46]),foot=detailWorldPosition(lot,[1,.075,9.49]);
  assert.ok(!open.blocked(foot,HEIGHT,RADIUS),lot.id+' open footpath blocked');
  assert.ok(closed.blocked(foot,HEIGHT,RADIUS)?.entity?.id===ped.id,lot.id+' closed ped gate leaks');
  for(const kind of ['car','motor']){
   const v={id:'fixture-'+kind,kind,position:drive,yaw:lot.facing==='west'?-Math.PI/2:Math.PI/2,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:false};
   assert.ok(!vehicleObstructsBoxes(v,[...open.boxes.get(a.id),...open.boxes.get(b.id)]),lot.id+' open drive occluded');
   assert.ok(vehicleObstructsBoxes(v,[...closed.boxes.get(a.id),...closed.boxes.get(b.id)]),lot.id+' closed drive leaks');
  }
  // All gate leaf, slat, handle and wheel faces plus fixed rails, and the
  // split frontage stone joints. Contacting opposite faces are intentional;
  // positive-area, positive-volume overlapping same-facing exposed faces
  // would flicker, even with the exact same material.
  const prefix='villa.'+lot.id+'.detail-premium-';
  const parts=w.pieces.filter(p=>p.id.startsWith(prefix)&&(/gate-(parked|rail)|street-stone-/.test(p.id)));
  for(const current of [0,.5,1]){
   const posed=parts.map(p=>{const e=entities.find(e=>e.pieces.includes(p.id));return {p,b:bounds(p,piecePose(p,e,{value:current,current}).position)};});
   for(let i=0;i<posed.length;i++)for(let j=i+1;j<posed.length;j++){
    const a=posed[i],b=posed[j];const overlap=[0,1,2].map(k=>intersects(a.b,b.b,k));
    if(overlap.some(v=>v<=.00005))continue;
    for(const k of [0,1,2]){
     const area=overlap[(k+1)%3]*overlap[(k+2)%3];
     if(area<.0001)continue;
     assert.ok(Math.abs(a.b.max[k]-b.b.max[k])>.00005&&Math.abs(a.b.min[k]-b.b.min[k])>.00005,
      lot.id+' same-facing intersecting faces '+a.p.id+' / '+b.p.id+' axis '+k);
    }
   }
  }
 }
});
function ray(game,lot,e){
 const p=panel(game.world,e),pose=piecePose(p,e,game.objects[e.id]),[x]=local(lot,pose.position);
 const position=detailWorldPosition(lot,[x,.075,11.4]);
 assert.ok(game.teleport(position),e.id+' no safe street viewing position');
 const point=[pose.position[0],pose.position[1]+p.size[1]/2-.09,pose.position[2]];
 aim(game,point);
 assert.equal(game.target?.id,e.id,e.id+' native ray target failed: '+game.target?.id);
}
test('Both gate types have genuine street-side ray targets throughout all six villas',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());
 for(const lot of ESTATE_DETAIL_LOTS){
  const [,b,ped]=gatesFor(g.world,lot);
  ray(g,lot,b);assert.ok(g.actions.includes('close')||g.actions.some(a=>a.id==='close'));
  ray(g,lot,ped);assert.ok(g.actions.includes('close')||g.actions.some(a=>a.id==='close'));
 }
});
test('Paired gates close/open atomically through actual ray actions and reverse together for a real vehicle hull',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());const lot=ESTATE_DETAIL_LOTS[0],[a,b,ped]=gatesFor(g.world,lot);
 const advance=(frames)=>{for(let i=0;i<frames;i++){g.step(1/60,{});assert.equal(g.objects[a.id].current,g.objects[b.id].current,'paired current diverged');}};
 ray(g,lot,b);assert.ok(g.act('close').ok);advance(180);
 assert.ok(g.objects[a.id].current<.01&&g.objects[b.id].current<.01);
 ray(g,lot,b);assert.ok(g.act('open').ok);advance(180);
 assert.ok(g.objects[a.id].current>.99&&g.objects[b.id].current>.99);
 ray(g,lot,ped);assert.ok(g.act('close').ok);advance(180);assert.ok(g.objects[ped.id].current<.01);
 ray(g,lot,ped);assert.ok(g.act('open').ok);advance(180);assert.ok(g.objects[ped.id].current>.99);
 // The existing car is staged stationary in the actual drive lane. Its live
 // footprint is checked on every tick, not a mocked collision callback.
 const car=g.vehicles.find(v=>v.id==='estate.car');assert.ok(car);
 car.position=detailWorldPosition(lot,[-4.50,.075,8.55]);
 car.yaw=lot.facing==='west'?-Math.PI/2:Math.PI/2;
 g.vehicles=g.vehicles.filter(v=>v.driver!=='ai');
 ray(g,lot,b);assert.ok(g.act('close').ok);
 let obstructed=false;
 for(let i=0;i<220;i++){
  g.step(1/60,{});
  assert.equal(g.objects[a.id].current,g.objects[b.id].current);
  assert.ok(!vehicleObstructsBoxes(car,[...g.scene.boxes.get(a.id),...g.scene.boxes.get(b.id)]),'gate penetrated SUV');
  if(g.drainEvents().some(e=>e.verb==='obstructed'&&(e.id===a.id||e.id===b.id)))obstructed=true;
 }
 assert.ok(obstructed,'vehicle obstruction event absent');
 assert.ok(g.objects[a.id].current>.99&&g.objects[b.id].current>.99,'both panels did not reopen');
});