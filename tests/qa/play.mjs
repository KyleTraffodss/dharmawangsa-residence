import assert from 'node:assert/strict';
import {zones} from './common.mjs';
import {SceneIndex,HEIGHT,RADIUS} from '../../src/game/scene.ts';
import {initialState} from '../../src/game/household.ts';

const wrap=n=>Math.atan2(Math.sin(n),Math.cos(n));
export const rounded=v=>v.map(n=>Math.round(n*1000)/1000);
export const initialObjects=w=>Object.fromEntries(w.entities.map(e=>[e.id,initialState(e)]));

export function aim(game,point){
  const [x,y,z]=point.map((n,i)=>n-game.eye[i]);
  const yaw=Math.atan2(-x,-z), pitch=Math.atan2(y,Math.hypot(x,z));
  const rate=.0021*(game.settings?.sensitivity??1);
  game.look(-wrap(yaw-game.player.yaw)/rate,(pitch-game.player.pitch)/(rate*(game.settings?.invertY?1:-1)));
  game.refresh();
}
export function faceObject(game,entity,scene){
  const boxes=scene.boxes.get(entity.id)??[];
  const targets=[scene.point(entity),...boxes.map(b=>b.center)];
  for(const point of targets){
    aim(game,point);
    if(game.target?.id===entity.id)return true;
  }
  return false;
}
export function wait(game,seconds=.5,frame={}){
  for(let i=0;i<Math.round(60*seconds);i++)game.step(1/60,frame);
}
export function suitableFeet(scene,x,z,floor,clearance=RADIUS){
  if(![[x-clearance,floor,z],[x+clearance,floor,z],[x,floor,z-clearance],[x,floor,z+clearance]].every(p=>scene.portableSafe(p)))return null;
  if(scene.inPool(x,z))return null;
  const support=scene.support([x,floor,z]);
  if(Math.abs(support.y-floor)>.245)return null;
  const pos=[x,support.y,z];
  return !scene.blocked(pos,HEIGHT,clearance)?pos:null;
}

/**
 * Tested via look/step/act from the original spawn. Every segment checks the
 * resulting character position, not merely graph/zone adjacency. No warps,
 * snapshot edits, direct player writes or pre-opened doors on this route.
 */
