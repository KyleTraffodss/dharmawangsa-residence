import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildWorld} from '../src/world/index.ts';
import {ESTATE_GREEN_SITES} from '../src/world/estate-green-layout.ts';
import {ESTATE_CONTEXT,CONTEXT_PLAYABLE_BOUNDS} from '../src/world/estate-context.ts';
import {setupEstateTrees} from '../src/art/visuals/estate-trees.ts';
import {setupEstateContext} from '../src/art/visuals/estate-context.ts';
import {planting} from '../src/art/visuals/planting.ts';
import {SceneIndex,HEIGHT,RADIUS,STEP} from '../src/game/scene.ts';
import {Walker} from '../src/game/player.ts';
import {defaults} from '../src/contract.ts';

const eps=1e-6;
const near=(a,b,label,tol=eps)=>assert.ok(Math.abs(a-b)<=tol,label+': '+a+' != '+b);
const rect=p=>[p.position[0]-p.size[0]/2,p.position[0]+p.size[0]/2,p.position[2]-p.size[2]/2,p.position[2]+p.size[2]/2];
const overlap=(a,b)=>Math.min(a[1],b[1])-Math.max(a[0],b[0])>eps&&Math.min(a[3],b[3])-Math.max(a[2],b[2])>eps;
const inside=(r,b)=>r[0]>=b[0]-eps&&r[1]<=b[1]+eps&&r[2]>=b[2]-eps&&r[3]<=b[3]+eps;
const top=p=>p.position[1]+p.size[1]/2;
const bottom=p=>p.position[1]-p.size[1]/2;
const makePrism=(r,h)=>new T.Box3(new T.Vector3(r[0],-.12,r[2]),new T.Vector3(r[1],h,r[3]));
const meshes=root=>{const result=[];root.traverse(o=>{if(o instanceof T.InstancedMesh)result.push(o);});return result;};

test('All 50 original tree trunks clear every actual asphalt slab; the two relocated far trunks retain seeded identities, native roots and live canopy alignment',()=>{
 const w=buildWorld(),allTrees=w.pieces.filter(p=>p.material==='garden.trunk'),trees=allTrees.filter(p=>!p.id.startsWith('connector.greenway.')),roads=w.pieces.filter(p=>p.material==='asphalt'&&p.position[1]<.2&&p.size[0]>1&&p.size[2]>1);
 assert.equal(trees.length,50);assert.equal(trees.filter(p=>p.id.startsWith('ext.shell.')).length,40);assert.deepEqual(trees.filter(p=>!p.id.startsWith('ext.shell.')).map(p=>p.id).sort(),Array.from({length:10},(_,i)=>'garden.tree.'+(i+1)+'.part.0').sort());assert.equal(new Set(trees.map(p=>p.id)).size,50);assert.equal(allTrees.length,53);assert.equal(new Set(allTrees.map(p=>p.id)).size,53);assert.deepEqual(allTrees.filter(p=>p.id.startsWith('connector.greenway.')).map(p=>p.id).sort(),[0,2,3].map(n=>'connector.greenway.tree.trunk.'+n));
 assert.equal(roads.length,10); // includes two new native exit-road slabs
 const street=roads.find(p=>p.id==='A1.EXT_STREET.street.001');
 assert.ok(street);rect(street).forEach((v,i)=>near(v,[-35,35,18.8,26][i],'legacy road bound '+i));
 let checks=0;
 for(const tree of allTrees)for(const road of roads){assert.ok(!overlap(rect(tree),rect(road)),tree.id+' trunk intersects '+road.id);checks++;}
 assert.equal(checks,530); // 53 actual trunks x 10 actual asphalt slabs
 const scene=new T.Scene(),flora=planting(scene,{}),matrix=new T.Matrix4(),point=new T.Vector3();
 try{
  const lawn=w.pieces.find(p=>p.id==='A1.EXT_STREET.distant-lawn.004');assert.ok(lawn);near(top(lawn),-.079,'native lawn elevation');
  // The legacy cylinders have no user-facing entity ID. Identify each exact
  // deterministic seeded trunk by immutable material, shape, surveyed position
  // and dimensions instead of its generated ext.shell insertion index.
  for(const [x,h,d] of [[-18.032328399387186,2.9817203214280306,.3551994699843228],[18.668170680920593,3.0300677646886562,.36095889218695465]]){
   const matches=trees.filter(p=>p.material==='garden.trunk'&&p.shape==='cylinder'&&
     Math.abs(p.position[0]-x)<eps&&Math.abs(p.position[2]-43.2)<eps&&
     Math.abs(p.size[1]-h)<eps&&Math.abs(p.size[0]-d)<eps&&Math.abs(p.size[2]-d)<eps);
   assert.equal(matches.length,1,'exact seeded relocated trunk must exist once at '+x);
   const p=matches[0],id=p.id;assert.ok(id.startsWith('ext.shell.'));assert.equal(p.shape,'cylinder');assert.equal(p.collider,false);
   near(p.position[0],x,id+' seeded x');near(p.position[2],43.2,id+' safe z');near(p.size[1],h,id+' height');near(bottom(p),top(lawn),id+' root support');
   assert.ok(inside(rect(p),rect(lawn)),id+' trunk outside grass');
   const old=[x-p.size[0]/2,x+p.size[0]/2,22.22-p.size[2]/2,22.22+p.size[2]/2];
   assert.ok(overlap(old,rect(street)),id+' regression origin no longer identifies original fault');
   let count=0;
   for(const m of meshes(scene))for(let i=0;i<m.count;i++){m.getMatrixAt(i,matrix);point.setFromMatrixPosition(matrix);if(Math.abs(point.x-x)<1e-5&&Math.abs(point.z-43.2)<1e-5){near(point.y,top(p),id+' canopy anchor',1e-5);count++;}}
   assert.equal(count,1,id+' canopy absent or duplicated');
  }
 }finally{flora.dispose();}
 assert.equal(scene.children.length,0);
});

