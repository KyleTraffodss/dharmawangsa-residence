import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {defaults} from '../src/contract.ts';
import {SceneIndex,HEIGHT,RADIUS,STEP} from '../src/game/scene.ts';
import {Walker} from '../src/game/player.ts';

const dt=1/60;
const actualWorld=()=>buildWorld();
const box=(id,position,size)=>({id,zone:'FIXTURE',position,size,material:'stone',collider:true});
const fixture=(pieces,entities=[],spawn=[-1,0,0])=>({pieces,entities,spawn,spawnYaw:0,zones:[],stairs:[],palette:{}});
function pulse(walker,scene,direction,count){
  const pos=walker.player.position;
  let highest=pos[1];
  for(let n=0;n<count;n++){
    const start=pos[0];
    for(let j=0;j<51;j++){
      const before=pos.slice();
      walker.tick(j<39?{right:direction}:{},dt,defaults,'clear');
      highest=Math.max(highest,pos[1]);
      assert.ok((pos[0]-before[0])*direction>=-1e-9,'unexpected motion reversal: '+pos);
      assert.ok(Math.abs(pos[2]-19)<1e-9,'drift from reproduced browser route: '+pos);
      assert.ok(Math.abs(pos[1]-before[1])<=STEP+.006,'illegal vertical step: '+pos);
      assert.ok(walker.player.grounded,'lost ground: '+pos);
      assert.ok(scene.portableSafe(pos),'outside native site: '+pos);
      assert.equal(scene.blocked(pos,HEIGHT,RADIUS),undefined,'walker penetrated a collider: '+pos);
    }
    assert.ok((pos[0]-start)*direction>.8,'normal walk stopped at pulse '+n+': '+pos);
  }
  return highest;
}

test('physical A233 kerb regression: identical 11 normal walk/idle pulses cross the original road kerb and return',()=>{
  const scene=new SceneIndex(actualWorld(),{});
  const walker=new Walker(scene,()=>{});
  assert.deepEqual(walker.player.position,[0,0,19]);
  assert.equal(walker.player.yaw,0);
  const kerb=scene.world.pieces.find(p=>p.id==='A1.EXT_STREET.kerb.002');
  assert.ok(kerb?.collider,'the actual measured kerb must remain physical');
  const top=pulse(walker,scene,1,11);
  assert.ok(top>=.111,'must physically step up actual kerb');
  assert.ok(walker.player.position[0]>11,'failed to reach east side after same A233 input: '+walker.player.position);
  const backTop=pulse(walker,scene,-1,11);
  assert.ok(backTop>=.111,'must also step onto kerb from opposite side');
  assert.ok(Math.abs(walker.player.position[0])<.12,'return did not cross kerb: '+walker.player.position);
  assert.ok(walker.player.position[1]<=.007,'did not settle on original street: '+walker.player.position);
});

test('actual halted coordinates have no support-versus-collision mismatch at the measured millimetre probes',()=>{
  const scene=new SceneIndex(actualWorld(),{});
  const x=1.1191636844107549,y=.006,z=19;
  const near=scene.around(x,z,RADIUS+.16);
  for(const [delta,want,piece] of [
    [.005,.006,'A1.EXT_STREET.verge.001'],
    [.01,.112,'A1.EXT_STREET.kerb.002'],
    [.02,.112,'A1.EXT_STREET.kerb.002'],
  ]){
    const q=[x+delta,y,z];
    const support=scene.support(q,RADIUS,near,STEP,true);
    assert.ok(Math.abs(support.y-want)<1e-9,'step support at +'+delta+' was '+support.y);
    assert.equal(support.piece?.id,piece,'wrong supporting piece at +'+delta);
    q[1]=support.y;
    assert.equal(scene.blocked(q,HEIGHT,RADIUS,near),undefined,'support still blocked at +'+delta);
  }
});

