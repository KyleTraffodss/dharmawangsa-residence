import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {makeGame} from '../src/game/index.ts';
import {piecePose} from '../src/game/geometry.ts';
import { ESTATE_DETAIL_LOTS } from '../src/world/estate-details/layout.ts';

test('Native fixtures are real linked controls, and all six drawers, lights, screens, taps and washrooms update actual game state',t=>{
 const w=buildWorld(),g=makeGame(w);t.after(()=>g.dispose());
 const piece=new Map(w.pieces.map(p=>[p.id,p]));
 for(const lot of ESTATE_DETAIL_LOTS){
  const pre='villa.'+lot.id+'.interactive.';
  const get=key=>{const e=g.scene.byId.get(pre+key);assert.ok(e,pre+key);return e;};
  for(const key of ['sofa','bed','television','kitchen-tap','bath-tap','kitchen-drain','bath-drain','cooktop','flush','bedside-light','nightstand-drawer']){
   const e=get(key);assert.ok(e.pieces.length,key);
   assert.ok(e.pieces.every(id=>piece.get(id)?.parent===e.id),e.id+' unbound real geometry');
  }
  const tv=get('television'), lamp=get('bedside-light'), tap=get('kitchen-tap'),drain=get('kitchen-drain'),drawer=get('nightstand-drawer');
  assert.ok(g.household.act(tv,'toggle',g.environment).ok);assert.equal(g.objects[tv.id].value,1);
  assert.ok(g.household.act(lamp,'toggle',g.environment).ok);assert.equal(g.objects[lamp.id].value,1);
  assert.ok(g.household.act(drain,'close',g.environment).ok);assert.ok(g.household.act(tap,'toggle',g.environment).ok);
  assert.ok(g.household.act(drawer,'open',g.environment).ok);
  for(let i=0;i<75;i++)g.step(1/60,{});
  assert.ok(g.objects[tap.id].fill>.02,lot.id+' linked drain never fills');
  assert.ok(g.objects[drawer.id].current>.8,lot.id+' drawer never moves');
  const p=piece.get(drawer.pieces[0]), moved=piecePose(p,drawer,g.objects[drawer.id]);
  assert.ok(Math.hypot(moved.position[0]-p.position[0],moved.position[2]-p.position[2])>.12,lot.id+' drawer has no physical travel');
  assert.ok(g.household.act(get('cooktop'),'start',g.environment).ok);
  assert.ok(g.objects[get('cooktop').id].timer>0);
  assert.ok(g.household.act(get('flush'),'flush',g.environment).ok);
  assert.ok(g.objects[get('flush').id].timer>0);
  assert.ok(g.household.act(tap,'toggle',g.environment).ok);
  assert.ok(g.household.act(drain,'open',g.environment).ok);
  assert.ok(g.household.act(drawer,'close',g.environment).ok);
  const seat=get('sofa'),bed=get('bed');
  assert.ok(g.teleport(seat.exit),seat.id+' unsafe standing exit');
  assert.ok(g.household.act(seat,'sit',g.environment).ok);
  assert.equal(g.player.mode,'seated');assert.ok(g.walker.stand());
  assert.ok(g.teleport(bed.exit),bed.id+' unsafe standing exit');
  assert.ok(g.household.act(bed,'lie',g.environment).ok);
  assert.equal(g.player.mode,'lying');assert.ok(g.walker.stand());
 }
});