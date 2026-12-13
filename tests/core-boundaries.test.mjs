import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Euler, Matrix3, Matrix4, Vector3 } from 'three';
import { OBB } from 'three/addons/math/OBB.js';
import { makeGame, SaveStore } from '../src/game/index.ts';
import { Box, dist } from '../src/game/geometry.ts';
import { defaults } from '../src/contract.ts';

const piece=(id,pos,size,collider=false,rotation)=>({id,position:pos,size,zone:'GF_LIVING',material:'oak',collider,rotation});
const obj=(kind,p,extra={})=>({id:p.id,kind,label:p.id,zone:p.zone,position:p.position,pieces:[p.id],...extra});
const euclidean=(actual,expected,tol=.001)=>assert.ok(dist(actual,expected)<=tol,actual+' != '+expected);
const world=(pieces=[],entities=[],more={})=>({pieces,entities,zones:[],stairs:[],spawn:[0,0,0],spawnYaw:0,palette:{},...more});
const game=(t,w)=>{const g=makeGame(w,{...defaults});t.after(()=>g.dispose());return g;};
const tick=(g,n,input={})=>{for(let i=0;i<n;i++)g.step(1/60,input);};
const point=(g,p)=>{
  const [x,y,z]=p.map((v,i)=>v-g.eye[i]);
  const yaw=Math.atan2(-x,-z),pitch=Math.atan2(y,Math.hypot(x,z));
  g.look((g.player.yaw-yaw)/.0021,(g.player.pitch-pitch)/.0021);g.refresh();
};
const success=(g,verb)=>{
  const res=g.act(verb);
  assert.ok(res.ok,verb+': '+res.message);return res;
};

