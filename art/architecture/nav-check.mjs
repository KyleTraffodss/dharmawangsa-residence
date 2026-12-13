// Run with Node 24. Checks wall and portal topology independently from room dressing.
// The walker and scene index here are the game's, not a second physics implementation.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { buildArchitecture } from '../../src/world/architecture.ts';
import { defaults } from '../../src/contract.ts';
import { SceneIndex } from '../../src/game/scene.ts';
import { Walker } from '../../src/game/player.ts';
const full=process.argv.includes('--furnished');
const shell={pieces:[],entities:[],stairs:[],zones:[],palette:{}};
buildArchitecture(shell);
const w=full?(await import('../../src/world/index.ts')).buildWorld():shell;
const result={furnished:full,pieces:w.pieces.length,colliders:w.pieces.filter(p=>p.collider).length,entities:w.entities.length,zones:w.zones.length,rows:[],issues:[]};
const fail=(message,details={})=>result.issues.push({message,...details});
const states={};
for(const e of w.entities)states[e.id]={current:e.initial??0,value:e.initial??0};
const sc=new SceneIndex(w,states);
const p=new Walker(sc,()=>{});
const set=(id,value)=>{
  const e=sc.byId.get(id);
  assert.ok(e,id);
  states[id].current=value;states[id].value=value;sc.update(e);
};
const fmt=x=>+x.toFixed(3);
const xyz=pos=>pos.map(fmt);
const row=(event,extra={})=>result.rows.push({event,...extra});
const pids=new Set(w.pieces.map(p=>p.id));
assert.equal(pids.size,w.pieces.length);
for(const piece of shell.pieces){
  if(!piece.size.every(n=>n>0&&Number.isFinite(n)))fail('Invalid extents',{id:piece.id});
  if(!piece.position.every(Number.isFinite))fail('Invalid position',{id:piece.id});
  if(piece.shape==='mesh'){
    for(const f of piece.faces){
      if(!f.every(i=>piece.vertices[i]))fail('Invalid index',{id:piece.id,f});
      const [a,b,c]=f.map(i=>piece.vertices[i]),normal=[0,1,2].map(k=>{
        const m=(k+1)%3,n=(k+2)%3;
        return (b[m]-a[m])*(c[n]-a[n])-(b[n]-a[n])*(c[m]-a[m]);
      });
      if(f.reduce((total,i)=>total+piece.vertices[i].reduce((s,n,j)=>s+n*normal[j],0),0)<1e-10)fail('Face normal is inward',{id:piece.id,f});
    }
  }
}
for(const e of shell.entities)for(const id of e.pieces)if(!pids.has(id))fail('Broken entity binding',{id,e:e.id});
for(const z of shell.zones){
  const safe=p.safe(z.anchor,0);
  if(!safe)fail('Unsafe anchor',{id:z.id,p:z.anchor,blocked:sc.blocked(z.anchor)?.piece.id});
  row('anchor',{id:z.id,safe:!!safe,point:safe&&xyz(safe)});
}
const aim=(id)=>{
  const actual=sc.target(p.eye,p.direction)?.id;
  row('aim',{id,actual,position:xyz(p.player.position)});
  if(actual!==id)fail('Aim mismatch',{id,actual,position:xyz(p.player.position)});
};
const move=(x,z,yExpected,expectWet=false)=>{
  const from=xyz(p.player.position),start=performance.now();
  let stalled=0;
  for(let i=0;i<1700;i++){
    const [a,h,b]=p.player.position,dx=x-a,dz=z-b,dist=Math.hypot(dx,dz);
    const speed=Math.min(1,dist*5);
    if(dist<.017)break;
    p.player.yaw=0;
    p.tick({right:dx/dist*speed,forward:-dz/dist*speed},1/60,defaults,'clear');
    if(Math.hypot(p.player.position[0]-a,p.player.position[2]-b)<1e-5)stalled++;else stalled=0;
    if(stalled>28)break;
  }
  for(let i=0;i<8;i++)p.tick({},1/60,defaults,'clear');
  const [a,h,b]=p.player.position;
  const ok=Math.hypot(a-x,b-z)<.081&&Math.abs(h-yExpected)<.12&&((p.player.mode==='swim')===expectWet);
  const stop=sc.blocked([a+(x-a)*.03,h,b+(z-b)*.03])?.piece.id;
  row('move',{from,to:[x,yExpected,z],actual:xyz(p.player.position),zone:sc.zoneAt(p.player.position)?.id,ok,t:fmt(performance.now()-start)});
  if(!ok)fail('Route stopped',{from,expected:[x,yExpected,z],actual:xyz(p.player.position),stop});
  return ok;
};
const reset=(x,y,z)=>{
  if(!p.warp([x,y,z],0,0,0)){
    fail('Could not start route',{x,y,z});return false;
  }return true;
};
const route=(points)=>{for(const step of points)if(!move(...step))return false;return true};
if(!full){
  aim('EXT_STREET-01');set('EXT_STREET-01',1);
  move(0,8.39,0);aim('GF_FOYER-01');
}
for(const e of shell.entities)if(['slider','hinge'].includes(e.kind))set(e.id,1);
const L=3.85;
if(reset(0,0,19))route([[0,4.36,0],[-5,4.36,0],[-5,6.9,0],[-6.7,6.9,0],[-6.7,9.06,0],[-6.7,12,-1.5,true],[-6.7,9.34,0]]);
if(reset(0,0,3))route([[0,5.76,0],[2.4,5.76,.117],[2.4,-1.24,L],[0,-1.24,L],[0,-3.77,L]]);
if(reset(2.4,L,-1.28))route([[5.5,-1.28,L],[5.5,1.67,L],[5.5,6.78,L],[7.3,6.78,L],[7.3,9.01,L]]);
if(reset(2.4,L,-1.28))route([[-5.04,-1.28,L]]);
if(reset(2.4,L,-1.28))route([[6,-1.28,L],[6,-3.56,L]]);
if(reset(2.4,L,-1.28))route([[9,-1.28,L]]);
if(reset(2.4,L,-1.28))route([[2.4,6.20,0],[0,6.2,0],[0,9.17,0]]);
if(reset(0,0,3))route([[0,-1.26,0],[5.5,-1.26,0],[5.5,-3.98,0]]);
if(reset(0,0,-1.32))route([[6,-1.32,0],[6,1.29,0],[8,1.29,0],[8,19,0]]);
if(reset(0,0,-1.25))route([[13.71,-1.25,0],[13.71,-3,0],[13,-9.1,0],[-13,-9.1,0],[-13,-4,0],[-10.6,-4,0]]);
if(reset(0,0,3))route([[0,-1.1,0],[-4.19,-1.1,0],[-2.6,-1.1,0],[-2.6,-3.3,0]]);
if(reset(-1.1,0,12.15))route([[-2.65,12.15,-.565,true],[-4.25,12.15,-1.5,true],[-1.1,12.15,0]]);
// Cross-pool recovery in every direction using real movement, not a warp.
for(const [x,z,dx,dz] of [[-7,12,-7,15],[-9,12,-11.62,12],[-4,12,-1.1,12],[-5,12,-5,9.3]]){
  if(reset(x,-1.5,z))move(dx,dz,0);
}
for(const e of shell.entities)if(['slider','hinge'].includes(e.kind))set(e.id,0);
for(const [x,y,z,dx,dz,expected] of [[0,0,18,0,-1,'EXT_STREET-01'],[0,0,8.3,0,-1,'GF_FOYER-01'],[-6.7,0,7,0,1,'GF_LIVING-08'],[7.3,L,7,0,1,'L2_MASTER-05'],[5.5,L,-1.2,0,1,'L2_MASTER-portal']]){
  if(!reset(x,y,z))continue;
  for(let i=0;i<100;i++)p.tick({right:dx,forward:-dz},1/60,defaults,'clear');
  const hit=sc.blocked([p.player.position[0]+dx*.06,p.player.position[1],p.player.position[2]+dz*.06]);
  row('closed',{expected,hit:hit?.entity?.id,position:xyz(p.player.position)});
  if(hit?.entity?.id!==expected)fail('Closed portal failed to stop capsule',{expected,hit:hit?.piece.id});
}
const report={...result,passes:result.rows.filter(r=>r.ok).length};
writeFileSync(new URL('../../docs/architecture/'+(full?'furnished-route':'shell-route')+'.json', import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,rows:result.rows.length},null,2));
process.exitCode=result.issues.length?1:0;
