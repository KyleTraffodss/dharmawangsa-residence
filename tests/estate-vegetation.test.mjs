import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildWorld} from '../src/world/index.ts';
import {ESTATE_LAYOUT} from '../src/world/estate.ts';
import {ESTATE_GREEN_SITES} from '../src/world/estate-green-layout.ts';
import {ESTATE_DETAIL_LOTS} from '../src/world/estate-details/layout.ts';
import {SceneIndex,HEIGHT,RADIUS} from '../src/game/scene.ts';
import {setupEstateGreen} from '../src/art/visuals/estate-green.ts';
import {resolveGreenLod} from '../src/art/visuals/estate-foliage-batch.ts';
import {setupVisuals} from '../src/art/visuals.ts';

const sites=ESTATE_GREEN_SITES;
const near=(a,b,label,tol=.001)=>assert.ok(Math.abs(a-b)<=tol,label+': '+a+' != '+b);
const box=p=>[p.position[0]-p.size[0]/2,p.position[0]+p.size[0]/2,p.position[2]-p.size[2]/2,p.position[2]+p.size[2]/2];
const gap=([x,,z],r)=>Math.hypot(Math.max(r[0]-x,0,x-r[1]),Math.max(r[2]-z,0,z-r[3]));
const top=p=>p.position[1]+p.size[1]/2;
const inRect=([x,,z],r,d=0)=>x-d>=r[0]-.001&&x+d<=r[1]+.001&&z-d>=r[2]-.001&&z+d<=r[3]+.001;
// Partition the entire soil bounding square at every support edge, then merge
// vertical intervals for each slab. A sparse disk sampling would miss gaps.
const squareCoveredByRects=([x,,z],d,rects)=>{
 const [left,right,bottom,upper]=[x-d,x+d,z-d,z+d],eps=1e-9;
 const clipped=rects.map(([a,b,c,e])=>[Math.max(a,left),Math.min(b,right),Math.max(c,bottom),Math.min(e,upper)])
  .filter(([a,b,c,e])=>b>a&&e>c);
 const cuts=[...new Set([left,right,...clipped.flatMap(([a,b])=>[a,b])])].sort((a,b)=>a-b);
 for(let i=1;i<cuts.length;i++){
  const a=cuts[i-1],b=cuts[i];
  if(b-a<=eps)continue;
  const spans=clipped.filter(r=>r[0]<=a+eps&&r[1]>=b-eps).map(r=>[r[2],r[3]]).sort((u,v)=>u[0]-v[0]);
  let end=bottom;
  for(const [c,e] of spans){
   if(c>end+eps)break;
   end=Math.max(end,e);
   if(end>=upper-eps)break;
  }
  if(end<upper-eps)return false;
 }
 return true;
};
const plantedDiskSupported=(site,support)=>{
 const [x,,z]=site.position,d=site.soilRadius,planes=[];
 for(const p of support){
  if(p.shape==='cylinder'){
   if(Math.hypot(x-p.position[0],z-p.position[2])+d<=Math.min(p.size[0],p.size[2])/2+.001)return true;
   continue;
  }
  if(inRect(site.position,box(p),d))return true;
  // Only genuinely coplanar supports of the same material may bridge a seam.
  let plane=planes.find(g=>g.material===p.material&&Math.abs(g.y-top(p))<=1e-9);
  if(!plane){plane={material:p.material,y:top(p),rects:[]};planes.push(plane);}
  plane.rects.push(box(p));
 }
 return planes.some(g=>squareCoveredByRects(site.position,d,g.rects));
};
const local=(lot,[x,y,z])=>{const s=lot.facing==='west'?1:-1;return [s*(z-lot.centerZ),y,-s*(x-lot.centerX)];};
const tree=s=>['angsana','kamboja','areca'].includes(s.species);
const understory=s=>['pucuk-merah','heliconia','pakis'].includes(s.species);
const meshes=root=>{const a=[];root.traverse(o=>{if(o instanceof T.Mesh)a.push(o);});return a;};
const visible=root=>{const a=[];root.traverseVisible(o=>{if(o instanceof T.Mesh)a.push(o);});return a;};
const triangles=m=>(m.geometry.index?.count??m.geometry.attributes.position.count)/3*(m instanceof T.InstancedMesh?m.count:1);
const countBy=(a,fn)=>a.reduce((m,v)=>(m.set(fn(v),(m.get(fn(v))??0)+1),m),new Map());