test('Q04 · 1,500 independently oriented solid pairs agree with Three OBB, not just AABB envelopes',()=>{
  let seed=78391;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const point=(r)=>[0,1,2].map(()=>r*(2*random()-1));
  function shape(){
    const center=point(1),angles=point(Math.PI),size=point(2).map(v=>Math.abs(v)+.03);
    const basis=new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromEuler(new Euler(...angles,'XYZ')));
    return [new Box(piece('probe',center,size,true,angles)),new OBB(new Vector3(...center),new Vector3(...size).multiplyScalar(.5),basis)];
  }
  let overlaps=0;
  for(let i=0;i<1500;i++){
    const [a,x]=shape(),[b,y]=shape();
    assert.equal(a.overlaps(b,0),x.intersectsOBB(y),'Different contact result at deterministic pair '+i);
    if(a.overlaps(b,0))overlaps++;
  }
  assert.ok(overlaps>150&&overlaps<1350);
});
test('Q04 · a motorized panel cannot pass through a loose object, including after reset',t=>{
  const gate=piece('gate',[0,1,-1.5],[1.5,2,.06],true),bowl=piece('bowl',[0,.08,-1.5],[.15,.16,.15]);
  const g=game(t,world([gate,bowl],[obj('slider',gate,{initial:1,travel:[-1.65,0,0]}),obj('carry',bowl)]));
  for(let n=0;n<2;n++){
    point(g,[-1.3,1,-1.5]);assert.equal(g.target.id,'gate');success(g,'close');
    let changed=false;
    for(let f=0;f<100;f++){
      g.step(1/60);
      changed||=g.objects.gate.current<.8;
      assert.ok(!g.scene.boxes.get('gate')[0].overlaps(g.scene.boxes.get('bowl')[0]));
    }
    assert.ok(changed&&g.objects.gate.current===1);
    assert.equal(g.drainEvents().filter(e=>e.verb==='obstructed').length,1);
    g.reset();
  }
});
test('Q05/Q12 · held save, mid-flight save, CCD against a thin panel and settled save',async t=>{
  const cup=piece('cup',[0,1.65,-1.25],[.094,.145,.09]);
  const panel=piece('glass',[0,1,-1.65],[4,2,.008],true);
  const w=world([cup,panel],[obj('carry',cup,{effect:'drink'})]);
  const g=game(t,w),h=game(t,w),j=game(t,w),store=new SaveStore();
  await Promise.all([g.ready,h.ready,j.ready]);assert.equal(g.physics,'rapier');
  success(g,'grab');success(g,'rotate');g.adjustCarry(.15);tick(g,20);
  const held=store.import(store.export(g.snapshot()));
  assert.ok(h.restore(held));assert.equal(h.held.id,'cup');assert.deepEqual(h.objects.cup.rotation,g.objects.cup.rotation);
  success(h,'throw');tick(h,4);
  const moving=store.import(store.export(h.snapshot()));
  assert.ok(moving.objects.cup.velocity[2]<-1);
  assert.ok(j.restore(moving));assert.ok(j.handling.drops.has('cup'));
  for(let f=0;f<320;f++){j.step(1/60);assert.ok(j.objects.cup.position[2]>-1.653);}
  assert.equal(j.handling.drops.size,0);assert.ok(j.objects.cup.position[1]<.12);
  const final=store.import(store.export(j.snapshot()));
  assert.equal(final.objects.cup.velocity,undefined);
  assert.ok(g.restore(final));euclidean(g.objects.cup.position,j.objects.cup.position);
});
test('Q05 · a moving table keeps its supported objects; grabbing detaches without moving the house',t=>{
  const table=piece('table',[0,.755,-1.55],[1.4,.09,.8],true),mug=piece('mug',[.22,.85,-1.55],[.08,.10,.08]);
  const g=game(t,world([table,mug],[obj('slider',table,{effect:'table',travel:[.32,0,0]}),obj('carry',mug)]));
  assert.equal(g.objects.mug.attachedTo,'table');
  point(g,table.position);success(g,'move');tick(g,80);
  euclidean(g.objects.mug.position,[.54,.85,-1.55]);assert.ok(g.restore(g.snapshot()));
  point(g,g.objects.mug.position);success(g,'grab');assert.equal(g.objects.mug.attachedTo,undefined);
  const p=g.objects.mug.position.slice();point(g,[.02,.78,-1.47]);success(g,'move');tick(g,80);
  euclidean(g.scene.point(g.scene.byId.get('table')),table.position);assert.ok(g.held);
  assert.ok(!g.objects.mug.attachedTo);assert.ok(dist(g.objects.mug.position,p)<.5);
  g.reset();euclidean(g.objects.mug.position,mug.position);assert.equal(g.objects.mug.attachedTo,'table');
});
test('Q12/Q13 · out-of-site imports, illegal attachments and incompatible mode data fail atomically',t=>{
  const mug=piece('mug',[0,1.45,-1],[.1,.1,.1]),light=piece('lamp',[1,1.5,-1],[.3,.3,.3]);
  const z={id:'EXT_GARDEN',label:'Taman',min:[-7,-.1,-7],max:[7,4,7],floor:0,anchor:[0,0,0]};
  const g=game(t,world([mug,light],[obj('carry',mug),obj('light',light)],{zones:[z]}));
  point(g,light.position);success(g,'toggle');tick(g,30);
  const valid=g.snapshot();
  for(const mutate of [
    d=>d.objects.mug.position=[31,10,0],d=>d.objects.mug.attachedTo='lamp',
    d=>d.objects.lamp.velocity=[1,0,0],d=>d.objects.mug.velocity=[Infinity,0,0],
    d=>{d.held='mug';d.objects.mug.velocity=[1,1,1];},
    d=>d.player.position=[-2,12,4],d=>d.returnTo=d.player,
  ]){
    const changed=structuredClone(valid);mutate(changed);
    assert.equal(g.restore(changed),false);
    const output=g.snapshot();output.savedAt=valid.savedAt;assert.deepEqual(output,valid);
  }
});
test('Q07/Q08 · basin and plug share level; timer pauses on zero dt and resumes after import',t=>{
  const tap=piece('tap',[-.6,1.1,-1.5],[.15,.3,.12]);
  const plug=piece('plug',[-.6,.7,-1.3],[.11,.05,.11]);
  const washer=piece('washer',[.75,.9,-1.5],[.6,.65,.1],true);
  const g=game(t,world([tap,plug,washer],[
    obj('water',tap,{effect:'tap'}),obj('water',plug,{effect:'sink'}),
    obj('hinge',washer,{effect:'washer',pivot:[.45,.9,-1.5],angle:Math.PI/2})
  ]));
  point(g,tap.position);success(g,'toggle');tick(g,300);
  assert.ok(g.objects.plug.fill>.51);assert.equal(g.objects.plug.fill,g.objects.tap.fill);
  point(g,plug.position);success(g,'open');tick(g,360);assert.equal(g.objects.tap.fill,0);
  point(g,washer.position);success(g,'duration');success(g,'start');tick(g,90);
  const before=g.objects.washer.timer;
  assert.ok(before>15);assert.ok(!g.act('open').ok);assert.ok(g.restore(g.snapshot()));
  for(let i=0;i<120;i++)g.step(0);
  assert.equal(g.objects.washer.timer,before);
  tick(g,Math.ceil(before*60)+6);assert.equal(g.objects.washer.timer,0);assert.ok(g.objects.washer.finished);
  assert.ok(g.drainEvents().some(e=>e.verb==='done'&&e.id==='washer'));
});
test('Q09 · wading obeys actual submerged steps; deep dive, surface, and physical exit',t=>{
  const ledge=piece('A1.EXT_POOL.submerged-step.001',[-.2,-.85,0],[.4,1.3,2]);
  const pool={min:[-5,-1.5,-1],max:[0,-.12,1],surface:-.12,exit:[.5,0,0]};
  const g=game(t,world([ledge],[],{pool,spawn:[.5,0,0],spawnYaw:Math.PI/2}));
  tick(g,24,{forward:1});assert.equal(g.player.mode,'swim');
  assert.ok(g.eye[1]>1,'Camera descended below a shallow step.');
  tick(g,72,{forward:1,crouch:true});assert.ok(g.player.underwater&&g.eye[1]>.28+pool.min[1]-.001);
  tick(g,58,{jump:true});assert.ok(!g.player.underwater&&g.eye[1]>pool.surface);
  tick(g,104,{forward:-1});assert.ok(g.player.position[0]>0&&g.player.grounded);
});
test('Q10 · midnight rollover and local alarm are simulation-time effects, not wall-clock timers',t=>{
  const clock=piece('clock',[0,1.65,-1.3],[.12,.16,.11]);
  const g=game(t,world([clock],[obj('appliance',clock,{effect:'clock'})]));
  const data=g.snapshot();data.objects.clock.channel=23;assert.ok(g.restore(data));success(g,'alarm');
  Object.assign(g.environment,{hour:23.99,weather:'rain',running:true});
  tick(g,65);assert.ok(g.environment.hour<.02);assert.equal(g.environment.weather,'rain');
  assert.equal(g.drainEvents().filter(e=>e.verb==='alarm').length,1);
  g.environment.running=false;const paused=g.environment.hour;tick(g,100);assert.equal(g.environment.hour,paused);
});
