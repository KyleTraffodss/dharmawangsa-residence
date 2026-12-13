// Re-run: node --experimental-strip-types art/interior/verify.mjs
// Checks authored pieces in the same registry, physics and interaction code
// as the game. Probe cameras use validated standing positions, NOT a claim
// of an uninterrupted player walk or GPU rendering.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { strict as assert } from 'node:assert';
import { resolve } from 'node:path';
import { buildWorld } from '../../src/world/index.ts';
import { makeGame } from '../../src/game/index.ts';
import { analyzeGLB } from '../../tests/qa/glb.mjs';
import { reach } from '../../tests/qa/probes.mjs';
import { wait } from '../../tests/qa/play.mjs';
import { Box, dist, pieceOwners } from '../../src/game/geometry.ts';

const root=fileURLToPath(new URL('../../',import.meta.url));
const input=(name)=>readFileSync(resolve(root,name));
const emit=(name,body)=>writeFileSync(resolve(root,'docs/interior',name),JSON.stringify(body,null,2)+'\n');
const kit=JSON.parse(input('art/interior/kit.json'));
const master=JSON.parse(input('docs/interior/kit-audit.json'));
const bytes=input('public/assets/interior/furniture.glb');
const glb=analyzeGLB(bytes);
const chunks=Object.values(kit).flat();
assert.equal(glb.sceneTriangles,master.triangles);
for(const field of ['normals','uv0','uv1','material','instances','primitives'])assert.equal(glb[field],chunks.length,field+' mesh count');
for(const item of chunks)for(const [v,f] of [[item.v,item.f],[item.lv,item.lf]]){
  assert.equal(v.length%3,0);
  assert.equal(f.length%3,0);
  assert(v.every(Number.isFinite));
  assert(f.every(j=>Number.isInteger(j)&&j>=0&&j<v.length/3));
}
// Validate local GLB bounds vs runtime quantized triangles, not only counts.
const spec=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString('utf8'));
const parents=spec.nodes.filter(n=>n.extras?.assetId);
assert.equal(parents.length,master.designs);
let maxError=0;
for(const node of parents){
  const key=node.extras.assetId.slice(4);
  const materials=kit[key];
  assert.equal(node.children.length,materials.length,key);
  for(const i of node.children){
    const child=spec.nodes[i],part=materials.find(m=>m.m===child.extras.slot);
    assert(part,child.name);
    const mesh=spec.meshes[child.mesh].primitives[0],pos=spec.accessors[mesh.attributes.POSITION];
    assert.equal(spec.accessors[mesh.indices].count,part.f.length);
    assert.equal(spec.materials[mesh.material].name,part.m);
    for(let a=0;a<3;a++){
      const coords=part.v.filter((_,i)=>i%3===a);
      maxError=Math.max(maxError,Math.abs((part.c[a]+Math.min(...coords))/1e5-pos.min[a]),Math.abs((part.c[a]+Math.max(...coords))/1e5-pos.max[a]));
    }
  }
}
assert(maxError<.000011,'glTF coordinates or scale mismatch: '+maxError);
assert.equal(parents.find(n=>n.name==='wardrobeFrame')?.extras.pivot,'hinge-left');
const assets={...glb,masters:parents.length,materials:spec.materials.length,canvasProxyTriangles:chunks.reduce((n,x)=>n+x.lf.length/3,0),maxBoundErrorMetres:maxError};
emit('glb-equivalence.json',assets);
console.log('GLB check',assets);
const w=buildWorld(), g=makeGame(w);await g.ready;
const own=(item)=>item.id.includes('.int.');
const entities=w.entities.filter(own),pieces=w.pieces.filter(own);
const byId=new Map(w.pieces.map(p=>[p.id,p]));
const owners=pieceOwners(w);
const zones={};const issues=[];
for(const e of entities){
  const row=zones[e.zone]??={functional:0,inspect:0,solids:0,pieces:0,assets:0,reach:0,motions:0,seats:0,carry:0};
  ++row[e.kind==='inspect'?'inspect':'functional'];
  if(e.kind==='carry')++row.carry;
  assert(e.pieces?.length);
  for(const id of e.pieces)assert(owners.get(id)?.id===e.id&&byId.has(id),'missing/ambiguous '+id);
}
for(const p of pieces){
  const row=zones[p.zone];
  ++row.pieces;
  if(p.collider)++row.solids;
  if(p.vertices)++row.assets;
  assert(w.palette[p.material],'material '+p.material);
  assert(p.position.every(Number.isFinite)&&p.size.every(x=>Number.isFinite(x)&&x>0));
  if(p.role!=='STATIC_STRUCTURE')assert(owners.has(p.id));
}
for(const z of w.zones)if(zones[z.id]){
  const foot=g.walker.safe(z.anchor);assert(foot&&dist(foot,z.anchor)<.051,'anchor blocked '+z.id);
}
const itemStatus=[];
const check=(good,e,what)=>{if(!good)issues.push({id:e.id,issue:what});};
for(const e of entities){
  g.reset();
  const r=reach(g,e),row=zones[e.zone];
  if(!r){issues.push({id:e.id,issue:'outside free aiming space'});continue;}
  ++row.reach;
  const status={id:e.id,feet:r.feet,aim:r.look,opened:r.opened,actions:r.offered};
  itemStatus.push(status);
  check(g.target===e,e,'wrong target');
  if(e.kind==='seat'||e.kind==='lie'){
    const a=e.kind==='lie'?'lie':'sit';
    const success=g.act(a).ok&&g.walker.seat===e;
    check(success,e,a+' did not enter');
    check(!g.scene.blocked(g.eye,.017,.027),e,'eye inside solid');
    check(g.act('stand').ok&&!g.scene.blocked(g.player.position),e,'stand failed');
    if(success)++row.seats;
  }
  if(e.travel||e.kind==='hinge'){
    const verb=r.offered.find(a=>['open','close','move','adjust'].includes(a));
    const initial=g.objects[e.id].current;
    const before=g.scene.boxes.get(e.id).map(b=>[...b.center,...b.angles]);
    const response=verb&&g.act(verb);
    wait(g,1.65);
    const after=g.scene.boxes.get(e.id).map(b=>[...b.center,...b.angles]);
    const moved=!!response?.ok&&Math.abs(g.objects[e.id].current-initial)>.985&&JSON.stringify(before)!==JSON.stringify(after);
    if(!moved){
      const blockers=g.drainEvents().filter(ev=>ev.verb==='obstructed');
      issues.push({id:e.id,issue:'motion incomplete from probe',verb,result:response?.message,blockers});
    }else ++row.motions;
    status.motion={verb,from:initial,to:g.objects[e.id].current};
    if(e.effect==='table'){
      const attached=['flowers','journal','cup','remote'].map(k=>w.entities.find(item=>item.id===e.zone+'.int.'+k));
      for(const a of attached){
        check(g.objects[a.id].attachedTo===e.id,e,'disconnected '+a.id);
        const pos=a.position.map((v,i)=>v+e.travel[i]);
        check(dist(g.objects[a.id].position,pos)<.0001,e,'prop drift '+a.id);
      }
    }
  }
}
g.dispose();
const report={method:'Isolated legal poses and engine interaction rays; not an uninterrupted playthrough or device benchmark.',pieces:pieces.length,entities:entities.length,targeted:itemStatus.length,families:new Set(entities.map(e=>e.family).filter(Boolean)).size,zones,issues};
emit('room-fit.json',report);emit('reach-poses.json',itemStatus);
console.log(JSON.stringify(report,null,2));
if(issues.length)process.exitCode=1;