test('Vegetation anchors retain 101 deterministic unique sites, seven species, real native supports and clear approach soil disks',()=>{
 const w=buildWorld();
 assert.ok(squareCoveredByRects([0,0,0],1,[[-1,0,-1,1],[0,1,-1,1]]),'touching coplanar seam covers square');
 assert.ok(!squareCoveredByRects([0,0,0],1,[[-1,-.01,-1,1],[.01,1,-1,1]]),'reject vertical support gap');
 assert.ok(!squareCoveredByRects([0,0,0],1,[[-1,1,-1,-.01],[-1,1,.01,1]]),'reject horizontal support gap');
 assert.ok(!squareCoveredByRects([0,0,0],1,[[-1,0,-1,1],[0,1,-1,0]]),'reject missing quadrant');
 assert.equal(sites.length,101);
 assert.equal(new Set(sites.map(s=>s.id)).size,sites.length);
 assert.equal(new Set(sites.map(s=>s.seed)).size,sites.length);
 assert.equal(new Set(sites.map(s=>s.sector)).size,25);
 assert.deepEqual(Object.fromEntries(countBy(sites,s=>s.species)),{
  angsana:8,pakis:21,turf:28,areca:10,'pucuk-merah':16,kamboja:8,heliconia:10
 });
 for(const species of new Set(sites.map(s=>s.species)))assert.ok(new Set(sites.filter(s=>s.species===species).map(s=>s.height)).size>1,species+' no size variation');
 const hard=w.pieces.filter(p=>/^estate\.(road|walk|parking)\./.test(p.id)||/^facility\.park\.(promenade|entry\.|pavilion\.link|pavilion\.deck)/.test(p.id)||/^facility\.pool\.deck\./.test(p.id));
 for(const s of sites){
  const [x,y,z]=s.position;
  assert.ok(s.position.every(Number.isFinite)&&[s.height,s.radius,s.soilRadius,s.rotation,s.seed].every(Number.isFinite));
  assert.ok(s.height>0&&s.soilRadius>0&&s.soilRadius<=s.radius&&s.rotation>=0&&s.rotation<2*Math.PI,s.id);
  assert.equal(s.sector,Math.floor(x/20)+':'+Math.floor(z/20));
  assert.ok(inRect(s.position,ESTATE_LAYOUT.bounds,s.soilRadius),s.id+' soil outside estate');
  const support=w.pieces.filter(p=>Math.abs(top(p)-y)<.001&&(['grass','soil'].includes(p.material)||/^facility\.park\.plant\.\d+\.pot$/.test(p.id)));
  assert.ok(plantedDiskSupported(s,support),s.id+' unsupported plant disk '+s.position);
  for(const p of hard)assert.ok(gap(s.position,box(p))>=s.soilRadius-.001,s.id+' enters paved route '+p.id);
  if(s.zone.startsWith('EXT_ESTATE_PLOT_')){
   const lot=ESTATE_DETAIL_LOTS.find(l=>l.zone===s.zone);
   assert.ok(lot,s.id);
   const loc=local(lot,s.position),d=s.soilRadius;
   assert.ok(inRect(loc,[-lot.halfWidth,lot.halfWidth,-lot.halfDepth,lot.halfDepth],d),s.id+' plot boundary');
   assert.ok(gap(loc,[-.1,2.1,2.1,10.5])>=d-.001,s.id+' entrance walk');
   assert.ok(gap(loc,[-6.1,-2.9,3.5,10.5])>=d-.001,s.id+' drive');
   assert.ok(loc[2]-d>=6.3-.001,s.id+' storage/service corridor');
  }
 }
});

