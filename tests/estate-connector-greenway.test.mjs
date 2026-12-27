import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildWorld} from '../src/world/index.ts';
import {CONNECTOR_GREENWAY as PLAN} from '../src/world/estate-details/connector.ts';
import {SceneIndex,HEIGHT,RADIUS,STEP} from '../src/game/scene.ts';
import {Walker} from '../src/game/player.ts';
import {defaults} from '../src/contract.ts';
import {assembleResidence} from '../src/render.ts';

const prefix='connector.greenway.';
const close=(a,b,label,tol=1e-6)=>assert.ok(Math.abs(a-b)<=tol,label+': '+a+' != '+b);
const bounds=p=>({min:p.position.map((v,i)=>v-p.size[i]/2),max:p.position.map((v,i)=>v+p.size[i]/2)});
const footprint=p=>{const b=bounds(p);return [b.min[0],b.max[0],b.min[2],b.max[2]];};
const overlap=(a,b)=>[0,1,2].every(i=>Math.min(a.max[i],b.max[i])-Math.max(a.min[i],b.min[i])>1e-6);
const inside=(r,b)=>r[0]>=b[0]-1e-6&&r[1]<=b[1]+1e-6&&r[2]>=b[2]-1e-6&&r[3]<=b[3]+1e-6;
const added=w=>w.pieces.filter(p=>p.id.startsWith(prefix));
const rectEq=(p,r)=>footprint(p).forEach((v,i)=>close(v,r[i],p.id+' footprint '+i));

