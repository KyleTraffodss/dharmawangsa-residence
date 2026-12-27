import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {makeGame} from '../src/game/index.ts';
import {RADIUS,HEIGHT} from '../src/game/scene.ts';
import {aim,suitableFeet} from './qa/play.mjs';

function move(g,x,z){
 g.stop();
 for(let i=0;i<1400;i++){
  const p=g.player.position,dx=x-p[0],dz=z-p[2],d=Math.hypot(dx,dz);if(d<.045)return;
  const c=Math.cos(g.player.yaw),s=Math.sin(g.player.yaw),q=Math.min(1,d/.20)/d;
  g.step(1/60,{right:(dx*c-dz*s)*q,forward:(-dx*s-dz*c)*q,run:d>3});
  assert.ok(g.scene.portableSafe(g.player.position),'left physical site');
 }
 assert.fail('Unreachable '+x+','+z+' from '+g.player.position);
}
test('Native west street extension is supported, reachable on foot and remains bounded',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());
 for(let i=0;i<510;i++)g.step(1/60,{right:-1,run:true});
 assert.ok(g.player.position[0]<-33);assert.ok(g.player.grounded);assert.ok(g.scene.support(g.player.position).piece);
 assert.ok(suitableFeet(g.scene,-33,19,0));
 for(let i=0;i<120;i++)g.step(1/60,{right:-1,run:true});
 assert.ok(g.player.position[0]>=-35+RADIUS-.001,'walk out of physical west edge');
 assert.equal(g.teleport([-36,0,19]),false);
 const save=g.snapshot(),bad=structuredClone(save);bad.player.position=[-36,0,19];
 assert.equal(g.restore(bad),false);const after=g.snapshot();after.savedAt=save.savedAt;assert.deepEqual(after,save);
});
test('Legacy04 front doorway from public road and collision-aware continuous route to actual sofa',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());
 const door=g.scene.byId.get('legacyvilla.04.frontdoor'),seat=g.scene.byId.get('legacyvilla.04.living.sofa');
 assert.ok(door&&seat&&g.objects[door.id].current>.99);
 move(g,door.position[0],19);move(g,door.position[0],16.2); // cross native front opening from street
 assert.equal(g.zone?.id,'LEGACY_VILLA_04_GF');assert.ok(g.player.grounded);assert.ok(g.player.position[2]<door.position[2]);
 const target=seat.exit,p=g.player.position,step=.15,o=[p[0],p[2]],q=[[0,0]],seen=new Map([['0,0',null]]),k=(a,b)=>a+','+b,loc=(a,b)=>[o[0]+a*step,o[1]+b*step];
 const safe=(x,z)=>x>18&&x<30&&z>8&&z<17&&!g.scene.blocked([x,g.scene.support([x,.2,z],.32).y,z],HEIGHT,.32);
 let end;
 for(let i=0;i<q.length;i++){
  const [a,b]=q[i],[x,z]=loc(a,b);if(Math.hypot(x-target[0],z-target[2])<.15){end=k(a,b);break}
  for(const [da,db]of [[1,0],[-1,0],[0,1],[0,-1]]){const n=k(a+da,b+db),[nx,nz]=loc(a+da,b+db);if(!seen.has(n)&&safe(nx,nz)&&safe((x+nx)/2,(z+nz)/2)){seen.set(n,k(a,b));q.push([a+da,b+db]);}}
 }
 assert.ok(end,'no collision-clear connected corridor');const path=[];
 for(let a=end;seen.get(a)!==null;a=seen.get(a))path.push(a.split(',').map(Number));
 for(const cell of path.reverse())move(g,...loc(...cell));
 assert.ok(!g.scene.blocked(g.player.position,HEIGHT,RADIUS));aim(g,seat.position);
 assert.equal(g.target?.id,seat.id);assert.ok(g.act('sit').ok);assert.equal(g.walker.seat?.id,seat.id);
 assert.ok(g.act('stand').ok);assert.equal(g.player.mode,'walk');assert.ok(!g.scene.blocked(g.player.position,HEIGHT,RADIUS));
 assert.ok(Math.hypot(g.player.position[0]-target[0],g.player.position[2]-target[2])<.17);
});
test('Paired native gate roundtrip is atomic mid-animation; partial/desynchronized pair rejected and old saves default both',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());const a=g.scene.byId.get('villa.01.gate.drive-a'),b=g.scene.byId.get('villa.01.gate.drive-b');
 assert.ok(a&&b);assert.ok(g.household.act(a,'close',g.environment).ok);
 for(let i=0;i<25;i++)g.step(1/60,{});
 const saved=g.snapshot();assert.equal(saved.objects[a.id].current,saved.objects[b.id].current);assert.ok(saved.objects[a.id].current>0&&saved.objects[a.id].current<1);
 assert.ok(g.restore(saved));assert.equal(g.objects[a.id].current,g.objects[b.id].current);
 const before=g.snapshot();
 for(const corrupt of [()=>{const bad=structuredClone(saved);bad.objects[b.id].current=1;return bad;},()=>{const bad=structuredClone(saved);delete bad.objects[a.id];return bad;}]){
   assert.equal(g.restore(corrupt()),false);const after=g.snapshot();after.savedAt=before.savedAt;assert.deepEqual(after,before);
 }
 for(let i=0;i<100;i++){g.step(1/60,{});assert.equal(g.objects[a.id].current,g.objects[b.id].current);}
 assert.equal(g.objects[a.id].current,0);
 const old=structuredClone(saved);delete old.objects[a.id];delete old.objects[b.id];assert.ok(g.restore(old));
 assert.equal(g.objects[a.id].current,1);assert.equal(g.objects[b.id].current,1);
});