test('Native vegetation block shapes are hidden, grounded and remain inside the intended trunk footprint without blocking road or walks',()=>{
 const w=buildWorld(),scene=new SceneIndex(w,{});
 assert.equal(new Set(w.pieces.map(p=>p.id)).size,w.pieces.length);
 const native=w.pieces.filter(p=>p.id.startsWith('estate.green.collider.'));
 assert.equal(native.length,8);
 for(const s of sites.filter(s=>s.species==='angsana')){
  const p=native.find(p=>p.id==='estate.green.collider.'+s.id);
  assert.ok(p?.collider&&p.shape==='cylinder'&&p.material==='garden.canopy'&&p.surface==='wood',s.id);
  near(p.position[0],s.position[0],s.id);near(p.position[2],s.position[2],s.id);
  near(p.position[1]-p.size[1]/2,s.position[1],s.id+' ground');
  assert.ok(Math.hypot(p.size[0],p.size[2])/2<=s.radius*.1+.001,s.id+' AABB beyond trunk base');
  assert.ok([...scene.around(s.position[0],s.position[2],.7)].some(b=>b.piece.id===p.id),s.id+' not in authoritative collision index');
  assert.ok(scene.blocked([s.position[0],s.position[1]+.006,s.position[2]],HEIGHT,RADIUS),s.id+' walker walks through trunk');
 }
 for(const [i,name] of ['north','south'].entries()){
  const p=w.pieces.find(p=>p.id==='facility.park.tree.'+name+'.stem'),planter=w.pieces.find(p=>p.id==='facility.park.tree.'+name+'.planter'),s=sites.find(s=>s.id==='park.tree.'+i);
  assert.ok(p?.collider&&planter?.collider&&p.material==='garden.canopy');
  near(p.position[0],s.position[0],name);near(p.position[2],s.position[2],name);
  assert.ok(Math.hypot(p.size[0],p.size[2])/2<=s.radius*.09+.001);
 }
 for(const [,r] of ESTATE_LAYOUT.roads){
  assert.ok(native.every(p=>gap(p.position,r)>Math.hypot(p.size[0],p.size[2])/2+RADIUS),'tree overlaps road clearance');
 }
 for(const p of w.pieces.filter(p=>/^estate\.walk\./.test(p.id)))assert.ok(native.every(t=>gap(t.position,box(p))>Math.hypot(t.size[0],t.size[2])/2+RADIUS),p.id);
});

