import assert from 'node:assert/strict';
import {dist} from '../../src/game/geometry.ts';
import {SaveStore} from '../../src/game/save.ts';
import {aim,wait,faceObject} from './play.mjs';
import {reach} from './probes.mjs';

function instrument(g){
  const find=key=>{
    const e=g.scene.byId.get(key)??g.world.entities.find(e=>e.family===key);
    assert.ok(e,'Missing fixture '+key);
    return e;
  };
  const state=key=>g.objects[find(key).id];
  function use(key,verb,delay=.25){
    const e=find(key);
    if(g.target?.id!==e.id&&!faceObject(g,e,g.scene))assert.ok(reach(g,e),'No target '+key);
    wait(g,.13,g.player.mode==='crouch'?{crouch:true}:{});
    assert.equal(g.target?.id,e.id,'Lost '+key+' on approach');
    assert.ok(g.actions.some(a=>a.id===verb),verb+' not offered by '+key);
    const result=g.act(verb);
    assert.ok(result.ok,'Action failed '+verb+' / '+key+': '+result.message);
    wait(g,delay);
    return result;
  }
  function roundtrip(){
    const codec=new SaveStore(),data=codec.import(codec.export(g.snapshot()));
    assert.ok(g.restore(data),'Save rejected its own produced data');
    return data;
  }
  return {find,state,use,roundtrip};
}
export function kettle(g){
  g.reset();
  const {find,state,use,roundtrip}=instrument(g);
  const k='GF_KITCHEN-16',tap='GF_KITCHEN-05',cup='GF_DINING-06';
  assert.ok(reach(g,find(k)));
  assert.equal(g.act('start').ok,false,'Dry kettle started');
  use(k,'grab');use(tap,'toggle');use(tap,'fill');
  assert.equal(state(k).fill,1);
  assert.equal(g.act('fill').ok,false,'Repeated fill should report full');
  use(tap,'toggle');
  use('GF_DINING-02','place');
  assert.ok(!g.held&&!g.handling.drops.size);
  use(k,'start',.8);
  const left=state(k).timer;
  assert.ok(left>0&&state(k).value>0);
  roundtrip();assert.equal(state(k).timer,left);
  wait(g,left+.5);
  assert.ok(state(k).finished&&state(k).timer===0&&!state(k).current,'Boil did not finish');
  use(k,'grab');use(cup,'pour');
  assert.ok(state(k).fill===.75&&state(cup).fill===1);
  assert.equal(state(cup).activity,'Air panas');
  roundtrip();assert.equal(g.held?.id,find(k).id);
  assert.equal(state(cup).fill,1);
  return {fill:'tap on → fill=1; duplicate rejected',toggle:'dry start refused; filled → saved mid-boil → completed → off',pour:'kettle 1→0.75, cup 0→1 hot; held state reloaded'};
}
export function container(g,key='GF_KITCHEN-18'){
  g.reset();
  const {find,state,use,roundtrip}=instrument(g);
  const food='GF_KITCHEN-14',container=find(key),bin=container.effect==='bin';
  use(key,'open',1);use(food,'grab');use(key,bin?'deposit':'place');
  assert.ok(!g.held,'Still holding deposited item');
  assert.equal(state(food).attachedTo,container.id);
  const before=[...state(food).position];
  use(key,'close',1);
  assert.equal(state(key).current,0);
  if(!bin)assert.ok(dist(before,state(food).position)>.15,'Drawer left its contents behind');
  roundtrip();
  assert.equal(state(food).attachedTo,container.id);
  use(key,'open',1);
  assert.ok(dist(before,state(food).position)<.01);
  use(key,'retrieve');
  assert.ok(!state(food).attachedTo);
  assert.equal(g.held?.id,find(food).id,'Retrieved a different item');
  return {deposit:'stored '+find(food).id+'; closed → reloaded → opened → same item retrieved'};
}
export function cooking(g){
  g.reset();
  const {find,state,use,roundtrip}=instrument(g);
  const food='GF_KITCHEN-14',board='GF_KITCHEN-19',hob='GF_KITCHEN-07',oven='GF_KITCHEN-08';
  use(food,'grab');use(board,'prepare');assert.equal(state(food).activity,'Siap dimasak');
  use(hob,'cook',1);
  assert.ok(state(hob).timer>0&&state(food).timer>0&&!g.held);
  roundtrip();wait(g,state(hob).timer+.5);
  assert.equal(state(food).activity,'Matang');assert.ok(state(hob).finished);
  assert.ok(!g.held);
  use(oven,'open',1);assert.equal(g.act('start').ok,false,'Oven ran with door open');
  use(oven,'close',1);
  const temperature=state(oven).temperature;
  use(oven,'adjust');assert.notEqual(state(oven).temperature,temperature);
  use(oven,'duration');use(oven,'start',1);
  assert.ok(state(oven).timer>0);
  assert.ok(reach(g,find(oven)));assert.equal(g.act('open').ok,false,'Running oven opened');
  wait(g,state(oven).timer+.3);assert.ok(state(oven).finished);
  return {cooked:state(food).activity,ovenTime:state(oven).updated,temperature:state(oven).temperature};
}
export function vehicle(g,side='driver'){
  g.reset();
  const {find,state,use,roundtrip}=instrument(g);
  const door='car.door.'+side,seat='car.seat.'+side;
  use(door,'open',1.7);use(seat,'sit');
  assert.equal(g.walker.seat?.id,seat);
  if(side==='driver'){
    for(const [id,verb] of [['car.start','toggle'],['car.headlights','toggle'],['car.horn','press'],['car.start','toggle']]){
      const e=find(id);
      aim(g,e.position);
      assert.equal(g.target?.id,id,'Cannot aim at '+id+' from driver seat');
      assert.equal(g.actions[0].id,'stand','Lost safe exit');
      assert.equal(g.actions[1].id,verb);
      const before=state(id).value;
      const result=g.act('alternate');
      assert.ok(result.ok&&result.id===id&&result.verb===verb);
      assert.ok(verb==='press'?state(id).timer>0:state(id).value!==before);
      wait(g,.4);
    }
    assert.equal(state('car.start').value,0);
    roundtrip();assert.equal(g.walker.seat?.id,seat);
  }
  const exit=g.act();
  assert.ok(exit.ok&&exit.verb==='stand','Default interact did not exit seat');
  wait(g,.2);
  assert.ok(g.player.mode==='walk'&&!g.scene.blocked(g.player.position));
  assert.ok(dist(g.player.position,find(seat).position)<3);
  return {door,seat,exit:'safe walk',seatedControls:side==='driver'?['engine on','lights','horn','engine off']:[]};
}