test('Actual estate near and far trees, context trunks and crowns, and native tree colliders clear all 38 road/walk/parking prisms',()=>{
 const w=buildWorld(),prisms=[];
 for(const p of w.pieces){
  if((p.surface==='asphalt'&&p.size[0]>1&&p.size[2]>1)||/estate\.walk\.|villa\.\d+\.arrival\.(walk|drive)|facility\.park\.(promenade|entry\.)/.test(p.id)){
   prisms.push([p.id,makePrism(rect(p),p.surface==='asphalt'||p.id.includes('.drive')?4.5:2.2)]);
  }
 }
 for(const p of ESTATE_CONTEXT.terrain.filter(p=>p.kind==='road'))prisms.push(['context road '+p.seed,makePrism([p.x-p.width/2,p.x+p.width/2,p.z-p.depth/2,p.z+p.depth/2],4.5)]);
 assert.equal(prisms.length,38);assert.ok(prisms.some(([id])=>id==='A1.EXT_STREET.street.001'),'legacy road omitted');
 const t=ESTATE_CONTEXT.trees.find(p=>p.seed===9178);assert.ok(t);
 near(t.x,-59.988,'context tree x behind western native boundary');near(t.z,15.494,'context tree z');near(t.height,8.539,'seeded height');near(t.width,3.827,'seeded width');
 const oldBox=new T.Box3(new T.Vector3(-28.788-.225,-.079,24.094-.225),new T.Vector3(-28.788+.225,4.5,24.094+.225));
 assert.ok(prisms.find(([id])=>id==='A1.EXT_STREET.street.001')[1].intersectsBox(oldBox),'regression origin missed legacy road');
 const group=new T.Group(),estate=setupEstateTrees(group,ESTATE_GREEN_SITES),scene=new T.Scene(),context=setupEstateContext(scene);
 const matrix=new T.Matrix4(),box=new T.Box3(),nativeBox=new T.Box3(),count={trunk:0,foliage:0,crown:0},ctxCount={trunk:0,foliage:0,crown:0};
 let checks=0;
 try{
  for(const [root,totals] of [[group,count],[context.root,ctxCount]]){
   for(const mesh of meshes(root)){
    const role=['trunk','foliage','crown'].find(k=>mesh.name.includes(k));if(!role)continue;
    mesh.geometry.computeBoundingBox();assert.ok(mesh.geometry.boundingBox);
    for(let i=0;i<mesh.count;i++){
     mesh.getMatrixAt(i,matrix);box.copy(mesh.geometry.boundingBox).applyMatrix4(matrix);
     for(const [id,prism] of prisms){assert.ok(!prism.intersectsBox(box),mesh.name+' instance '+i+' obstructs '+id);checks++;}
     totals[role]++;
    }
   }
  }
  assert.deepEqual(count,{trunk:52,foliage:52,crown:0});
  assert.deepEqual(ctxCount,{trunk:57,foliage:0,crown:228});assert.equal(checks,14782); // unchanged 389 rendered instances x 38 road/walk/parking prisms
  const native=w.pieces.filter(p=>p.id.startsWith('estate.green.collider.')||/^facility\.park\.tree\.(north|south)\.stem$/.test(p.id));
  assert.equal(native.length,10);
  for(const p of native){const r=rect(p);nativeBox.min.set(r[0],bottom(p),r[2]);nativeBox.max.set(r[1],top(p),r[3]);for(const [id,prism] of prisms)assert.ok(!prism.intersectsBox(nativeBox),p.id+' collider obstructs '+id);}
 }finally{estate.dispose();context.dispose();}
 assert.equal(group.children.length,0);assert.equal(scene.children.length,0);
});