test('Tree and understory geometry is truly instanced, shared by species, vertex-colored, bounded and near/Far-exclusive; ground is sector-local',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),green=setupEstateGreen(scene);
 const root=green.root;assert.equal(root.name,'estate-green');
 const treeRoot=root.getObjectByName('estate-trees'),under=root.getObjectByName('estate-green-understory'),ground=root.getObjectByName('Estate ground microdetails');
 assert.ok(treeRoot&&under&&ground);
 try{
  camera.position.set(10000,2,10000);green.update(camera,'high',.1,.35);
  root.updateMatrixWorld(true);
  const tm=visible(treeRoot),um=visible(under),gm=visible(ground);
  assert.equal(tm.reduce((n,m)=>n+m.count,0),sites.filter(tree).length*2);
  assert.equal(um.reduce((n,m)=>n+m.count,0),sites.filter(understory).length);
  assert.equal(new Set(meshes(treeRoot).map(m=>m.geometry)).size,12,'three species × two roles × two tiers');
  assert.equal(new Set(meshes(under).map(m=>m.geometry)).size,6,'three species × two tiers');
  assert.ok([...tm,...um].every(m=>m instanceof T.InstancedMesh&&m.instanceColor&&m.material.vertexColors&&m.geometry.attributes.normal&&m.boundingSphere?.radius>0&&m.frustumCulled));
  for(const m of [...tm,...um]){
   const name=m.name,sector=m.parent===under?name.split('/')[1]:m.parent.name.split('.').at(-1),species=m.parent===under?name.split('/')[2]:name.split('.')[0];
   const expected=sites.filter(s=>s.sector===sector&&s.species===species);
   assert.equal(m.count,expected.length,name);
   for(let i=0;i<m.count;i++){
    const s=expected[i],matrix=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),scale=new T.Vector3();
    m.getMatrixAt(i,matrix);matrix.decompose(p,q,scale);
    p.toArray().forEach((x,j)=>near(x,s.position[j],s.id+' anchor'));
    assert.ok(scale.y>=s.height*.9-.001&&scale.y<=s.height+.001,s.id+' visible height scale');
    assert.ok(scale.x>0&&scale.z>0&&scale.x<=s.radius+.001&&scale.z<=s.radius+.001,s.id+' visible width scale');
    const bs=m.geometry.boundingSphere.clone().applyMatrix4(matrix);
    assert.ok(m.boundingSphere.center.distanceTo(bs.center)+bs.radius<=m.boundingSphere.radius+.001,s.id+' incomplete frustum/wind bounds');
   }
  }
  assert.equal(ground.children.length,25*3);
  assert.ok(gm.length<=50&&gm.length>=25&&gm.every(m=>m.material.vertexColors&&m.geometry.attributes.normal));
  for(const m of gm){
   const sector=m.parent.name.split(' ')[1],bucket=sites.filter(s=>s.sector===sector),attr=m.geometry.attributes.position,v=new T.Vector3();
   assert.ok(bucket.length>0);
   for(let i=0;i<attr.count;i++){
    v.fromBufferAttribute(attr,i);m.localToWorld(v);
    assert.ok(bucket.some(s=>Math.hypot(v.x-s.position[0],v.z-s.position[2])<=s.soilRadius+.001&&v.y>=s.position[1]+.001-.00001&&v.y<=s.position[1]+.1),m.name+' vertex outside safe soil disk '+v.toArray());
   }
  }
  const highTriangles=([...tm,...um,...gm]).reduce((sum,m)=>sum+triangles(m),0);
  assert.ok(highTriangles>10000,'no detailed foliage');
  for(const [x,y,z] of [[0,2,19],[45.5,2,19],[45.5,2,-28.5],[102.5,2,-28.5],[102.5,2,54.5],[45.5,2,54.5],[79.4,2,19],[112,2,22.4],[61.5,2,-15.5],[86.5,2,41]]){
   camera.position.set(x,y,z);green.update(camera,'low',.2,.35);
   assert.ok(visible(root).length<=120,'provisional Low draw budget exceeded at '+[x,y,z]+': '+visible(root).length);
   for(const nearGroup of treeRoot.children.filter(g=>g.name.startsWith('trees.near.')))assert.notEqual(nearGroup.visible,treeRoot.getObjectByName(nearGroup.name.replace('.near.','.far.')).visible,nearGroup.name+' dual tier');
   for(const n of under.children.filter(g=>g.name.endsWith('/near')))assert.notEqual(n.visible,under.getObjectByName(n.name.replace('/near','/far')).visible,n.name+' dual tier');
   for(const g of ground.children.filter(g=>g.name.endsWith(' full'))){
    const others=[g,ground.getObjectByName(g.name.replace(' full',' reduced')),ground.getObjectByName(g.name.replace(' full',' far'))];
    assert.ok(others.filter(o=>o.visible).length<=1,g.name+' dual ground tier');
   }
  }
  camera.position.set(10000,2,10000);green.update(camera,'low',.3,.35);
  assert.ok(visible(root).length>0&&visible(ground).length===0,'far retained tree/understory proxies, distant ground omitted');
  const lowTriangles=visible(root).reduce((sum,m)=>sum+triangles(m),0);
  assert.ok(lowTriangles<highTriangles*.45,'far proxies insufficiently reduced');
  green.update(camera,'ultra',.4,.35);
  assert.ok(visible(root).reduce((sum,m)=>sum+triangles(m),0)===highTriangles,'Ultra default detail differs');
  green.update(camera,'high',.5,.35,'near');assert.ok(visible(ground).length===0,'explicit Custom near');
  green.update(camera,'low',.6,.35,'off');assert.equal(visible(treeRoot).reduce((sum,m)=>sum+m.count,0),sites.filter(tree).length*2);
  assert.ok(treeRoot.children.filter(g=>g.name.startsWith('trees.near.')).every(g=>g.visible),'Custom off full tree geometry');
  assert.ok(under.children.filter(g=>g.name.endsWith('/near')).every(g=>g.visible),'Custom off full plant geometry');
  assert.equal(resolveGreenLod('high'),Infinity);assert.equal(resolveGreenLod('ultra'),Infinity);
  assert.equal(resolveGreenLod('low','off'),Infinity);
  assert.ok(resolveGreenLod('low','near')<resolveGreenLod('low')&&resolveGreenLod('low')<resolveGreenLod('low','far'));
 }finally{green.dispose();}
 assert.equal(scene.getObjectByName('estate-green'),undefined);
});

