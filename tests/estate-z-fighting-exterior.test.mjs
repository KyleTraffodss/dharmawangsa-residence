import test from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {SceneIndex, HEIGHT, RADIUS, STEP} from '../src/game/scene.ts';
import {Residence} from '../src/game/index.ts';
const eps=1e-6;
const close=(a,b)=>Math.abs(a-b)<eps;
const rect=p=>[p.position[0]-p.size[0]/2,p.position[0]+p.size[0]/2,p.position[2]-p.size[2]/2,p.position[2]+p.size[2]/2];
const bounds=p=>[p.position.map((v,k)=>v-p.size[k]/2),p.position.map((v,k)=>v+p.size[k]/2)];
const area=(a,b)=>Math.max(0,Math.min(a[1],b[1])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[2],b[2]));
function faces(p){
 if(p.rotation?.some(v=>Math.abs(v)>1e-7))return [];
 if(p.shape==='mesh'){
  return p.faces.flatMap(indices=>{
   const vs=indices.map(i=>p.vertices[i].map((v,k)=>v+p.position[k]));if(vs.length<3)return [];
   const a=vs[1].map((v,k)=>v-vs[0][k]),b=vs[2].map((v,k)=>v-vs[0][k]),n=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
   const axis=n.findIndex((v,k)=>Math.abs(v)>eps&&n.every((q,i)=>i===k||Math.abs(q)<eps));if(axis<0||vs.some(v=>!close(v[axis],vs[0][axis])))return [];
   const ij=[0,1,2].filter(k=>k!==axis);
   return [{piece:p,axis,dir:Math.sign(n[axis]),plane:vs[0][axis],r:ij.flatMap(k=>[Math.min(...vs.map(v=>v[k])),Math.max(...vs.map(v=>v[k]))])}];
  });
 }
 if(p.shape&&p.shape!=='box')return [];
 const [lo,hi]=bounds(p);
 return [0,1,2].flatMap(axis=>[-1,1].map(dir=>({piece:p,axis,dir,plane:(dir===1?hi:lo)[axis],r:[0,1,2].filter(k=>k!==axis).flatMap(k=>[lo[k],hi[k]])})));
}
const topFaces=p=>faces(p).filter(f=>f.axis===1&&f.dir===1);
const pairOverlaps=(a,b,tol=.00201)=>a.flatMap(p=>b.flatMap(q=>p.axis===q.axis&&p.dir===q.dir&&Math.abs(p.plane-q.plane)<=tol&&area(p.r,q.r)>eps?[{p,q,area:area(p.r,q.r)}]:[]));
function cover(rects,target){
 const clip=(r,axis)=>[Math.max(r[axis],target[axis]),Math.min(r[axis+1],target[axis+1])].filter(v=>v>target[axis]+eps&&v<target[axis+1]-eps);
 const cuts=axis=>[...new Set([target[axis],target[axis+1],...rects.flatMap(r=>clip(r,axis))].map(v=>+v.toFixed(7)))].sort((a,b)=>a-b);
 const x=cuts(0),z=cuts(2);
 for(let i=1;i<x.length;i++)for(let j=1;j<z.length;j++)if(!rects.some(r=>x[i-1]>=r[0]-eps&&x[i]<=r[1]+eps&&z[j-1]>=r[2]-eps&&z[j]<=r[3]+eps))return false;
 return true;
}
test('Actual original perimeter and timber deck top surfaces meet the differently textured indoor and garage slab edges with no overlap',()=>{
 const w=buildWorld(),walk=w.pieces.filter(p=>p.id.includes('.perimeter-walk.')),deck=w.pieces.filter(p=>p.id.includes('.timber-deck.')),floors=w.pieces.filter(p=>/^A1\.(GF_LIVING\.travertine|GF_DINING\.travertine|GF_KITCHEN\.kitchen|GF_SERVICE\.service|EXT_CARPORT\.garage)\./.test(p.id));
 assert.equal(walk.length,4);assert.equal(deck.length,4);assert.equal(floors.length,5);
 assert.deepEqual(pairOverlaps(walk.flatMap(topFaces),floors.flatMap(topFaces)).map(p=>[p.p.piece.id,p.q.piece.id,p.area]),[]);
 assert.deepEqual(pairOverlaps(deck.flatMap(topFaces),floors.flatMap(topFaces)).map(p=>[p.p.piece.id,p.q.piece.id,p.area]),[]);
 for(const p of [...walk,...deck]){assert.ok(p.collider);assert.ok(cover([...topFaces(p),...floors.flatMap(topFaces)].map(f=>f.r),rect(p)),p.id+' uncovered render top');}
 assert.equal(walk.flatMap(topFaces).length,4);
});
test('Both actual swimming apertures have exactly tiled inward surfaces, no competing grass or deck faces, and all masked dry top surfaces remain covered',()=>{
 const w=buildWorld();
 for(const [variant,basin,grounds,finish] of [
  ['private',[-11,-1.8,10,14.3],w.pieces.filter(p=>/^A1\.EXT_(GARDEN\.grass|POOL\.timber-deck)\./.test(p.id)),w.pieces.filter(p=>/^A1\.EXT_POOL\.(pool-wall|pool-lip)\./.test(p.id))],
  ['communal',[87.1,94.4,15.1,27.4],w.pieces.filter(p=>/^estate\.(base|common)\.|^facility\.pool\.deck\./.test(p.id)),w.pieces.filter(p=>/^facility\.pool\.(wall|coping)\./.test(p.id))],
 ]){
  const [x1,x2,z1,z2]=basin;
  for(const [axis,dir,plane,lo,hi] of [[0,1,x1,z1,z2],[0,-1,x2,z1,z2],[2,1,z1,x1,x2],[2,-1,z2,x1,x2]]){
   const isInward=f=>f.axis===axis&&f.dir===dir&&close(f.plane,plane);
   const exposed=f=>{const r=axis===0?[f.r[2],f.r[3]]:[f.r[0],f.r[1]];return Math.min(r[1],hi)-Math.max(r[0],lo)>eps;};
   assert.ok(finish.flatMap(faces).some(f=>isInward(f)&&exposed(f)),variant+' missing proper tile/coping face');
   assert.deepEqual(grounds.flatMap(faces).filter(f=>isInward(f)&&exposed(f)).map(f=>f.piece.id),[],variant+' duplicate grass/deck water-facing plane');
  }
  const top=grounds.flatMap(topFaces),finishTop=finish.flatMap(topFaces);
  assert.deepEqual(pairOverlaps(top,finishTop,eps).map(p=>[p.p.piece.id,p.q.piece.id,p.area]),[],variant+' duplicate upward grass/top tile');
  const covering=variant==='private'?w.pieces.filter(p=>p.id==='A1.GF_LIVING.travertine.001').flatMap(topFaces):grounds.filter(p=>p.id.startsWith('facility.pool.deck.')).flatMap(topFaces);
  for(const p of grounds)assert.ok(cover([...topFaces(p),...covering].map(f=>f.r),rect(p)),p.id+' dry top mask not covered by authored slab');
 }
});
test('Legacy villa actual stone window sill faces project above the masonry top instead of coplanar competing materials',()=>{
 const w=buildWorld();let sills=0;
 for(let i=1;i<=10;i++){
  const stem='legacyvilla.'+String(i).padStart(2,'0')+'.',pieces=w.pieces.filter(p=>p.id.startsWith(stem)),walls=pieces.filter(p=>p.material.startsWith('garden.neighbor.walls')).flatMap(topFaces),stones=pieces.filter(p=>p.material==='garden.neighbor.stone');
  const sillFaces=[];
  for(const p of stones){
   if(p.shape==='box'){const [lo,hi]=bounds(p),size=p.size;if(size[1]>.049&&size[1]<.091&&(close(size[0],.22)||close(size[2],.22))&&Math.max(size[0],size[2])>.4)sillFaces.push(...topFaces(p));}
   else for(let j=0;j<p.vertices.length;j+=8){
    const v=p.vertices.slice(j,j+8).map(q=>q.map((x,k)=>x+p.position[k])),lo=[0,1,2].map(k=>Math.min(...v.map(q=>q[k]))),hi=[0,1,2].map(k=>Math.max(...v.map(q=>q[k]))),size=hi.map((v,k)=>v-lo[k]);
    if(size[1]>.049&&size[1]<.091&&(close(size[0],.22)||close(size[2],.22))&&Math.max(size[0],size[2])>.4)sillFaces.push({piece:p,axis:1,dir:1,plane:hi[1],r:[lo[0],hi[0],lo[2],hi[2]]});
   }
  }
  assert.ok(sillFaces.length>=16,stem+' missing actual stone ledges');sills+=sillFaces.length;
  assert.deepEqual(pairOverlaps(sillFaces,walls).map(p=>[p.p.piece.id,p.q.piece.id,p.area]),[],stem+' competing coplanar ledge');
 }
 assert.ok(sills>=160);
});
test('Legacy reachable villas have physical sit/lie, actual safe exits, paired water fixtures, and functioning native appliance cycles',async()=>{
 const w=buildWorld(),game=new Residence(w);await game.ready;
 const legacy=game.world.entities.filter(e=>e.id.startsWith('legacyvilla.')),rest=legacy.filter(e=>e.kind==='seat'||e.kind==='lie');
 assert.equal(rest.filter(e=>e.kind==='seat').length,50);assert.equal(rest.filter(e=>e.kind==='lie').length,30);
 // Test the production SceneIndex ray target for each interactive assembly
 // from at least one real, grounded capsule-clear point inside its own room.
 const functional=legacy.filter(e=>['seat','lie','water','appliance'].includes(e.kind));
 assert.equal(functional.length,140);
 for(const e of functional){
  const zone=game.world.zones.find(z=>z.id===e.zone);assert.ok(zone,e.id+' invalid room');
  const targets=[e.position,...e.pieces.map(id=>game.world.pieces.find(p=>p.id===id)?.position).filter(Boolean)],candidates=e.exit?[e.exit]:[];
  for(const radius of [.65,.9,1.15,1.4,1.65,1.9])for(let j=0;j<18;j++){
   const a=2*Math.PI*j/18,p=[e.position[0]+radius*Math.cos(a),zone.floor,e.position[2]+radius*Math.sin(a)];
   if(p[0]<zone.min[0]+.15||p[0]>zone.max[0]-.15||p[2]<zone.min[2]+.15||p[2]>zone.max[2]-.15||game.scene.blocked(p,HEIGHT,RADIUS)||Math.abs(game.scene.support(p,RADIUS,undefined,STEP,true).y-zone.floor)>.035)continue;candidates.push(p);
  }
  assert.ok(candidates.some(p=>targets.some(aim=>{
   const eye=[p[0],p[1]+1.65,p[2]],d=aim.map((v,k)=>v-eye[k]),l=Math.hypot(...d);
   return l<2.75&&l>.01&&game.scene.target(eye,d.map(v=>v/l))?.id===e.id;
  })),e.id+' no actual reachable ray target');
 }
 for(const e of rest){
  assert.ok(e.pieces.length>=2&&e.anchor&&e.exit,e.id+' incomplete real rest geometry');
  assert.ok(!game.scene.blocked(e.exit,HEIGHT,RADIUS),e.id+' unsafe standing exit');
  assert.ok(Math.abs(game.scene.support(e.exit,RADIUS,undefined,STEP,true).y-e.exit[1])<.035,e.id+' unsupported exit');
  assert.ok(game.walker.warp(e.exit,0,0,0),e.id+' cannot approach');
  const eye=game.walker.eye,delta=e.position.map((v,k)=>v-eye[k]),length=Math.hypot(...delta);
  assert.ok(length<2.75&&game.scene.visible(eye,e.position,e),e.id+' no actual visible interaction from exit');
  assert.ok(game.household.act(e,e.kind==='lie'?'lie':'sit',game.environment).ok);
  assert.equal(game.player.mode,e.kind==='lie'?'lying':'seated');assert.equal(game.walker.seat?.id,e.id);
  assert.ok(game.walker.stand(),e.id+' failed stand');assert.equal(game.player.mode,'walk');
 }
 const taps=legacy.filter(e=>e.effect==='tap'),sinks=legacy.filter(e=>e.effect==='sink'),cooktops=legacy.filter(e=>e.effect==='cooktop'),toilets=legacy.filter(e=>e.effect==='flush');
 assert.equal(taps.length,20);assert.equal(sinks.length,20);assert.equal(cooktops.length,10);assert.equal(toilets.length,10);
 for(const tap of taps){
  const sink=sinks.find(s=>s.zone===tap.zone);assert.ok(sink&&sink.pieces.length>=5&&tap.pieces.length===2,tap.id+' missing actual hollow paired basin');
  assert.ok(game.household.act(tap,'toggle',game.environment).ok);
  for(let j=0;j<10;j++)game.household.tick(.1,game.environment);
  const fill=game.objects[sink.id].fill;assert.ok(fill>.01,tap.id+' sink does not fill');
  assert.ok(game.household.act(tap,'toggle',game.environment).ok);
  assert.ok(game.household.act(sink,'open',game.environment).ok);
  for(let j=0;j<10;j++)game.household.tick(.1,game.environment);
  assert.ok(game.objects[sink.id].fill<fill,tap.id+' drain did not empty');
 }
 for(const e of cooktops){assert.ok(game.household.act(e,'start',game.environment).ok);assert.ok(game.objects[e.id].timer>0);assert.ok(game.household.act(e,'stop',game.environment).ok);}
 for(const e of toilets){assert.ok(game.household.act(e,'flush',game.environment).ok);assert.ok(game.objects[e.id].timer>0);}
 game.dispose?.();
});