export function traverse(game,world,{laps=1}={}){
  const checkpoints=[],events=[],crossings=[],seen=new Set(),ids=new Map(world.entities.map(e=>[e.id,e]));
  const state=()=>({feet:rounded(game.player.position),zone:game.zone?.id,mode:game.player.mode});
  let ticks=0,walked=0,ascents=0,descents=0;
  const sample=(label,expected)=>{
    const s=state();
    if(expected)assert.equal(s.zone,expected,label+' incorrect zone: '+JSON.stringify(s));
    checkpoints.push({label,tick:ticks,...s});
  };
  function tick(input={}){
    const [x,y,z]=game.player.position;
    game.step(1/60,input);ticks++;
    const [u,v,w]=game.player.position;
    assert.ok([u,v,w,...game.eye].every(Number.isFinite),'Non-finite player pose');
    const d=Math.hypot(u-x,w-z);walked+=d;
    assert.ok(d<.09,'Unrequested position jump near '+state().feet);
    if(![y,v].some(a=>a<-.25))assert.ok(Math.abs(y-v)<.26,'Floor jump near '+state().feet);
    if(game.zone)seen.add(game.zone.id);
    for(const e of game.drainEvents())if(e.verb!=='step')events.push({tick:ticks,verb:e.verb,id:e.id,ok:e.ok});
  }
  const hold=(n,input)=>{for(let i=0;i<n;i++)tick(input);};
  const move=(x,z,opts={})=>{
    const {run=false,crouch=false,tolerance=.08}=opts;
    const distance=()=>Math.hypot(x-game.player.position[0],z-game.player.position[2]);
    if(distance()>.04)aim(game,[x,game.eye[1],z]);
    const limit=Math.ceil(200+distance()*95);
    let floor=distance(),stale=0;
    for(let i=0;i<limit;i++){
      const d=distance();if(d<.035)break;
      const dx=(x-game.player.position[0])/d,dz=(z-game.player.position[2])/d;
      const yaw=game.player.yaw,c=Math.cos(yaw),s=Math.sin(yaw);
      const scale=Math.min(1,d/(run?.52:game.player.mode==='swim'?.43:.23));
      tick({forward:(-s*dx-c*dz)*scale,right:(c*dx-s*dz)*scale,crouch,run});
      if(d<floor-.003){stale=0;floor=d;}else if(++stale>50)break;
    }
    hold(20);
    if(distance()>tolerance){
      const scene=new SceneIndex(world,game.objects),p=game.player.position;
      const hit=[...scene.around(p[0],p[2],.8)].filter(b=>b.piece.collider&&b.intersects(p,1.77,.43)).map(b=>b.piece.id);
      assert.fail('Blocked segment to '+[x,z]+' at '+JSON.stringify(state())+' near '+hit.join(', ')+' after '+checkpoints.at(-1)?.label);
    }
  };
  const open=id=>{
    const entity=ids.get(id);
    assert.ok(entity,'Missing route door '+id);
    const scene=new SceneIndex(world,game.objects);
    assert.ok(faceObject(game,entity,scene),'Cannot target '+id+' from '+JSON.stringify(state())+'; hit '+game.target?.id);
    assert.ok(game.actions.some(a=>a.id==='open'),'Open not offered: '+id);
    const r=game.act('open');
    assert.ok(r.ok&&r.id===id,'Could not open '+id+': '+r.message);
    hold(100);
    assert.ok(game.objects[id].current>.94,'Obstructed door '+id+' from '+JSON.stringify(state()));
    crossings.push({tick:ticks,id,verb:'open',feet:state().feet});
  };
  const stair=(up,settings={})=>{
    const start=game.player.position[1];
    move(2.4,up?-1.24:5.76,settings);
    const end=game.player.position[1];
    assert.ok(up?end-start>3.5:start-end>3.5,'Stairs did not change floors: '+JSON.stringify(state()));
    if(up)ascents++;else descents++;
  };

  hold(4);sample('Jalan awal','EXT_STREET');
  assert.equal(game.target?.id,'EXT_STREET-01','Cannot discover pedestrian gate from spawn');
  hold(100,{forward:1,run:true});hold(20);
  assert.ok(game.player.position[2]>16.95&&game.player.position[2]<17.15,'Closed gate permitted entry or failed to approach');
  move(0,18.6);open('EXT_STREET-01');
  move(0,15.6);sample('Gerbang ke taman','EXT_GARDEN');
  move(0,12.15);move(-1.05,12.15);move(-4.2,12.15);
  assert.equal(game.player.mode,'swim');sample('Masuk melalui sisi tangga kolam','EXT_POOL');
  hold(50,{crouch:true});
  assert.ok(game.player.underwater&&game.eye[1]<world.pool.surface);sample('Menyelam','EXT_POOL');
  hold(55,{jump:true});assert.ok(!game.player.underwater&&game.eye[1]>world.pool.surface);
  move(-1.05,12.15);assert.ok(game.player.grounded&&game.player.mode!=='swim');
  sample('Ke geladak','EXT_GARDEN');
  move(0,9.87);move(4.9,9.87);sample('Carport','EXT_CARPORT');
  move(0,9.87);move(0,8.88);open('GF_FOYER-01');
  move(0,4.35);sample('Foyer','GF_FOYER');
  move(-5.05,4.35);sample('Ruang tamu','GF_LIVING');
  move(-4.93,1);move(-4.9,-1.12);sample('Ruang makan','GF_DINING');
  move(-2.65,-1.15);move(-2.65,-3.25);sample('Dapur','GF_KITCHEN');
  move(-2.65,-1.3);move(2.72,-1.3);open('GF_SERVICE-01');
  move(5.75,-1.3);sample('Servis','GF_SERVICE');
  move(0,-1.3);move(0,5.76);move(2.4,5.76);
  stair(true);sample('Galeri atas','L2_HALL_BALCONY');
  for(let i=0;i<laps;i++){
    stair(false,{run:i%2===0,crouch:i%2!==0});
    stair(true,{run:i%2!==0,crouch:i%2===0});
  }
  hold(8,{jump:true});assert.ok(game.player.mode==='jump','Jump from landing');
  hold(70);assert.ok(game.player.grounded&&game.player.position[1]>3.7,'Landing recovery');
  move(-5,-1.24);sample('Ruang keluarga','L2_LOUNGE');
  move(0,-1.24);open('L2_OFFICE-portal');move(0,-3.6);sample('Ruang kerja','L2_OFFICE');
  move(0,-1.24);move(6,-1.24);open('L2_MASTER-07');
  move(6,-3.56);sample('Ruang busana','L2_CLOSET');
  move(6,-1.3);open('L2_BATH-01');move(9,-1.3);sample('Kamar mandi','L2_BATH');
  move(5.5,-1.3);open('L2_MASTER-portal');
  move(5.5,1.75);sample('Kamar utama','L2_MASTER');
  move(5.5,6.43);move(7.3,6.43);open('L2_MASTER-05');
  move(7.3,9.1);sample('Balkon','L2_HALL_BALCONY');
  move(7.3,6.43);move(5.5,6.43);move(5.5,-1.24);move(2.4,-1.24);
  stair(false);move(0,5.76);move(0,9.3);move(0,19);
  sample('Keluar ke jalan','EXT_STREET');
  assert.deepEqual(zones.filter(z=>!seen.has(z)),[],'Principal route missed zones');
  return {method:'60 Hz gameplay step + look + offered open actions only; no teleport or state edits. Not a browser or GPU test.',
    checkpoints,crossings,events,ascents,descents,visited:[...seen].sort(),ticks,
    simulatedSeconds:Math.round(ticks/60*100)/100,walkedMetres:Math.round(walked*100)/100};
}
