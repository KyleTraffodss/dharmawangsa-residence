import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {defaults,poolsOf} from '../src/contract.ts';
import {SceneIndex,HEIGHT,RADIUS} from '../src/game/scene.ts';
import {Walker} from '../src/game/player.ts';
import {makeGame,SaveStore} from '../src/game/index.ts';
import {ESTATE_FACILITY_LAYOUT} from '../src/world/facilities/index.ts';

const mid=(a,b)=>(a+b)/2;
const within=(p,x,z)=>x>p.min[0]&&x<p.max[0]&&z>p.min[2]&&z<p.max[2];
const ids=p=>[p.lampId??'pool.lamp',p.pumpId??'pool.pump'];

test('Native private and communal pool contracts are separate, uncovered and within their reserved envelopes',()=>{
 const w=buildWorld(), list=poolsOf(w);
 assert.equal(list.length,2);
 assert.equal(list[0],w.pool,'private pool legacy alias must be identical');
 const [home,common]=list;
 assert.equal(common.id,'facility.pool');
 assert.equal(common.zone,'EXT_FACILITY_POOL');
 assert.deepEqual(home.min,[-11,-1.5,10]);
 assert.deepEqual(home.max,[-1.8,-.12,14.3]);
 assert.deepEqual(home.exit,[-1.1,0,12.15]);
 assert.equal(poolsOf({...w,pools:undefined}).length,1);
 assert.equal(poolsOf({...w,pool:undefined,pools:undefined}).length,0);
 const [a,b,c,d]=ESTATE_FACILITY_LAYOUT.futurePool;
 assert.ok(common.min[0]>=a&&common.max[0]<=b&&common.min[2]>=c&&common.max[2]<=d);
 assert.ok(common.min[1]<common.surface&&common.surface===common.max[1]);
 assert.equal(new Set([...ids(home),...ids(common)]).size,4);
 for(const p of list){
  const x=mid(p.min[0],p.max[0]),z=mid(p.min[2],p.max[2]),zone=p.zone??'EXT_POOL';
  const scene=new SceneIndex(w,{});
  assert.equal(scene.poolAt(x,z),p,'wrong local pool');
  assert.ok(scene.inPool(x,z));
  assert.ok(!scene.inPool(p.exit[0],p.exit[2]));
  assert.equal(scene.zoneAt([x,p.min[1],z])?.id,zone);
  assert.ok(Math.abs(scene.waterFloor(x,z)-p.min[1])<.02);
  assert.ok(w.entities.some(e=>e.id===(p.id??'pool')+'.swim'&&e.zone===zone));
  assert.ok(w.entities.some(e=>e.id===(p.id??'pool')+'.steps'&&e.zone===zone));
  for(const id of ids(p))assert.ok(w.entities.some(e=>e.id===id&&e.zone===zone),'missing independent control '+id);
  if(p===common){
   for(const b of scene.around(x,z,.05)){
    if(!b.piece.collider||b.distance2(x,z)>.0001)continue;
    assert.ok(!(b.max[1]>=p.surface-.01&&b.min[1]<=p.surface+.01),'collider seals communal basin '+b.piece.id);
   }
  }
 }
 assert.equal(w.entities.length,new Set(w.entities.map(e=>e.id)).size);
});

for(const which of [0,1])test('Actual Walker enters, dives and exits '+(which?'communal':'private')+' pool without a warp',()=>{
 const w=buildWorld(),p=poolsOf(w)[which],events=[];
 const scene=new SceneIndex({...w,spawn:[...p.exit],spawnYaw:0},{}),walker=new Walker(scene,e=>events.push(e));
 const dir=Math.sign(mid(p.min[0],p.max[0])-p.exit[0]);
 const goal=mid(p.min[0],p.max[0]);
 const travel=(x,input={})=>{
  for(let i=0;i<800&&Math.abs(walker.player.position[0]-x)>.08;i++){
   const before=[...walker.player.position];
   walker.tick({right:Math.sign(x-before[0]),...input},1/60,defaults,'clear');
   const after=walker.player.position;
   assert.ok(scene.portableSafe(after),'unsafe position '+after);
   assert.ok(Math.hypot(after[0]-before[0],after[2]-before[2])<.1,'player warped between ticks');
   if(walker.player.mode==='swim')assert.equal(scene.poolAt(after[0],after[2]),p);
  }
  assert.ok(Math.abs(walker.player.position[0]-x)<.1,'unreachable x '+x+' from '+walker.player.position);
 };
 assert.equal(Math.sign(goal-p.exit[0]),dir);
 travel(goal);
 assert.equal(walker.player.mode,'swim');
 assert.ok(within(p,walker.player.position[0],walker.player.position[2]));
 assert.ok(Math.abs(walker.player.position[1]-scene.waterFloor(walker.player.position[0],walker.player.position[2]))<.02);
 walker.stop();
 for(let i=0;i<90;i++)walker.tick({crouch:true},1/60,defaults,'clear');
 assert.ok(walker.player.underwater,'dive must use local water surface');
 assert.ok(walker.eye[1]<p.surface);
 for(let i=0;i<90;i++)walker.tick({jump:true},1/60,defaults,'clear');
 assert.ok(!walker.player.underwater&&walker.eye[1]>p.surface);
 travel(p.exit[0]);
 walker.stop();
 for(let i=0;i<20;i++)walker.tick({},1/60,defaults,'clear');
 assert.ok(walker.player.grounded&&walker.player.mode!=='swim');
 assert.ok(!scene.inPool(walker.player.position[0],walker.player.position[2]));
 assert.ok(!scene.blocked(walker.player.position,HEIGHT,RADIUS));
 assert.ok(events.some(e=>e.verb==='swim')&&events.some(e=>e.verb==='exit'));
});

test('Lamp and pump actions remain independent and roundtrip native saves',t=>{
 const w=buildWorld(),g=makeGame(w),store=new SaveStore();
 t.after(()=>g.dispose());
 const [home,common]=poolsOf(w),all=[...ids(home),...ids(common)];
 const initial=Object.fromEntries(all.map(id=>[id,g.objects[id].value]));
 for(const id of ids(common)){
  const e=g.scene.byId.get(id);assert.ok(e);
  assert.ok(g.household.act(e,'toggle',g.environment).ok);
  assert.notEqual(g.objects[id].value,initial[id]);
 }
 for(const id of ids(home))assert.equal(g.objects[id].value,initial[id]);
 const roundtrip=store.import(store.export(g.snapshot()));
 assert.ok(g.restore(roundtrip));
 for(const id of ids(home))assert.equal(g.objects[id].value,initial[id]);
 for(const id of ids(common))assert.notEqual(g.objects[id].value,initial[id]);
});