test('Public frame lifecycle updates all leaf wind uniforms without moving native collision or CPU instance anchors; disposes all geometry, materials and instances once',async()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),w=buildWorld(),visuals=setupVisuals(scene,null,w);
 const sourceColliders=JSON.stringify(w.pieces.filter(p=>p.id.startsWith('estate.green.collider.')||/^facility\.park\.tree\.(north|south)\.stem$/.test(p.id)));
 const root=scene.getObjectByName('estate-green'); assert.ok(root);
 const meshList=meshes(root),materials=[...new Set(meshList.map(m=>m.material))],geometries=[...new Set(meshList.map(m=>m.geometry))],disposed=new Map();
 const resources=[...meshList.filter(m=>m instanceof T.InstancedMesh),...materials,...geometries];
 for(const r of resources)r.addEventListener('dispose',()=>disposed.set(r,(disposed.get(r)??0)+1));
 const windMaterials=materials.filter(m=>m.customProgramCacheKey()==='estate-green-wind-v1');
 assert.equal(windMaterials.length,3);
 const shaders=windMaterials.map(m=>{
  const shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>'};
  m.onBeforeCompile(shader,null);
  assert.match(shader.vertexShader,/estateGreenPhase/);
  assert.match(shader.vertexShader,/transformed\.x \+=/);
  assert.ok(shader.uniforms.uEstateGreenAmplitude.value>0);
  return shader;
 });
 const anchors=meshList.filter(m=>m instanceof T.InstancedMesh).map(m=>Array.from(m.instanceMatrix.array));
 try{
  await visuals.ready;
  assert.equal(visuals.materials['garden.canopy'].visible,false,'native proxy still paints over replacement');
  camera.position.set(10000,2,10000);
  const frame=(quality,lodDistance,enabled=true)=>visuals.update({hour:12,weather:'clear',running:false},1/60,camera,quality,undefined,{enabled,lodDistance});
  frame('low','off');assert.ok(root.getObjectByName('estate-trees').children.filter(g=>g.name.startsWith('trees.near.')).every(g=>g.visible));
  const t=shaders.map(s=>s.uniforms.uEstateGreenTime.value);
  frame('low','off',false);assert.ok(root.getObjectByName('estate-trees').children.filter(g=>g.name.startsWith('trees.far.')).every(g=>g.visible));
  shaders.forEach((s,i)=>{assert.ok(s.uniforms.uEstateGreenTime.value>t[i]);assert.ok(s.uniforms.uEstateGreenWind.value>=.35&&s.uniforms.uEstateGreenWind.value<=1);});
  assert.deepEqual(meshList.filter(m=>m instanceof T.InstancedMesh).map(m=>Array.from(m.instanceMatrix.array)),anchors,'wind mutated CPU instances');
  assert.equal(JSON.stringify(w.pieces.filter(p=>p.id.startsWith('estate.green.collider.')||/^facility\.park\.tree\.(north|south)\.stem$/.test(p.id))),sourceColliders,'wind mutated physics');
  assert.equal(scene.children.filter(o=>o.name==='estate-green').length,1);
 }finally{visuals.dispose();visuals.dispose();}
 assert.equal(scene.getObjectByName('estate-green'),undefined);
 assert.equal(disposed.size,resources.length,'leaked resources');
 assert.ok([...disposed.values()].every(n=>n===1),'double resource disposal');
});
