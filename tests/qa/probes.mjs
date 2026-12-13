/**
 * Isolated first-person probes. Staging uses validated standing/swim positions
 * via the game API. Only its public targeting and action selection can operate
 * the object; the separate play-through has no teleports at all.
 */
import {dist} from '../../src/game/geometry.ts';
import {HEIGHT} from '../../src/game/scene.ts';
import {aim,rounded,suitableFeet,wait} from './play.mjs';

const normalize=v=>{const length=Math.hypot(...v);return v.map(n=>n/(length||1));};
const subtract=(a,b)=>a.map((n,i)=>n-b[i]);
const pi=Math.PI;
function* radial(center,steps){
  for(const r of [1.48,1.12,1.87,.83,2.16,.58,2.45,.35,2.67]) {
    for(let i=0;i<steps;i++){
      const a=(i%4)*pi*.5+Math.floor(i/4)*2*pi/steps;
      yield [center[0]+Math.sin(a)*r,center[2]+Math.cos(a)*r];
    }
  }
}
function pointsFor(scene,e) {
  const pts=[scene.point(e)],boxes=scene.boxes.get(e.id)??[];
  const ordered=boxes.slice().sort((a,b)=>Number(b.piece.collider)-Number(a.piece.collider)||
    Math.hypot(...b.half)-Math.hypot(...a.half));
  for(const b of ordered){
    if(!pts.some(p=>dist(p,b.center)<.04))pts.push(b.center);
  }
  // A plate may cover the centre of a larger placemat; test exposed edges,
  // not only centres. A ray hit is still required against the actual object.
  for(const b of ordered.slice(0,3)){
    const mid=b.center;
    for(const [sx,sz] of [[-.8,0],[.8,0],[0,-.8],[0,.8],[-.8,-.8],[-.8,.8],[.8,-.8],[.8,.8]]){
      const q=b.nearest([mid[0]+(b.max[0]-mid[0])*sx,mid[1],mid[2]+(b.max[2]-mid[2])*sz]);
      if(!pts.some(p=>dist(p,q)<.012))pts.push(q);
    }
  }
  return pts;
}
function movementConflict(game,e,pos){
  if(!['hinge','slider','curtain'].includes(e.kind)&&!e.travel)return false;
  for(const current of [.2,.4,.6,.8,1]){
    for(const b of game.scene.nextBoxes(e,{...game.objects[e.id],current})){
      if(b.piece.collider&&b.intersects(pos,HEIGHT,.30))return true;
    }
  }
  return false;
}
function* candidacies(game,e,{full=false}={}){
  const scene=game.scene,points=pointsFor(scene,e);
  const floor=game.world.zones.find(z=>z.id===e.zone)?.floor??0;
  const centers=[points[0]];
  for(const pt of points)if(!centers.some(p=>Math.hypot(p[0]-pt[0],p[2]-pt[2])<.65)&&centers.length<5)centers.push(pt);
  for(const center of centers)for(const [x,z] of radial(center,full?24:12)){
    const pos=suitableFeet(scene,x,z,floor);
    const swimming=!pos&&e.zone==='EXT_POOL'&&scene.inPool(x,z,.3);
    if(!pos&&!swimming)continue;
    if(swimming&&e.kind==='pool'&&!full)continue;
    const feet=pos??[x,game.world.pool.min[1],z];
    const heights=swimming?[game.world.pool.surface+.23]:full?[feet[1]+1.65,feet[1]+1.06]:[feet[1]+1.65];
    for(const y of heights){
      const eye=[x,y,z];
      for(const point of points.slice(0,full?36:7)){
        const ray=normalize(subtract(point,eye));
        if(Math.abs(ray[1])>.9985)continue;
        const hit=scene.target(eye,ray,game.held);
        if(hit?.id!==e.id)continue;
        if(!full&&movementConflict(game,e,feet))continue;
        yield {point,feet,crouch:!swimming&&y<feet[1]+1.3};
      }
    }
  }
}
export function reach(game,e,options={}){
  for(const full of [false,true]){
    for(const c of candidacies(game,e,{full})){
      if(!game.teleport(c.feet))continue;
      if(dist(game.player.position,c.feet)>.04)continue;
      if(c.crouch)wait(game,.32,{crouch:true});
      aim(game,c.point);
      if(game.target?.id===e.id&&game.actions.length){
        return {feet:rounded(game.player.position),look:rounded(c.point),crouch:c.crouch,offered:game.actions.map(a=>a.id)};
      }
    }
  }
  if(options.allowOpening===false)return null;
  const nearby=game.world.entities.filter(d=>d!==e&&d.zone===e.zone&&['hinge','curtain','slider'].includes(d.kind)&&
    game.objects[d.id].current<.05&&dist(d.position,e.position)<2.6).sort((a,b)=>dist(a.position,e.position)-dist(b.position,e.position));
  const opened=[];
  for(const d of nearby.slice(0,8)) {
    const starting=reach(game,d,{allowOpening:false});
    if(!starting||!starting.offered.includes('open'))continue;
    if(!game.act('open').ok)continue;
    wait(game,1.35);
    if(game.objects[d.id].current<.96)continue;
    opened.push(d.id);
    const candidate=reach(game,e,{allowOpening:false});
    if(candidate)return {...candidate,opened};
  }
  return null;
}
export function reachableInventory(game){
  const rows=[];
  for(const e of game.world.entities){
    game.reset();
    const pose=reach(game,e);
    rows.push({id:e.id,pose});
  }
  game.reset();
  return rows;
}