test('Measured connector vacancy has a grounded public greenway, not a fabricated playable house or road obstruction',()=>{
 const w=buildWorld(),pieces=added(w),old=w.pieces.filter(p=>!p.id.startsWith(prefix)),get=id=>pieces.find(p=>p.id===prefix+id);
 assert.equal(pieces.length,31);assert.equal(pieces.filter(p=>p.collider).length,15);
 assert.equal(new Set(w.pieces.map(p=>p.id)).size,w.pieces.length);
 assert.deepEqual(added(buildWorld()),pieces,'connector generation is not deterministic');
 assert.ok(!w.entities.some(e=>e.id.startsWith(prefix)||e.pieces?.some(id=>id.startsWith(prefix))),'static greenway masquerades as interactive property');
 const lawn=w.pieces.find(p=>p.id==='A1.EXT_STREET.distant-lawn.004'),northLawn=w.pieces.find(p=>p.id==='A1.EXT_STREET.distant-lawn.003'),sidewalk=w.pieces.find(p=>p.id==='A1.EXT_STREET.opposite-pavement.001');
 assert.ok(lawn&&northLawn&&sidewalk);
 close(bounds(lawn).max[1],-.079,'actual south lawn');
 close(bounds(northLawn).max[1],-.079,'actual north lawn');
 assert.deepEqual(PLAN.path,[24.8,27,27,62]);assert.deepEqual(PLAN.turningPad,[24,28.5,62,64]);assert.deepEqual(PLAN.northBed,[31.65,33.75,9.5,14.5]);
 const walk=get('walk');assert.ok(walk);rectEq(walk,PLAN.path);
 assert.equal(walk.surface,'stone');assert.equal(walk.collider,true);
 close(bounds(walk).min[1],bounds(lawn).max[1],'path is seated on actual lawn');
 close(bounds(walk).max[1],.015,'path top');
 close(footprint(walk)[2],footprint(sidewalk)[3],'continuous path/sidewalk plan edge');
 close(bounds(sidewalk).max[1],.106,'actual sidewalk elevation');
 assert.ok(Math.abs(bounds(sidewalk).max[1]-bounds(walk).max[1])<STEP);
 assert.equal(PLAN.restPads.length,4);assert.equal(PLAN.beds.length,4);
 for(const [id,r] of [['walk',PLAN.path],...PLAN.restPads.map((r,i)=>['rest.'+i,r]),['turn',PLAN.turningPad]]){
  const p=get(id);assert.ok(p?.collider);rectEq(p,r);assert.equal(p.surface,'stone');
  close(bounds(p).min[1],PLAN.ground,p.id+' base');close(bounds(p).max[1],PLAN.pathTop,p.id+' top');
 }
 for(const [id,r] of [...PLAN.beds.map((r,i)=>['bed.'+i,r]),['north.bed',PLAN.northBed]]){
  const bed=get(id);assert.ok(bed?.collider);rectEq(bed,r);close(bounds(bed).min[1],PLAN.ground,bed.id+' base');close(bounds(bed).max[1],.31,bed.id+' top');
  const soil=get(id==='north.bed'?'north.soil':id.replace('bed.','soil.'));assert.ok(soil&&!soil.collider);
  assert.ok(inside(footprint(soil),r));close(bounds(soil).min[1],bounds(bed).max[1],soil.id+' supported');close(bounds(soil).max[1],.33,soil.id+' top');
 }
 assert.equal(pieces.filter(p=>p.id.startsWith(prefix+'tree.trunk.')).length,3);
 for(const i of [0,2,3]){
  const trunk=get('tree.trunk.'+i),crown=get('tree.crown.'+i),soil=get('soil.'+i);
  assert.ok(trunk&&crown&&soil);assert.equal(trunk.shape,'cylinder');assert.equal(crown.shape,'mesh');
  assert.ok(inside(footprint(trunk),footprint(soil)));close(bounds(trunk).min[1],bounds(soil).max[1],trunk.id+' root');
  assert.ok(bounds(crown).min[1]<bounds(trunk).max[1]&&bounds(crown).max[1]>bounds(trunk).max[1],crown.id+' crown must meet trunk');
 }
 for(const i of [0,1]){
  const seat=get('bench.seat.'+i),back=get('bench.back.'+i),legs=get('bench.legs.'+i);
  const pad=get('rest.'+(i===0?0:3));assert.ok(seat?.collider&&back?.collider&&legs&&pad);
  for(const p of [seat,back,legs])assert.ok(inside(footprint(p),footprint(pad)),p.id+' spills off rest pad');
  close(bounds(legs).min[1],bounds(pad).max[1],legs.id+' grounded');
  close(bounds(legs).max[1],bounds(seat).min[1],legs.id+' meets seat');
 }
 let pairs=0,colliderPairs=0;
 for(const p of pieces){
  assert.equal(p.zone,'EXT_STREET');assert.equal(p.role,'STATIC_STRUCTURE');assert.ok(w.palette[p.material],p.id+' unknown material');
  assert.ok(p.size.every(v=>Number.isFinite(v)&&v>0)&&p.position.every(Number.isFinite),p.id+' invalid native geometry');
  assert.ok(inside(footprint(p),p.id.startsWith(prefix+'north.')?PLAN.northBed:PLAN.envelope),p.id+' escaped bounded connector infill');
  if(p.shape==='mesh')assert.ok(p.vertices?.length&&p.faces?.length&&!p.collider,p.id+' invalid or fictitious colliding mesh');
  const b=bounds(p);
  for(const q of old){assert.ok(!overlap(b,bounds(q)),p.id+' intersects prior piece '+q.id);pairs++;if(q.collider)colliderPairs++;}
 }
 // Use independent totals from the complete world (not the loop's filtered
 // old array): the fixed 31-piece/15-collider greenway must still be compared
 // against EVERY non-greenway native piece, including render-only geometry.
 // Counting collider pairs separately also prevents excluding solid obstacles
 // when new house details increase the world geometry count.
 const priorPieces=w.pieces.length-31,priorColliders=w.pieces.filter(p=>p.collider).length-15;
 assert.equal(old.length,priorPieces,'native comparison partition omitted a piece');
 assert.equal(pairs,31*priorPieces,'all new/original native AABB pairs must be checked');
 assert.equal(colliderPairs,31*priorColliders,'all new/original active collider pairs must be checked');
});