// Full rectangular union computed at every actual ground edge, not a finite
// sample of camera points. Any uncovered cell is an explicit geometric gap.
function uncovered(rects,bounds){
 const [a,b,c,d]=bounds;
 const cuts=(axis,lo,hi)=>[...new Set([lo,hi,...rects.flatMap(r=>r.slice(axis,axis+2)).filter(x=>x>lo&&x<hi)].map(x=>+x.toFixed(7)))].sort((x,y)=>x-y);
 const xs=cuts(0,a,b),zs=cuts(2,c,d),holes=[];let area=0;
 for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
  const cell=[xs[i-1],xs[i],zs[j-1],zs[j]];
  if(!rects.some(r=>inside(cell,r))){holes.push(cell);area+=(cell[1]-cell[0])*(cell[3]-cell[2]);}
 }
 return {holes,area,partition:[xs.length,zs.length]};
}
test('Actual original and estate horizontal ground slabs including intentional pool beds cover the native playable clamp',()=>{
 const w=buildWorld(),keys=['A1.EXT_STREET.street.','A1.EXT_STREET.distant-lawn.','A1.EXT_STREET.verge.','A1.EXT_STREET.opposite-pavement.','A1.EXT_GARDEN.grass.','A1.EXT_POOL.pool-bed.','A1.EXT_LEGACY_WEST.west-ground.','estate.base.','estate.road.','estate.walk.','estate.plot.','estate.common.','estate.parking.','facility.pool.bed'];
 const ground=w.pieces.filter(p=>keys.some(k=>p.id.startsWith(k)));
 assert.equal(ground.length,50);assert.deepEqual(CONTEXT_PLAYABLE_BOUNDS,[-35,115,-42,70]);
 assert.ok(ground.some(p=>p.id.startsWith('A1.EXT_POOL.pool-bed.')));assert.ok(ground.some(p=>p.id.startsWith('facility.pool.bed')));
 for(const p of ground)assert.ok(p.size[0]>0&&p.size[2]>0&&top(p)<=.2,p.id+' not horizontal ground');
 const known=uncovered([[0,.49,0,1],[.51,1,0,1]],[0,1,0,1]);
 assert.equal(known.holes.length,1);near(known.area,.02,'oracle detects 2cm gap');
 const result=uncovered(ground.map(rect),CONTEXT_PLAYABLE_BOUNDS);
 assert.deepEqual(result.partition,[19,25]);assert.deepEqual(result.holes,[]);near(result.area,0,'uncovered area');
});

