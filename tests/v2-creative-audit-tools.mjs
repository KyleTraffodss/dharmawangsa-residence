import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {strict as assert} from 'node:assert';
import {buildWorld} from '../src/world/index.ts';
import {makeGame} from '../src/game/index.ts';
import {reach} from './qa/probes.mjs';
import {wait,aim} from './qa/play.mjs';

export const office='L2_OFFICE.int.guest.near', dining='GF_DINING.int.end.1', table='L2_LOUNGE.int.lowTable';
export const mainKey='dharmawangsa-residence.main.v1',backupKey='dharmawangsa-residence.backup.v1';
export const raw=readFileSync(new URL('./v2-creative-audit-legacy.json',import.meta.url),'utf8');
export const sha=v=>createHash('sha256').update(v).digest('hex');
export const wrap=n=>Math.atan2(Math.sin(n),Math.cos(n));
export const add=(a,b)=>a.map((v,i)=>v+b[i]);
export const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const dist=(a,b)=>Math.hypot(...sub(a,b));
export const yaw=([x,y,z],a)=>[Math.cos(a)*x+Math.sin(a)*z,y,-Math.sin(a)*x+Math.cos(a)*z];
export const transform=(p,from,to,theta)=>add(to,yaw(sub(p,from),theta));
export const close=(v,w,msg='position mismatch',epsilon=.0002)=>
  assert.ok(Array.isArray(v)&&dist(v,w)<epsilon,msg+' '+JSON.stringify(v)+' vs '+JSON.stringify(w));
export const active=(g,id)=>g.scene.point(g.scene.byId.get(id));
export const snapshot=g=>{const s=g.snapshot();delete s.savedAt;return s;};
export const confirmed=(r,what)=>{assert.ok(r?.ok,what+': '+JSON.stringify(r));return r;};
export async function session(t,creative=true,w=buildWorld()){
  const g=makeGame(w,undefined,{creative});
  t?.after(()=>g.dispose());
  await g.ready;
  assert.equal(!!g.creative,creative,'Wrong controller mode');
  return g;
}
export function stage(g,id=office){
  const e=g.scene.byId.get(id);assert.ok(e,'Missing authored item '+id);
  const p=reach(g,e);assert.ok(p,'No legal ray to '+id);
  assert.equal(g.target?.id,id);
  return e;
}
export function begin(g,id=office){
  const e=stage(g,id);
  assert.ok(g.actions.some(a=>a.id==='edit'),'edit not offered for '+id);
  confirmed(g.act('edit'),'edit '+id);
  assert.equal(g.creative.selected?.id,id);
  return e;
}
export function shift(g,x,z){
  const steps=Math.max(1,Math.ceil(Math.hypot(x,z)/.12));
  for(let i=0;i<steps;i++)g.creative.nudge(x/steps,z/steps);
}
export function propose(g,id=office){
  const e=begin(g,id);
  const [x,z]=id===office?[-.65,-.68]:id===dining?[.74,-.42]:[.42,-.32];
  shift(g,x,z);
  g.creative.rotate(Math.PI/4);
  if(id===office)g.creative.recolor(2);
  assert.ok(g.creative.valid,'No valid test proposal for '+id+': '+g.creative.reason);
  const state=structuredClone(g.renderObjects[id]);
  assert.ok(state?.position&&state?.rotation,'Missing render proposal '+id);
  assert.ok(dist(state.position,e.position)>.35,'Proposal barely moved');
  assert.ok(Math.abs(wrap(state.rotation[1]))>.15,'Proposal not rotated');
  assert.ok(Math.abs(state.position[1]-e.position[1])<.08,'Floor changed');
  return {e,state};
}
export function commit(g,id=office){
  const p=propose(g,id);
  confirmed(g.act('place'),'place '+id);
  assert.ok(!g.creative.selected,'Selection not released');
  close(active(g,id),p.state.position,'Committed anchor');
  return p;
}
export function checkPrior(g){
  const source=JSON.parse(raw);
  assert.equal(g.held?.id,source.held);
  close(g.player.position,source.player.position);
  assert.deepEqual(g.environment,source.environment);
  assert.deepEqual(g.settings,source.settings);
  const now=g.snapshot();
  assert.equal(now.version,1);
  assert.equal(now.mode,undefined);
  for(const [id,object] of Object.entries(source.objects)){
    const state=now.objects[id];
    assert.ok(state,'Lost v1 object '+id);
    for(const [key,value] of Object.entries(object)){
      if(Array.isArray(value))close(state[key],value,'v1 '+id+'.'+key);
      else assert.deepEqual(state[key],value,'v1 '+id+'.'+key);
    }
  }
}
export function focus(g,e){
  aim(g,g.scene.point(e));wait(g,.06);
  assert.equal(g.target?.id,e.id,'Cannot aim after moving '+e.id+' hit '+g.target?.id);
}
export function geometryHash(g){
  return sha(JSON.stringify({
    pieces:g.world.pieces.map(p=>[p.id,p.position,p.rotation,p.material,p.size]),
    entities:g.world.entities,palette:g.world.palette
  }));
}