test('Native Walker traverses actual sidewalk to greenway turning pad; five beds block and north sides remain passable',()=>{
 const w=buildWorld(),scene=new SceneIndex(w,{}),walker=new Walker(scene,()=>{});
 assert.ok(walker.warp([25.9,.106,25.7],Math.PI,0,0),'actual sidewalk start unavailable');
 close(walker.player.position[1],.106,'sidewalk foot');
 let ticks=0;
 for(;ticks<1400&&walker.player.position[2]<63;ticks++){
  const before=walker.player.position.slice();
  walker.tick({forward:1},1/60,defaults,'clear');
  const p=walker.player.position;
  assert.ok(walker.player.grounded,'lost ground at '+p);
  assert.equal(scene.blocked(p,HEIGHT,RADIUS),undefined,'walker penetrated obstacle '+p);
  assert.ok(scene.portableSafe(p),'left actual site bounds '+p);
  close(p[0],25.9,'centreline x');
  assert.ok(p[2]>=before[2]-1e-9,'reversed along path');
  assert.ok(Math.abs(p[1]-before[1])<=STEP+.006,'illegal vertical step');
 }
 assert.ok(ticks<1400&&walker.player.position[2]>=63,'native sidewalk/path connection or turning pad blocked');
 close(walker.player.position[1],.015,'turning pad foot');
 for(const r of [...PLAN.beds,PLAN.northBed]){
  const p=[(r[0]+r[1])/2,0,(r[2]+r[3])/2];
  assert.ok(scene.blocked(p,HEIGHT,RADIUS)?.piece.id.startsWith(prefix),'raised bed must remain physical');
  close(scene.support(p,RADIUS,undefined,STEP,true).y,0,'must not step onto over-height bed');
 }
 for(const x of [31.1,34.35])for(let i=0;i<=30;i++){
  const p=[x,0,9+i*.2];
  assert.equal(scene.blocked(p,HEIGHT,RADIUS),undefined,'north privacy bed obstructs side route '+p);
 }
});

test('The actual connector geometry is statically batched into 21 fixed draws and 1668 triangles',()=>{
 const w=buildWorld(),pieces=added(w),scene=new T.Scene();
 const materials=Object.fromEntries([...new Set(pieces.map(p=>p.material))].map(id=>[id,new T.MeshStandardMaterial({color:w.palette[id]?.color??'#ccc'})]));
 const native=assembleResidence(scene,{...w,pieces,entities:[]},materials,()=>{throw Error('Unexpected dynamic mesh');},new Set());
 try{
  assert.equal(native.stats.submitted,31);assert.equal(native.stats.draws,21);assert.equal(native.stats.fixedDraws,21);
  assert.equal(native.stats.moving,0);assert.equal(native.stats.rigidDraws,0);assert.equal(native.stats.separateDraws,0);
  let meshes=0,triangles=0;
  scene.traverse(m=>{if(m instanceof T.Mesh){meshes++;triangles+=(m.geometry.index?.count??m.geometry.getAttribute('position').count)/3;}});
  assert.equal(meshes,21);assert.equal(triangles,1668);
  const camera=new T.PerspectiveCamera();
  camera.position.set(25.907561661,1.65,21.628329117);
  native.update({},camera,'low');assert.equal(native.stats.movingDistanceHidden,0);
  camera.position.set(100,1.65,60);native.update({},camera,'high');assert.equal(native.stats.movingDistanceHidden,0);
 }finally{
  // assembleResidence owns only its tint cache; the renderer owner disposes live scene geometries.
  const disposal=new Map();
  scene.traverse(m=>{if(m instanceof T.Mesh){assert.ok(!disposal.has(m.geometry));disposal.set(m.geometry,0);m.geometry.addEventListener('dispose',()=>disposal.set(m.geometry,disposal.get(m.geometry)+1));}});
  assert.equal(disposal.size,21);
  native.dispose();
  assert.equal(scene.children.length,21);
  assert.ok([...disposal.values()].every(n=>n===0));
  scene.traverse(m=>{if(m instanceof T.Mesh)m.geometry.dispose();});
  assert.ok([...disposal.values()].every(n=>n===1),'owner must dispose every scoped geometry exactly once');
  for(const m of Object.values(materials))m.dispose();
  scene.clear();
 }
});
