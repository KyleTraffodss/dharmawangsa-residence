import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildWorld} from '../src/world/index.ts';
import {ESTATE_GREEN_SITES} from '../src/world/estate-green-layout.ts';
import {ESTATE_CONTEXT,CONTEXT_PLAYABLE_BOUNDS} from '../src/world/estate-context.ts';
import {setupEstateTrees} from '../src/art/visuals/estate-trees.ts';
import {setupEstateContext} from '../src/art/visuals/estate-context.ts';
import {planting} from '../src/art/visuals/planting.ts';

const eps=1e-6;
const near=(a,b,label,tol=eps)=>assert.ok(Math.abs(a-b)<=tol,label+': '+a+' != '+b);
const rect=p=>[p.position[0]-p.size[0]/2,p.position[0]+p.size[0]/2,p.position[2]-p.size[2]/2,p.position[2]+p.size[2]/2];
const overlap=(a,b)=>Math.min(a[1],b[1])-Math.max(a[0],b[0])>eps&&Math.min(a[3],b[3])-Math.max(a[2],b[2])>eps;
const inside=(r,b)=>r[0]>=b[0]-eps&&r[1]<=b[1]+eps&&r[2]>=b[2]-eps&&r[3]<=b[3]+eps;
const top=p=>p.position[1]+p.size[1]/2;
const bottom=p=>p.position[1]-p.size[1]/2;
const makePrism=(r,h)=>new T.Box3(new T.Vector3(r[0],-.12,r[2]),new T.Vector3(r[1],h,r[3]));
const meshes=root=>{const result=[];root.traverse(o=>{if(o instanceof T.InstancedMesh)result.push(o);});return result;};