const legacyLots=[[-26,-5,5.54],[26,-4,6.46],[-24,13,4.02],[24,13,5.6],[-11,-24,5.6],[6,-25,6.1],[22,-24,7.12],[14,34,6.44],[-6,34,5.08],[-25,34,5.5]];
const accessibleLots=[0,1,2,3,4,5,6,7,8,9];
const lotId=i=>'legacyvilla.'+String(i+1).padStart(2,'0');
const zoneId=i=>'LEGACY_VILLA_'+String(i+1).padStart(2,'0');
const detailWorld=()=>{const w=buildWorld(),states=Object.fromEntries(w.entities.map(e=>[e.id,{current:e.initial??0,value:e.initial??0}]));return {w,scene:new SceneIndex(w,states)};};
const localPlan=i=>{
 const [x,z,ht]=legacyLots[i],axis=z<0&&z>-18?'x':'z',dir=axis==='x'?-Math.sign(x):z>=28?-1:1;
 const toWorld=(u,y,v)=>axis==='x'?[x+dir*v,y,z-dir*u]:[x+dir*u,y,z+dir*v];
 const lim=(axis==='x'?13.16:11.30)*.5,lv2=lim-1.65-i%3*.12,lv1=-lim+.54,dc=i%2===0?-.55:.55;
 const roofTop=Math.min(ht+1.7,Math.max(5.52,ht+.52)),first=Math.min(2.88+i%3*.14,roofTop-.23-.29-.135-2.08),top=first+.135;
 const split=(i%3-1)*.72,su=split+.46+.715,start=lv2-.98,end=lv1+1.65;
 const yaw=axis==='x'?dir*Math.PI/2:dir===1?0:Math.PI;
 return {toWorld,lv2,dc,su,top,start,end,split,yaw};
};

