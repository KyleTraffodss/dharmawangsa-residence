/* The complete delivered set is moved with public game commands, not an
 * editor seam: authored geometry, legal first-person rays, both scene indexes.
 * Import does not depend on the browser or a GPU. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGame,SaveStore} from '../src/game/index.ts';
import {piecePose,dist,furnitureTint} from '../src/game/geometry.ts';
import {buildWorld} from '../src/world/index.ts';
import {reach} from './qa/probes.mjs';

const world=buildWorld();
const bench='GF_FOYER.int.bench';
function session(t){
  const g=makeGame(world,undefined,{creative:true});
  t.after(()=>g.dispose());return g;
}
function foyer(g){
  assert.ok(g.walker.warp([-2.67,0,4.35],Math.PI,-.598));
  assert.equal(g.refresh()?.id,bench);
  assert.equal(g.actions[0]?.id,'edit');
  assert.ok(g.act().ok);return g.creative;
}
function compare(g,e){
  for(const b of g.scene.boxes.get(e.id)){
    const pose=piecePose(b.piece,e,g.renderObjects[e.id]);
    assert.ok(dist(b.center,pose.position)<1e-7,'render center '+e.id);
    assert.ok(dist(b.angles,pose.rotation)<1e-7,'render rotation '+e.id);
  }
}
function adjust(g,e){
  const c=g.creative;
  assert.ok(reach(g,e),e.id+' not reachable');
  assert.ok(g.act('edit').ok,e.id+' edit');
  assert.equal(c.selected,e);
  assert.ok(g.act('recolor').ok);
  assert.ok(g.act('rotate').ok);
  const p=c.preview;
  for(const r of [.18,.34,.48,.11])for(let a=0;a<16;a++){
    const angle=a*Math.PI/8;
    c.nudge(p[0]+Math.cos(angle)*r-c.preview[0],p[2]+Math.sin(angle)*r-c.preview[2]);
    if(c.valid)return;
  }
  assert.fail('No legal adjacent placement for '+e.id+'; '+c.reason);
}

test('Creative · each of 40 furnishings can actually change position, yaw and finish, then coexist in one reloadable layout',async t=>{
  const g=session(t),resumed=session(t),plain=makeGame(world);
  t.after(()=>plain.dispose());await Promise.all([g.ready,resumed.ready,plain.ready]);
  const c=g.creative,chosen=new Map(),store=new SaveStore();
  assert.equal(c.available.length,40);
  for(const e of c.available){
    const original=structuredClone(g.objects[e.id]),old=g.scene.boxes.get(e.id);
    adjust(g,e);
    const proposed=c.preview;
    assert.ok(dist(proposed,e.position)>.1);
    assert.deepEqual(g.objects[e.id],original);
    assert.equal(g.scene.boxes.get(e.id),old);
    const changed=old.filter(b=>furnitureTint(b.piece,e,g.renderObjects[e.id]));
    assert.ok(changed.length,e.id+' has no tintable material');
    assert.ok(changed.length<old.length,e.id+' lost all trim');
    assert.ok(g.act('place').ok,e.id);
    assert.deepEqual(g.scene.point(e),proposed);compare(g,e);
    assert.equal(g.objects[e.id].tint,1);
    assert.ok(Math.abs(g.objects[e.id].rotation[1]-Math.PI/12)<1e-8);
    assert.deepEqual(plain.scene.point(e),e.position,'shared world mutated');
    assert.deepEqual(plain.objects[e.id],original,'exploration changed');
    chosen.set(e,proposed);
  }
  const data=store.import(store.export(g.snapshot()));
  assert.ok(resumed.restore(data),'whole edited home refused to reload');
  assert.equal(plain.restore(data),false);
  for(const [e,p] of chosen){
    assert.ok(dist(resumed.scene.point(e),p)<1e-7,e.id+' moved on import');
    assert.equal(resumed.objects[e.id].tint,1);
    compare(resumed,e);
  }
});

test('Creative · joystick motion is view-relative and rate-independent; prolonged hold, cancel and rotate never move the avatar',async t=>{
  const g=session(t);await g.ready;
  const results=[];
  for(const hz of [10,30,60,120]){
    const c=foyer(g),pose=g.walker.pose,point=c.preview;
    for(let i=0;i<hz/2;i++)g.step(1/hz,{right:1,forward:.5});
    results.push(c.preview);
    assert.ok(Math.abs(dist(point,c.preview)-.425)<1e-7);
    assert.ok(c.preview[0]<point[0]&&c.preview[2]>point[2]);
    for(let i=0;i<30;i++)g.step(.1,{run:true,right:-1,jump:true});
    assert.ok(Math.hypot(c.preview[0]-g.eye[0],c.preview[2]-g.eye[2])<3.451);
    assert.deepEqual(g.walker.pose,pose);
    assert.ok(!g.act('sit').ok);
    assert.ok(g.act('cancel').ok);
    assert.equal(c.preview,null);assert.equal(g.renderObjects,g.objects);
    assert.ok(!c.canUndo&&!c.canRedo);
  }
  for(const p of results)assert.ok(dist(results[0],p)<1e-7);
});

test('Creative · every preset wraps to original, failed edits don’t pollute history, fresh edits invalidate redo',async t=>{
  const g=session(t);await g.ready;
  const c=foyer(g),item=c.selected;
  const surface=g.scene.boxes.get(bench).find(b=>b.piece.material==='int.ivory').piece;
  const colors=[];
  for(let i=0;i<4;i++){
    assert.ok(g.act('recolor').ok);colors.push(furnitureTint(surface,item,g.renderObjects[bench]));
  }
  assert.equal(new Set(colors).size,4);assert.equal(colors.at(-1),undefined);
  assert.equal(c.recolor(-1).ok,false);assert.equal(c.recolor(4).ok,false);
  assert.equal(c.rotate(NaN).ok,false);assert.equal(c.nudge(Infinity,0).ok,false);
  c.nudge(0,-1.7);assert.equal(c.valid,false);assert.ok(c.reason);
  assert.equal(g.act('place').ok,false);assert.equal(g.act('undo').ok,false);
  assert.ok(g.act('cancel').ok);assert.equal(c.canUndo,false);
  foyer(g);c.nudge(.25,-.12);assert.ok(g.act('place').ok);
  assert.ok(g.act('undo').ok);assert.equal(c.canRedo,true);
  foyer(g);c.recolor(3);assert.ok(g.act('place').ok);assert.equal(c.canRedo,false);
  assert.equal(g.objects[bench].tint,3);
  foyer(g);assert.ok(g.act('reset-placement').ok);
  assert.equal(g.objects[bench].tint,undefined);assert.ok(g.act('undo').ok);assert.equal(g.objects[bench].tint,3);
});

test('Creative · commit/undo transport the loose pool towel with the moved chaise without forcing a permanent attachment',async t=>{
  const g=session(t);await g.ready;
  const e=g.scene.byId.get('pool.chaise.sore');
  const towel=g.objects['pool.towel'],origin=structuredClone(towel);
  adjust(g,e);
  assert.ok(dist(g.renderObjects['pool.towel'].position,towel.position)>.01);
  assert.ok(g.act('place').ok);
  assert.ok(dist(g.objects['pool.towel'].position,origin.position)>.01);
  assert.equal(g.objects['pool.towel'].attachedTo,undefined);
  assert.ok(g.act('undo').ok);
  assert.ok(dist(g.objects['pool.towel'].position,origin.position)<1e-7);
});