test('All 50 original tree trunks clear every actual asphalt slab; the two relocated far trunks retain IDs, native roots and live canopy alignment',()=>{
 const w=buildWorld(),allTrees=w.pieces.filter(p=>p.material==='garden.trunk'),trees=allTrees.filter(p=>!p.id.startsWith('connector.greenway.')),roads=w.pieces.filter(p=>p.material==='asphalt'&&p.position[1]<.2&&p.size[0]>1&&p.size[2]>1);
 assert.equal(trees.length,50);assert.equal(trees.filter(p=>p.id.startsWith('ext.shell.')).length,40);assert.deepEqual(trees.filter(p=>!p.id.startsWith('ext.shell.')).map(p=>p.id).sort(),Array.from({length:10},(_,i)=>'garden.tree.'+(i+1)+'.part.0').sort());assert.equal(new Set(trees.map(p=>p.id)).size,50);assert.equal(allTrees.length,53);assert.equal(new Set(allTrees.map(p=>p.id)).size,53);assert.deepEqual(allTrees.filter(p=>p.id.startsWith('connector.greenway.')).map(p=>p.id).sort(),[0,2,3].map(n=>'connector.greenway.tree.trunk.'+n));
 assert.equal(roads.length,8);
 const street=roads.find(p=>p.id==='A1.EXT_STREET.street.001');
 assert.ok(street);rect(street).forEach((v,i)=>near(v,[-35,35,18.8,26][i],'legacy road bound '+i));
 let checks=0;
 for(const tree of allTrees)for(const road of roads){assert.ok(!overlap(rect(tree),rect(road)),tree.id+' trunk intersects '+road.id);checks++;}
 assert.equal(checks,424);
 const scene=new T.Scene(),flora=planting(scene,{}),matrix=new T.Matrix4(),point=new T.Vector3();
 try{
  const lawn=w.pieces.find(p=>p.id==='A1.EXT_STREET.distant-lawn.004');assert.ok(lawn);near(top(lawn),-.079,'native lawn elevation');
  for(const [id,x,h] of [['ext.shell.5039',-18.032328399387186,2.9817203214280306],['ext.shell.5093',18.668170680920593,3.0300677646886562]]){
   const p=trees.find(v=>v.id===id);assert.ok(p);assert.equal(p.shape,'cylinder');assert.equal(p.collider,false);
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

test('Actual estate near and far trees, context trunks and crowns, and native tree colliders clear all 36 road/walk/parking prisms',()=>{
 const w=buildWorld(),prisms=[];
 for(const p of w.pieces){
  if((p.surface==='asphalt'&&p.size[0]>1&&p.size[2]>1)||/estate\.walk\.|villa\.\d+\.arrival\.(walk|drive)|facility\.park\.(promenade|entry\.)/.test(p.id)){
   prisms.push([p.id,makePrism(rect(p),p.surface==='asphalt'||p.id.includes('.drive')?4.5:2.2)]);
  }
 }
 for(const p of ESTATE_CONTEXT.terrain.filter(p=>p.kind==='road'))prisms.push(['context road '+p.seed,makePrism([p.x-p.width/2,p.x+p.width/2,p.z-p.depth/2,p.z+p.depth/2],4.5)]);
 assert.equal(prisms.length,36);assert.ok(prisms.some(([id])=>id==='A1.EXT_STREET.street.001'),'legacy road omitted');
 const t=ESTATE_CONTEXT.trees.find(p=>p.seed===9178);assert.ok(t);
 near(t.x,-33.488,'context tree x');near(t.z,15.494,'context tree z');near(t.height,8.539,'seeded height');near(t.width,3.827,'seeded width');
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
  assert.deepEqual(ctxCount,{trunk:57,foliage:0,crown:228});assert.equal(checks,14004);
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
 const w=buildWorld(),keys=['A1.EXT_STREET.street.','A1.EXT_STREET.distant-lawn.','A1.EXT_STREET.verge.','A1.EXT_STREET.opposite-pavement.','A1.EXT_GARDEN.grass.','A1.EXT_POOL.pool-bed.','estate.base.','estate.road.','estate.walk.','estate.plot.','estate.common.','estate.parking.','facility.pool.bed'];
 const ground=w.pieces.filter(p=>keys.some(k=>p.id.startsWith(k)));
 assert.equal(ground.length,48);assert.deepEqual(CONTEXT_PLAYABLE_BOUNDS,[-16,115,-42,70]);
 assert.ok(ground.some(p=>p.id.startsWith('A1.EXT_POOL.pool-bed.')));assert.ok(ground.some(p=>p.id.startsWith('facility.pool.bed')));
 for(const p of ground)assert.ok(p.size[0]>0&&p.size[2]>0&&top(p)<=.2,p.id+' not horizontal ground');
 const known=uncovered([[0,.49,0,1],[.51,1,0,1]],[0,1,0,1]);
 assert.equal(known.holes.length,1);near(known.area,.02,'oracle detects 2cm gap');
 const result=uncovered(ground.map(rect),CONTEXT_PLAYABLE_BOUNDS);
 assert.deepEqual(result.partition,[18,25]);assert.deepEqual(result.holes,[]);near(result.area,0,'uncovered area');
});

test('All ten legacy neighbor roofs are fascia-closed and forty divided facade meshes stay within their original nonplayable body slots',()=>{
 const w=buildWorld(),walls=w.pieces.filter(p=>p.material==='garden.road'&&p.shape==='box');
 const roofs=w.pieces.filter(p=>p.material==='garden.ochre'&&p.shape==='mesh');
 const fascias=w.pieces.filter(p=>p.material==='garden.ochre'&&p.shape==='box');
 const facades=w.pieces.filter(p=>p.material==='garden.bark'&&p.shape==='mesh');
 assert.equal(walls.length,10);assert.equal(roofs.length,10);assert.equal(fascias.length,10);assert.equal(facades.length,40);
 let panels=0,entrances=0,quads=0;
 for(const [i,wall] of walls.entries()){
  const id=5219+i*7,slot=n=>w.pieces.find(p=>p.id==='ext.shell.'+(id+n));
  assert.equal(wall.id,'ext.shell.'+id,'original building slot');
  const fascia=slot(1),roof=slot(2);assert.ok(fascias.includes(fascia)&&roofs.includes(roof));
  const [x,,z]=wall.position,ht=top(wall);
  near(wall.size[0],12.5,'original width');near(wall.size[2],10.6,'original depth');near(bottom(wall),0,'wall bottom');
  near(top(fascia),ht,'fascia top');near(bottom(fascia),ht-.28,'preserved fascia lower edge');near(bottom(roof),ht,'open roof bottom');
  assert.ok(inside(rect(roof),rect(fascia))&&inside(rect(fascia),rect(roof)),'roof/eave width or depth uncovered');
  near(roof.size[1],1.86,'original roof height');assert.equal(roof.vertices.length,6);assert.equal(roof.faces.length,4);
  for(const p of [wall,fascia,roof])assert.equal(p.collider,false,'neighbor scenery must remain noncolliding');
  for(let k=0;k<4;k++){
   const p=slot(k+3);assert.ok(facades.includes(p));assert.equal(p.collider,false);assert.equal(p.parent,undefined);
   assert.equal(p.vertices.length%8,0);const n=p.vertices.length/8;assert.equal(p.faces.length,n*6);
   assert.ok(n>=4&&n<=11);panels+=n;quads+=p.faces.length;entrances+=n%2;
   const axis=k%2===0?0:2,span=axis===0?2:0,side=k<2?-1:1,outer=axis===0?6.25:5.3;
   const body=[x,0,z],bounds=[];
   for(let j=0;j<n;j++){
    const vs=p.vertices.slice(j*8,j*8+8).map(v=>v.map((a,c)=>a+p.position[c]));
    const min=[0,1,2].map(c=>Math.min(...vs.map(v=>v[c]))),max=[0,1,2].map(c=>Math.max(...vs.map(v=>v[c])));
    near((min[axis]+max[axis])/2,body[axis]+side*(outer+.013),'pane lies against wall plane');
    near(max[axis]-min[axis],.04,'pane thickness');
    assert.ok(min[1]>=.019-eps&&max[1]<=ht-.28+eps,'panel outside usable body height');
    assert.ok(min[span]>=body[span]-wall.size[span]/2-eps&&max[span]<=body[span]+wall.size[span]/2+eps,'panel outside wall span');
    assert.ok(max[span]-min[span]>.3&&max[1]-min[1]>.8);
    const faces=p.faces.slice(j*6,j*6+6);assert.ok(faces.every(face=>face.length===4&&new Set(face).size===4&&face.every(v=>v>=j*8&&v<(j+1)*8)),'pane is not an isolated closed cuboid');
    const edges=new Map();for(const face of faces)for(let q=0;q<4;q++){const e=[face[q],face[(q+1)%4]].sort((a,b)=>a-b).join(':');edges.set(e,(edges.get(e)??0)+1);}
    assert.equal(edges.size,12);assert.ok([...edges.values()].every(v=>v===2),'open pane edge');
    bounds.push({min,max});
   }
   for(let j=0;j+1<n;j+=2){const a=bounds[j],b=bounds[j+1];near(b.min[span]-a.max[span],.09,'divided pane gap');near(a.min[1],b.min[1],'paired pane lower edge');near(a.max[1],b.max[1],'paired pane upper edge');}
  }
 }
 assert.equal(panels,350);assert.equal(entrances,10);assert.equal(quads,2100);
});
