import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {makeGame} from '../src/game/index.ts';
import {HEIGHT,RADIUS} from '../src/game/scene.ts';

function walk(g,x,z){
 g.stop();
 for(let i=0;i<1600;i++){
  const p=g.player.position,dx=x-p[0],dz=z-p[2],d=Math.hypot(dx,dz);
  if(d<.05)return;
  const c=Math.cos(g.player.yaw),s=Math.sin(g.player.yaw),q=Math.min(1,d/.20)/d;
  g.step(1/60,{right:(dx*c-dz*s)*q,forward:(-dx*s-dz*c)*q,run:d>3});
  assert.ok(g.player.grounded&&g.scene.portableSafe(g.player.position),' lost dry support '+g.player.position);
  assert.ok(!g.scene.blocked(g.player.position,HEIGHT,RADIUS),'walker in collider '+g.player.position);
 }
 assert.fail('Unreachable '+x+','+z+' from '+g.player.position);
}
test('All ten legacy front approaches have unobstructed body clearance, including the former east-planter conflict',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());
 const doors=g.world.entities.filter(e=>/^legacyvilla\.\d+\.frontdoor$/.test(e.id));
 assert.equal(doors.length,10);
 for(const [i,e] of doors.entries()){
  const dx=i===0?1:i===1?-1:0,dz=i>=2&&i<=6?1:i>=7?-1:0;
  for(let d=.55;d<4;d+=.25){
   const p=[e.position[0]+dx*d,0,e.position[2]+dz*d];p[1]=g.scene.support(p).y;
   assert.ok(!g.scene.blocked(p,HEIGHT,RADIUS),e.id+' access obstruction '+p);
  }
 }
 const planter=g.world.pieces.find(p=>p.id==='A1.EXT_STREET.edge-planter.002'),cap=g.world.pieces.find(p=>p.id==='A1.EXT_STREET.edge-crown.002');
 assert.ok(planter?.collider&&cap&&!cap.collider);assert.equal(planter.position[0],17.85);
 assert.ok(planter.position[0]-planter.size[2]/2>14.5&&cap.size[2]>planter.size[2]);
});
test('Actual native walker travels from original spawn around the opposite wall through villa 08 door and returns to road without teleport',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());
 const door=g.scene.byId.get('legacyvilla.08.frontdoor');assert.ok(door&&g.objects[door.id].current>.99);
 assert.deepEqual(g.player.position,[0,0,19]);
 for(const [x,z] of [[24.4,19],[24.4,26.5],[13.45,26.5],[13.45,30.65]])walk(g,x,z);
 assert.equal(g.zone?.id,'LEGACY_VILLA_08_GF');assert.ok(g.player.position[2]>door.position[2]+.35);
 for(const [x,z] of [[13.45,26.5],[24.4,26.5],[24.4,19],[0,19]])walk(g,x,z);
 assert.ok(Math.hypot(g.player.position[0],g.player.position[2]-19)<.08&&g.player.grounded);
});