test('Ten legacy villas have full-depth unique shells and furnished two-level rooms with no road interference or fictitious outside access',()=>{
 const w=buildWorld(),roads=w.pieces.filter(p=>p.material==='asphalt'&&p.position[1]<.2&&p.size[0]>1&&p.size[2]>1),signature=new Set();
 assert.equal(w.pieces.filter(p=>p.material==='garden.road'||p.material==='garden.ochre').length,0,'old blank boxes remain');
 const cubes=p=>{
  if(p.shape==='box')return [{min:p.position.map((v,i)=>v-p.size[i]/2),max:p.position.map((v,i)=>v+p.size[i]/2)}];
  assert.equal(p.shape,'mesh');assert.equal(p.collider,false,'combined mesh cannot be a single giant collider');
  assert.equal(p.vertices.length%8,0,p.id+' incomplete cuboid');const n=p.vertices.length/8;assert.equal(p.faces.length,n*6);
  const bounds=[];
  for(let j=0;j<n;j++){
   const vs=p.vertices.slice(j*8,j*8+8).map(v=>v.map((a,c)=>a+p.position[c]));
   const min=[0,1,2].map(c=>Math.min(...vs.map(v=>v[c]))),max=[0,1,2].map(c=>Math.max(...vs.map(v=>v[c])));
   assert.ok(min.every((v,k)=>Number.isFinite(v)&&max[k]-v>=.004-eps),p.id+' degenerate volume');
   const faces=p.faces.slice(j*6,j*6+6);
   assert.ok(faces.every(face=>face.length===4&&new Set(face).size===4&&face.every(v=>v>=j*8&&v<(j+1)*8)));
   const edges=new Map();for(const f of faces)for(let q=0;q<4;q++){const e=[f[q],f[(q+1)%4]].sort((a,b)=>a-b).join(':');edges.set(e,(edges.get(e)??0)+1);}
   assert.equal(edges.size,12);assert.ok([...edges.values()].every(n=>n===2),p.id+' open cuboid edge');
   bounds.push({min,max});
  }
  return bounds;
 };
 const intersects=(a,b)=>[0,1,2].every(k=>Math.min(a.max[k],b.max[k])-Math.max(a.min[k],b.min[k])>eps);
 for(const [i,[x,z,oldHeight]] of legacyLots.entries()){
  const prefix=lotId(i),pieces=w.pieces.filter(p=>p.id.startsWith(prefix+'.')),accessible=accessibleLots.includes(i),groups={};
  assert.ok(pieces.length>=10,prefix+' lacks actual native pieces');
  assert.equal(w.entities.filter(e=>e.id===prefix+'.frontdoor').length,Number(accessible));
  const lights=w.entities.filter(e=>e.id.startsWith(prefix+'.light.'));
  assert.equal(lights.length,accessible?8:0,'one real pooled lighting circuit per reachable room');
  for(const light of lights){
   assert.equal(light.kind,'light');assert.equal(light.initial,1);
   const bulb=pieces.find(p=>p.id===light.pieces[0]);assert.ok(bulb&&bulb.parent===light.id&&w.palette[bulb.material].emissive,'room light must own actual diffuser geometry');
  }
  const zones=w.zones.filter(z=>z.id.startsWith(zoneId(i)+'_'));
  assert.equal(zones.length,accessible?10:0,'Scenery outside existing bounds must not masquerade as accessible zones');
  assert.equal(pieces.some(p=>p.collider),accessible);
  for(const p of pieces){
   assert.ok(inside(rect(p),[x-6.58,x+6.58,z-5.65,z+5.65]),p.id+' leaves old villa footprint');
   assert.ok(roads.every(road=>!overlap(rect(p),rect(road))),p.id+' obstructs road');
   assert.ok(top(p)<=oldHeight+1.86+eps,p.id+' above old roof apex');
   assert.ok(w.palette[p.material],p.id+' unknown material');
   const key=p.material.startsWith('garden.neighbor.')?p.material.split('.')[2]:p.material.split('@')[0];
   (groups[key]??=[]).push(...cubes(p));
  }
  for(const key of ['walls','stone','roof','timber','frame','glass','interior','neighbor.int.tile','neighbor.int.wood','neighbor.int.fabric','neighbor.int.linen','neighbor.int.metal','neighbor.int.ceramic','neighbor.int.accent','neighbor.int.light','neighbor.int.plaster'])assert.ok(groups[key]?.length,prefix+' no '+key);
  const roofs=groups.roof;
  assert.equal(roofs.length,3,'distinct entry canopy plus two upper roof planes');
  for(const roof of roofs)assert.ok(groups.timber.some(soffit=>Math.abs(soffit.max[1]-roof.min[1])<eps),'uncovered roof soffit gap');
  assert.ok(groups.glass.some(p=>p.min[1]<1&&p.max[1]>2)&&groups.glass.some(p=>p.min[1]>3&&p.max[1]>4),'both floors must have real windows');
  for(const pane of groups.glass)assert.ok([...groups.walls,...groups.stone].every(block=>!intersects(pane,block)),prefix+' glazing buried in opaque masonry');
  assert.ok(w.palette['garden.neighbor.glass'].opacity<.9);
  assert.ok(groups['neighbor.int.wood'].length>=30&&groups['neighbor.int.ceramic'].length>=8&&groups['neighbor.int.light'].length>=8,prefix+' lacks furnishing/lighting density');
  const floor=localPlan(i).top;
  assert.ok(groups['neighbor.int.fabric'].some(p=>p.min[1]<floor)&&groups['neighbor.int.fabric'].some(p=>p.min[1]>floor),prefix+' upper interior empty');
  const relative=roofs.map(p=>p.min.map((v,k)=>+(v-(k===0?x:k===2?z:0)).toFixed(3)).concat(p.max.map((v,k)=>+(v-(k===0?x:k===2?z:0)).toFixed(3))));
  signature.add(JSON.stringify([relative,groups.glass.length]));
 }
 assert.equal(signature.size,10,'ten homes should be genuinely differentiated');
});

