import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Box,piecePose,direction} from '../src/game/geometry.ts';
import {SceneIndex} from '../src/game/scene.ts';
import {Walker} from '../src/game/player.ts';
import {defaults} from '../src/contract.ts';

const piece=(id,position,size,collider=true,material='oak')=>({id,zone:'GF_LIVING',position,size,material,collider});
const simple=(pieces,entities=[])=>({pieces,entities,zones:[],stairs:[],spawn:[0,0,0],spawnYaw:0,palette:{}});
const TOL=1e-7;
const asVec=v=>new T.Vector3(...v);
const asQuat=angles=>new T.Quaternion().setFromEuler(new T.Euler(...angles,'XYZ'));

test('Q04 · rotated hinge follows pivot; compound XYZ rotations agree with Three quaternions',()=>{
  const part={...piece('handle',[.83,1.2,-.12],[.035,.22,.05]),rotation:[.2,.68,-.43]};
  for(const [i,axis] of ['x','y','z'].entries())for(const amount of [0,.25,.5,.7,1]){
    const hinge={id:'door',kind:'hinge',pivot:[-.32,.6,0],axis,angle:-Math.PI/2};
    const pose=piecePose(part,hinge,{value:1,current:amount});
    const axisVec=new T.Vector3().setComponent(i,1);
    const q=new T.Quaternion().setFromAxisAngle(axisVec,amount*hinge.angle);
    const expected=asVec(part.position).sub(asVec(hinge.pivot)).applyQuaternion(q).add(asVec(hinge.pivot));
    assert.ok(asVec(pose.position).distanceTo(expected)<TOL,'Wrong pivot, axis '+axis);
    const angle=q.multiply(asQuat(part.rotation)).angleTo(asQuat(pose.rotation));
    assert.ok(angle<TOL,'Orientation discrepancy: '+angle+' on '+axis);
  }
});
test('Q04 · panel and handle targeting obey range, solid glass occlusion and moving collider updates',()=>{
  const panel=piece('glass',[0,1,-.95],[2,2,.08],true,'glass');
  const small=piece('switch',[0,1.65,-1.9],[.09,.09,.04],false);
  const sw={id:'light',kind:'light',position:small.position,pieces:['switch']};
  const scene=new SceneIndex(simple([panel,small],[sw]),{light:{value:0,current:0}});
  const origin=[0,1.65,0];
  for(const yaw of [0,.02,-.02,.045,-.045]){
    assert.equal(scene.target(origin,direction(yaw,0)),null,'Aim tolerance crossed glass');
  }
  const door={id:'door',kind:'slider',position:panel.position,pieces:['glass'],travel:[2.1,0,0]};
  const states={light:{value:0,current:0},door:{value:0,current:0}};
  const moving=new SceneIndex(simple([panel,small],[sw,door]),states);
  assert.equal(moving.target(origin,[0,0,-1])?.id,'door');
  assert.equal(moving.blocked([0,0,-1])?.piece.id,'glass');
  states.door.current=1;moving.update(door);
  assert.equal(moving.target(origin,[0,0,-1])?.id,'light');
  assert.equal(moving.target([0,1.65,2],[0,0,-1]),null,'Distant switch still targeted');
  assert.equal(moving.blocked([0,0,-1]),undefined);
  assert.equal(moving.blocked([2.1,0,-1])?.piece.id,'glass');
  states.door.current=0;moving.update(door);
  assert.equal(moving.target(origin,[0,0,-1])?.id,'door');
});
test('Q04 · 45° thin glass barrier remains solid while its empty bounding-box corners remain open',()=>{
  const wall={...piece('glass',[0,1,0],[3.6,2,.06],true,'glass'),rotation:[0,Math.PI/4,0]};
  const b=new Box(wall);
  assert.ok(b.intersects([1,0,-1],1.77,.285));
  assert.ok(!b.intersects([1,0,1],1.77,.285));
  assert.ok(Math.abs(b.hit([0,1,2],[0,0,-1],3)-(2-.03*Math.SQRT2))<TOL);
  assert.equal(b.hit([1,1,1],[1,0,0],3),Infinity);
});
test('Q03/Q14 · diagonal normalization, jump landing, hard stop and unobstructed walk distance',()=>{
  const walker=new Walker(new SceneIndex(simple([]),{}),()=>{});
  const tick=(n,input)=>{for(let i=0;i<n;i++)walker.tick(input,1/60,defaults,'clear');};
  tick(120,{forward:1}); const straight=Math.hypot(...walker.player.position);
  assert.ok(straight>3.35&&straight<3.65);
  walker.warp([0,0,0]);tick(120,{forward:1,right:1});
  assert.ok(Math.abs(straight-Math.hypot(...walker.player.position))<.001);
  walker.stop();const stopped=[...walker.player.position];tick(30,{});
  assert.deepEqual(walker.player.position,stopped);
  tick(10,{jump:true});assert.equal(walker.player.mode,'jump');
  tick(90,{jump:true});assert.ok(walker.player.grounded,'Holding jump retriggers before release');
  tick(30,{crouch:true,forward:1});assert.equal(walker.player.mode,'crouch');
  assert.ok(walker.eye[1]<1.3);
});
test('Q04 · thin glass stops a sustained sprint; no footsteps while pressing against a wall',()=>{
  const wall=piece('glass',[0,1,-2],[3,2,.03],true,'glass');
  const events=[];
  const walker=new Walker(new SceneIndex(simple([wall]),{}),e=>events.push(e));
  const push=()=>{for(let i=0;i<100;i++)walker.tick({run:true,forward:1},1/60,defaults,'clear');};
  push();
  assert.ok(walker.player.position[2]>=-1.71&&walker.player.position[2]<-1.6);
  assert.ok(events.some(e=>e.verb==='step'));
  events.length=0;push();
  assert.ok(!events.some(e=>e.verb==='step'));
});
