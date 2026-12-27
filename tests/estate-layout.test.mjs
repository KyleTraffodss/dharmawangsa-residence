import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {ESTATE_LAYOUT} from '../src/world/estate.ts';
import {SceneIndex} from '../src/game/scene.ts';

test('Estate layout preserves home IDs/spawn and uses non-overlapping plots and carriageways',()=>{
 const w=buildWorld();
 assert.deepEqual(w.spawn,[0,0,19]);
 const ids=w.pieces.map(p=>p.id);assert.equal(new Set(ids).size,ids.length);
 assert.ok(w.entities.some(e=>e.id==='EXT_STREET-01'));
 const overlap=(a,b)=>Math.min(a[1],b[1])>Math.max(a[0],b[0])&&Math.min(a[3],b[3])>Math.max(a[2],b[2]);
 const lots=ESTATE_LAYOUT.plots.map(p=>p[1]);
 for(let i=0;i<lots.length;i++) {
   for(let j=i+1;j<lots.length;j++)assert.ok(!overlap(lots[i],lots[j]));
   for(const [,road] of ESTATE_LAYOUT.roads)assert.ok(!overlap(lots[i],road));
 }
 for(const p of w.pieces.filter(p=>p.id.startsWith('estate.'))) {
  assert.ok(w.palette[p.material]);assert.ok(w.zones.find(z=>z.id===p.zone));
 }
});
test('Estate approach, loop and main gate have continuous walkable support',()=>{
 const w=buildWorld(),index=new SceneIndex(w,{});
 const points=[[0,0,22],[45.5,0,22],[45.5,0,-28.5],[102.5,0,-28.5],[102.5,0,54.5],[45.5,0,54.5],[45.5,0,22],[102.5,0,22],[114.5,0,22]];
 // Route must follow the loop; head straight across site only on the road.
 points.splice(7,1,[45.5,0,54.5],[102.5,0,54.5],[102.5,0,22]);
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],n=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/.2);
  for(let k=0;k<=n;k++){
   const t=k/n,p=a.map((x,j)=>x+(b[j]-x)*t);
   assert.equal(index.blocked(p),undefined,'blocked '+p);
   assert.ok(index.portableSafe(p),'outside '+p);
   assert.equal(index.support(p).y,0,'support '+p);
  }
 }
});