test('strict walker radius contact is symmetric at tangency and does not enlarge the legacy support footprint',()=>{
  const slab=box('low-step',[.5,.056,0],[1,.112,4]);
  const scene=new SceneIndex(fixture([slab]),{});
  // Mirror the slab so both exact tangent checks use an edge at zero,
  // avoiding rounding in a subtraction from the opposite edge at x=1.
  const mirrored=new SceneIndex(fixture([box('mirrored-step',[-.5,.056,0],[1,.112,4])]),{});
  for(const [contactScene,x] of [[scene,-RADIUS],[mirrored,RADIUS]]){
    const q=[x,0,0],near=contactScene.around(x,0,RADIUS+.16);
    assert.equal(contactScene.support(q,RADIUS,near,STEP,true).y,0);
    assert.equal(contactScene.blocked(q,HEIGHT,RADIUS,near),undefined);
  }
  for(const side of [-1,1]){
    const edge=side<0?0:1;
    const at=(gap)=>[edge+side*gap,0,0];
    for(const gap of [RADIUS+.002,RADIUS-.002,RADIUS-.006]){
      const q=at(gap),near=scene.around(q[0],0,RADIUS+.16);
      const inside=gap<RADIUS,support=scene.support(q,RADIUS,near,STEP,true);
      assert.equal(scene.blocked(q,HEIGHT,RADIUS,near)?.piece.id,inside?'low-step':undefined);
      assert.equal(support.y,inside ? .112 : 0);
      assert.equal(scene.support(q,RADIUS,near,STEP).y,gap<RADIUS-.004 ? .112 : 0,'legacy support footprint changed');
      q[1]=support.y;
      assert.equal(scene.blocked(q,HEIGHT,RADIUS,near),undefined,'illegal clipping after support adjustment');
    }
  }
});

test('step height cap, tall wall and closed moving door still block a normal Walker',()=>{
  const legal=box('legal-step',[.5,STEP/2,0],[1,STEP,4]);
  const legalScene=new SceneIndex(fixture([legal]),{});
  assert.equal(legalScene.support([.05,0,0],RADIUS,undefined,STEP,true).y,STEP);
  const illegal=box('illegal-step',[.5,(STEP+.005)/2,0],[1,STEP+.005,4]);
  const illegalScene=new SceneIndex(fixture([illegal]),{});
  assert.equal(illegalScene.support([.05,0,0],RADIUS,undefined,STEP,true).y,0);
  assert.equal(illegalScene.blocked([.05,0,0])?.piece.id,'illegal-step');
  for(const obstacle of [illegal,box('tall-wall',[.5,1,0],[1,2,4])]){
    const scene=new SceneIndex(fixture([obstacle]),{});
    const walker=new Walker(scene,()=>{});
    for(let i=0;i<120;i++){
      walker.tick({right:1},dt,defaults,'clear');
      const p=walker.player.position;
      assert.equal(p[1],0,'walker stepped onto over-height obstacle');
      assert.ok(p[0]<=-RADIUS+1e-9,'walker entered blocked obstacle: '+p);
      assert.equal(scene.blocked(p),undefined);
    }
    assert.ok(walker.player.position[0]>-.4,'walker never reached the obstacle');
  }
  const door=box('door',[.55,1,0],[.1,2,1.4]);
  const entity={id:'door-control',zone:'FIXTURE',kind:'slider',label:'door',position:door.position,pieces:[door.id],travel:[0,0,2]};
  const states={'door-control':{value:0,current:0}};
  const scene=new SceneIndex(fixture([door],[entity]),states);
  const walker=new Walker(scene,()=>{});
  for(let i=0;i<120;i++){
    walker.tick({right:1},dt,defaults,'clear');
    const p=walker.player.position;
    assert.ok(p[0]<=.5-RADIUS+1e-9,'walker passed closed door: '+p);
    assert.equal(p[1],0);
    assert.equal(scene.blocked(p),undefined);
  }
  assert.ok(walker.player.position[0]>.1,'closed door never actually contacted');
  states['door-control'].current=1;
  states['door-control'].value=1;
  scene.update(entity);
  for(let i=0;i<70;i++){
    walker.tick({right:1},dt,defaults,'clear');
    assert.equal(scene.blocked(walker.player.position),undefined);
  }
  assert.ok(walker.player.position[0]>1.6,'opened native moving door remained impassable');
});