test('Ten reachable legacy villas permit continuous native entry, upper room visit, staircase descent and exit without recovery',()=>{
 const {w,scene}=detailWorld();
 for(const i of accessibleLots){
  const {toWorld,lv2,dc,su,top,start,end,split,yaw}=localPlan(i),walker=new Walker(scene,()=>{});
  assert.ok(walker.warp(toWorld(dc,.2,lv2+1.10),yaw,0,0),lotId(i)+' entry approach unavailable');
  const way=[[dc,.2,lv2-.48,'entry'],[su,.2,start+.27,'stair approach'],[su,top,end-.65,'up landing'],[split-1.35,top,end-.65,'upper room'],[su,top,end-.65,'return landing'],[su,.2,start+.27,'down'],[dc,.2,lv2-.48,'return foyer'],[dc,.2,lv2+1.10,'exit']];
  for(const [u,y,v,label] of way){
   const target=toWorld(u,y,v);walker.stop();let ticks=0;
   for(;ticks<650;ticks++){
    const p=walker.player.position,dx=target[0]-p[0],dz=target[2]-p[2];
    if(Math.hypot(dx,dz)<.055)break;
    walker.player.yaw=Math.atan2(-dx,-dz);walker.tick({forward:1},1/60,defaults,'clear');
    const q=walker.player.position;
    assert.ok(scene.portableSafe(q),lotId(i)+' left native bounds');
    assert.ok(!scene.blocked(q,HEIGHT,RADIUS),lotId(i)+' body intersects a solid during '+label);
   }
   assert.ok(ticks<650,lotId(i)+' not reached '+label);
   const p=walker.player.position;near(p[1],y,lotId(i)+' '+label+' floor',label==='exit'?.25:.035);
   if(label==='upper room')assert.equal(scene.zoneAt(p)?.id,zoneId(i)+'_L2_UPPERLOUNGE');
  }
 }
});

test('All 80 furnished room zones in the ten reachable villas share a capsule-width connected walkable floor with their entry or upper landing',()=>{
 const {w,scene}=detailWorld(),spacing=.145;let reached=0;
 for(const i of accessibleLots){
  const {toWorld,lv2,dc,su,top,end}=localPlan(i);
  for(const [level,foot,origin] of [['GF',.2,toWorld(dc,.2,lv2-.48)],['L2',top,toWorld(su,top,end-.65)]]){
   const floor=w.zones.find(a=>a.id===zoneId(i)+'_'+level),rooms=w.zones.filter(a=>a.id.startsWith(floor.id+'_'));
   assert.equal(rooms.length,4);const queue=[[0,0]],seen=new Set(['0:0']),found=new Set();
   const valid=(x,z)=>{
    const p=[x,foot,z];return x>floor.min[0]+.08&&x<floor.max[0]-.08&&z>floor.min[2]+.08&&z<floor.max[2]-.08&&Math.abs(scene.support(p,RADIUS,undefined,STEP,true).y-foot)<.045&&!scene.blocked(p,HEIGHT,RADIUS);
   };
   assert.ok(valid(origin[0],origin[2]),'floor origin is not walkable');
   for(let head=0;head<queue.length;head++){
    const [a,b]=queue[head],px=origin[0]+a*spacing,pz=origin[2]+b*spacing,zone=scene.zoneAt([px,foot,pz]);
    if(zone&&rooms.includes(zone))found.add(zone.id);
    for(const [da,db] of [[0,1],[0,-1],[1,0],[-1,0]]){
     const na=a+da,nb=b+db,key=na+':'+nb;if(seen.has(key))continue;seen.add(key);
     const nx=origin[0]+na*spacing,nz=origin[2]+nb*spacing;
     if(valid(nx,nz)&&valid((px+nx)*.5,(pz+nz)*.5))queue.push([na,nb]);
    }
   }
   for(const room of rooms)assert.ok(found.has(room.id),room.id+' not connected by walkable corridor');
   reached+=found.size;
  }
 }
 assert.equal(reached,80);
});
