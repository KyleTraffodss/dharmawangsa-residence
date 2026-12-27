import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {assembleResidence,dynamicResolver,estateDetailKey,compactEstateDetailKeys,isDistantDecorativeMotion,MOVING_DETAIL_NEAR,MOVING_DETAIL_FAR,SMALL_ACCESSORY_MAX_EXTENT,SMALL_ACCESSORY_NEAR,SMALL_ACCESSORY_FAR} from '../src/render.ts';
import {staticSectorKey,estateSurfaceKey} from '../src/art/visuals/surfaces.ts';
import {buildWorld} from '../src/world/index.ts';
import {createEstateLOD} from '../src/art/visuals/estate-lod.ts';
import {initialState} from '../src/game/household.ts';
import {SceneIndex} from '../src/game/scene.ts';
import {mergeStaticVisuals} from '../src/art/visuals/static-batcher.ts';

const near=(a,b,label)=>assert.ok(Math.abs(a-b)<1e-5,label+': '+a+' vs '+b);
const vector=(a,b,label)=>a.forEach((v,i)=>near(v,b[i],label+' '+i));
function mesh(parent,material,geometry=new T.BoxGeometry(),x=1,approved=true){
  const m=new T.Mesh(geometry,material);
  m.position.set(x,.5,1);
  if(approved!==undefined)m.userData.staticBatch=approved;
  parent.add(m);
  return m;
}
const meshes=root=>{const out=[];root.traverse(o=>{if(o instanceof T.Mesh)out.push(o)});return out};

test('static visual batches preserve parent-local transforms, per-vertex normals and UVs, material and shadow behavior; reversible',()=>{
  const root=new T.Group(),parent=new T.Group();
  root.add(parent);parent.position.set(8,2,-6);parent.rotation.y=.5;parent.scale.set(1.7,.8,1.2);
  const material=new T.MeshStandardMaterial({color:0x445566});
  const g=new T.BoxGeometry(1,1,1);
  const originals=[1,3,5].map((x,i)=>{
    const m=mesh(parent,material,g,x);m.rotation.set(.17*i,.43*i,.2*i);
    m.scale.set(1+i*.3,1.7-i*.1,1.2);m.castShadow=true;m.receiveShadow=true;
    m.layers.set(2);m.renderOrder=3;return m;
  });
  const childOrder=[...parent.children], originalPos=[...g.getAttribute('position').array];
  root.updateMatrixWorld(true);
  const expected=originals.map(m=>{
    const transformed=g.clone().applyMatrix4(m.matrix);
    const value=['position','normal','uv'].map(k=>[...transformed.getAttribute(k).array]);
    transformed.dispose();return value;
  });
  const result=mergeStaticVisuals(root,{sectorSize:100});
  assert.deepEqual(result.stats,{eligibleMeshes:3,mergedMeshes:3,batchCount:1,drawCallsSaved:2});
  assert.equal(parent.children.length,1);const merged=parent.children[0];
  assert.equal(merged.material,material);assert.equal(merged.castShadow,true);assert.equal(merged.receiveShadow,true);
  assert.equal(merged.layers.mask,1<<2);assert.equal(merged.renderOrder,3);assert.ok(merged.geometry.boundingBox);assert.ok(merged.geometry.boundingSphere);
  assert.equal(merged.geometry.index.count,originals.length*g.index.count);
  ['position','normal','uv'].forEach((key,k)=>{
    const expectedValues=expected.flatMap(v=>v[k]);const observed=[...merged.geometry.getAttribute(key).array];
    assert.equal(observed.length,expectedValues.length);vector(observed,expectedValues,key);
  });
  root.updateMatrixWorld(true);
  const point=new T.Vector3().fromBufferAttribute(merged.geometry.getAttribute('position'),0).applyMatrix4(merged.matrixWorld);
  root.updateMatrixWorld(true);originals[0].updateMatrix();
  const originalPoint=new T.Vector3().fromBufferAttribute(g.getAttribute('position'),0).applyMatrix4(originals[0].matrix).applyMatrix4(parent.matrixWorld);
  vector(point.toArray(),originalPoint.toArray(),'world point');
  assert.deepEqual([...g.getAttribute('position').array],originalPos);
  let mergedDisposed=0,sourceDisposed=0;
  merged.geometry.addEventListener('dispose',()=>mergedDisposed++);
  g.addEventListener('dispose',()=>sourceDisposed++);
  result.dispose();result.dispose();assert.deepEqual(parent.children,childOrder);
  assert.equal(merged.parent,null);assert.equal(mergedDisposed,1);assert.equal(sourceDisposed,0);
  g.dispose();material.dispose();
});

test('static visual merge excludes dynamic/unapproved, transparent, instanced, mirrored, morph and callback meshes; sectors, layers and material stay isolated',()=>{
  const root=new T.Group(),p=new T.Group(),otherParent=new T.Group();root.add(p,otherParent);
  const opaque=new T.MeshStandardMaterial(),other=new T.MeshStandardMaterial(),transparent=new T.MeshStandardMaterial({transparent:true,opacity:.4});
  const g=new T.BoxGeometry(),morph=g.clone();
  morph.morphAttributes.position=[g.getAttribute('position').clone()];
  const good=[1,2,3].map(x=>mesh(p,opaque,g,x));
  const outside=[mesh(p,opaque,g,41),mesh(p,other,g,4),mesh(p,opaque,g,5,false),mesh(p,transparent,g,6),mesh(p,opaque,morph,7),mesh(otherParent,opaque,g,1)];
  outside[2].userData.dynamic=true;
  const mirrored=mesh(p,opaque,g,8);mirrored.scale.x=-1;outside.push(mirrored);
  const callback=mesh(p,opaque,g,9);callback.onBeforeRender=()=>{};outside.push(callback);
  const raycast=mesh(p,opaque,g,9);raycast.raycast=()=>{};outside.push(raycast);
  const shadow=mesh(p,opaque,g,4);shadow.castShadow=true;outside.push(shadow);
  const layer=mesh(p,opaque,g,4);layer.layers.set(5);outside.push(layer);
  const unmarked=mesh(p,opaque,g,4);delete unmarked.userData.staticBatch;outside.push(unmarked);
  const instanced=new T.InstancedMesh(g,opaque,2);instanced.position.set(3,.5,1);instanced.userData.staticBatch=true;p.add(instanced);outside.push(instanced);
  const before=meshes(root).length;
  const result=mergeStaticVisuals(root,{sectorSize:12});
  try{
    assert.equal(result.stats.mergedMeshes,3);assert.equal(result.stats.batchCount,1);
    assert.equal(result.stats.drawCallsSaved,2);assert.equal(meshes(root).length,before-2);
    for(const m of good)assert.equal(m.parent,null,m.uuid);
    for(const m of outside)assert.ok(m.parent,m.uuid);
  }finally{result.dispose();instanced.dispose();g.dispose();morph.dispose();opaque.dispose();other.dispose();transparent.dispose();}
});

test('explicit immutable visual eligibility and vertex budget never merge unrelated parents or unapproved objects',()=>{
  const root=new T.Group(),p=new T.Group();root.add(p);
  const material=new T.MeshBasicMaterial(),g=new T.BoxGeometry();
  const approved=[1,2,3,4,5].map(x=>{const m=mesh(p,material,g,x);delete m.userData.staticBatch;m.name='approved';return m});
  const disallowed=mesh(p,material,g,6,false);disallowed.name='approved';
  const result=mergeStaticVisuals(root,{canBatch:m=>m.name==='approved',minMeshes:2,maxVertices:g.getAttribute('position').count*2});
  try{
    assert.equal(result.stats.mergedMeshes,4);assert.equal(result.stats.batchCount,2);assert.equal(result.stats.drawCallsSaved,2);
    assert.equal(approved.filter(m=>m.parent===null).length,4);assert.equal(disallowed.parent,p);
    assert.ok(meshes(root).filter(m=>m.name==='static-visual-batch').every(m=>m.geometry.getAttribute('position').count<=g.getAttribute('position').count*2));
  }finally{result.dispose();g.dispose();material.dispose();}
});

test('native render-only movable detail uses actual transformed AABB hysteresis; critical and High detail persist; collider identities unchanged',()=>{
  const full=buildWorld();
  const allStates=Object.fromEntries(full.entities.map(e=>[e.id,initialState(e)]));
  const native=new SceneIndex(full,allStates);
  const colliderIDs=()=>[...native.around(35,0,200)].map(b=>b.piece.id).sort();
  const before=colliderIDs();
  assert.ok(before.length>100);
  const snapshot=structuredClone(full);
  const zone='GF_FOYER',material='test';
  const pieces=[
    {id:'fixture.carry.a',zone,material,position:[0,1,0],size:[2,1,2],collider:true},
    {id:'fixture.carry.b',zone,material,position:[3,1,0],size:[2,1,2],collider:true},
    {id:'fixture.hinge',zone,material,position:[0,1,3],size:[1,2,.2],collider:true},
    {id:'fixture.curtain',zone,material,position:[0,1,5],size:[1,2,.2]},
    {id:'fixture.window',zone,material,position:[0,1,7],size:[1,1,.2]},
    {id:'fixture.exterior',zone:'EXT_POOL',material,position:[0,1,9],size:[1,1,1]},
    {id:'fixture.fixed.a',zone,material,position:[0,0,10],size:[1,1,1],collider:true},
    {id:'fixture.fixed.b',zone,material,position:[2,0,10],size:[1,1,1],collider:true}];
  const entities=[
    {id:'fixture.carry',zone,kind:'carry',label:'carry',position:[0,1,0],pieces:['fixture.carry.a','fixture.carry.b']},
    {id:'fixture.hinge',zone,kind:'hinge',label:'door',position:[0,1,3],pieces:['fixture.hinge']},
    {id:'fixture.curtain',zone,kind:'curtain',label:'curtain',position:[0,1,5],pieces:['fixture.curtain']},
    {id:'fixture.window',zone,kind:'slider',effect:'window',label:'window',position:[0,1,7],pieces:['fixture.window']},
    {id:'fixture.exterior',zone:'EXT_POOL',kind:'carry',label:'exterior',position:[0,1,9],pieces:['fixture.exterior']}];
  const fixture={...full,pieces,entities};
  assert.deepEqual(pieces.map(p=>isDistantDecorativeMotion(p,entities.find(e=>e.pieces.includes(p.id)))),[true,true,false,false,false,false,false,false]);
  const states=Object.fromEntries(entities.map(e=>[e.id,{value:0,current:0}]));
  const renderMaterial=new T.MeshStandardMaterial(),scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const {resolve,dynamic}=dynamicResolver(fixture);
  const batch=assembleResidence(scene,fixture,{test:renderMaterial},resolve,dynamic);
  try{
    const main=scene.getObjectByName('fixture.carry.a'),critical=entities.slice(1).map(e=>scene.getObjectByName(e.pieces[0]));
    assert.ok(main);assert.ok(critical.every(Boolean));assert.ok(main.geometry.index);
    assert.equal(batch.stats.submitted,8);assert.equal(batch.stats.eligibleDistanceDraws,1);
    assert.equal(batch.stats.fixedDraws,1);assert.equal(batch.stats.draws,6);
    const fixtureNative=new SceneIndex(fixture,states);
    const beforeFixture=[...fixtureNative.around(0,0,100)].map(b=>b.piece.id).sort();
    const at=(x,quality='low',override)=>{camera.position.set(x,2,0);batch.update(states,camera,quality,override);assert.ok(critical.every(m=>m.visible));};
    at(4+MOVING_DETAIL_FAR-.1);assert.ok(main.visible);assert.equal(batch.stats.movingDistanceHidden,0);
    at(4+MOVING_DETAIL_FAR+.1);assert.equal(main.visible,false);assert.equal(batch.stats.movingDistanceHidden,1);
    at(4+MOVING_DETAIL_NEAR+.1);assert.equal(main.visible,false);
    at(4+MOVING_DETAIL_NEAR-.1);assert.ok(main.visible);
    at(50,'high');assert.ok(main.visible);at(50,'ultra');assert.ok(main.visible);
    at(50);assert.equal(main.visible,false);at(50,'low','off');assert.ok(main.visible);
    at(4+MOVING_DETAIL_FAR*.8,'low','near');assert.equal(main.visible,false);
    at(4+MOVING_DETAIL_FAR*.8,'low','far');assert.ok(main.visible);
    at(50);assert.equal(main.visible,false);
    states['fixture.carry'].position=[50,1,0];at(50);assert.ok(main.visible);
    vector(main.position.toArray(),resolve(pieces[0],states).position,'mover live pose');
    fixtureNative.update(entities[0]);
    assert.deepEqual([...fixtureNative.around(0,0,100)].map(b=>b.piece.id).sort(),beforeFixture);
    assert.ok(fixtureNative.boxes.get('fixture.carry').every(b=>b.center[0]>=50));
    assert.deepEqual(colliderIDs(),before);assert.deepEqual(full,snapshot);
    assert.ok(batch.stats.movingHierarchyVisible<=batch.stats.movingDistanceVisible);
  }finally{batch.dispose();scene.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});renderMaterial.dispose();}
});

test('estate sector coalescing is bounded by physical cells, villa identity, storey and oversized slab isolation',()=>{
  const zone=(id,min,max,floor=0)=>({id,label:id,min,max,anchor:[0,floor,0],floor});
  const zones=[
    zone('VILLA_01_A',[0,0,0],[10,3,10]),zone('VILLA_01_B',[10,0,0],[20,3,10]),
    zone('VILLA_01_UP',[0,3,0],[20,6,10],3),zone('VILLA_02_A',[20,0,0],[40,3,10]),
    zone('EXT_ESTATE_ROAD',[0,0,0],[100,1,100]),zone('EXT_FACILITY_PARK',[0,0,0],[100,1,100]),
    zone('EXT_POOL',[0,0,0],[10,3,10])];
  const key=(id,zone,position=[1,0,1],size=[1,1,1])=>staticSectorKey({id,zone,position,size,material:'test'},{zones});
  assert.equal(key('villa.01.a','VILLA_01_A'),key('villa.01.b','VILLA_01_B'));
  assert.notEqual(key('villa.01.a','VILLA_01_A'),key('villa.01.up','VILLA_01_UP'));
  assert.notEqual(key('villa.01.a','VILLA_01_A'),key('villa.02.a','VILLA_02_A'));
  assert.equal(key('road','EXT_ESTATE_ROAD'),key('park','EXT_FACILITY_PARK'));
  assert.notEqual(key('road','EXT_ESTATE_ROAD'),key('park','EXT_FACILITY_PARK',[25,0,1]));
  assert.equal(key('pool','EXT_POOL'),'EXT_POOL');
  assert.notEqual(key('large.a','EXT_ESTATE_ROAD',[1,0,1],[30,1,2]),key('large.b','EXT_ESTATE_ROAD',[1,0,1],[30,1,2]));
});

test('Low small-accessory culling uses complete carry assemblies and restores all detail safely',()=>{
  assert.deepEqual([SMALL_ACCESSORY_MAX_EXTENT,SMALL_ACCESSORY_NEAR,SMALL_ACCESSORY_FAR],[.7,16,20]);
  const full=buildWorld(),zone='GF_FOYER',mk=(id,position,size,material='test',z=zone)=>({id,zone:z,material,position,size,collider:true});
  const pieces=[
    mk('tiny.a',[0,.3,0],[.4,.2,.4]),mk('tiny.b',[0,.6,0],[.4,.2,.4],'accent'),
    mk('wide.a',[-.8,.3,0],[.4,.2,.4]),mk('wide.b',[.8,.3,0],[.4,.2,.4],'accent'),
    mk('large.a',[0,.3,0],[1.2,.4,.4]),
    mk('mixed.a',[0,.3,0],[.4,.2,.4]),mk('mixed.b',[0,.6,0],[.4,.2,.4],'accent','EXT_POOL')
  ];
  const carry=(id,parts)=>({id,zone,kind:'carry',label:id,position:[0,.3,0],pieces:parts});
  const entities=[carry('tiny',['tiny.a','tiny.b']),carry('wide',['wide.a','wide.b']),carry('large',['large.a']),carry('mixed',['mixed.a','mixed.b'])];
  const fixture={...full,pieces,entities},snapshot=structuredClone(fixture);
  const states=Object.fromEntries(entities.map(e=>[e.id,{value:0,current:0}]));
  const test=new T.MeshStandardMaterial(),accent=new T.MeshStandardMaterial(),scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const {resolve,dynamic}=dynamicResolver(fixture),batch=assembleResidence(scene,fixture,{test,accent},resolve,dynamic);
  try{
    const named=ids=>ids.map(id=>scene.getObjectByName(id));
    const tiny=named(['tiny.a','tiny.b']),preserved=named(['wide.a','wide.b','large.a','mixed.a','mixed.b']);
    assert.ok([...tiny,...preserved].every(Boolean));assert.equal(batch.stats.smallAccessoryDraws,2);
    const at=(distance,quality='low',override)=>{camera.position.set(.2+distance,2,0);batch.update(states,camera,quality,override);};
    const tinyVisible=value=>{assert.ok(tiny.every(m=>m.visible===value));assert.equal(batch.stats.smallAccessoryDistanceHidden,value?0:2);};
    at(SMALL_ACCESSORY_FAR-.1);tinyVisible(true);
    at(SMALL_ACCESSORY_FAR+.1);tinyVisible(false);assert.ok(preserved.every(m=>m.visible),'larger/mixed carries shortened');
    at(SMALL_ACCESSORY_NEAR+.1);tinyVisible(false);
    at(SMALL_ACCESSORY_NEAR-.1);tinyVisible(true);
    at(SMALL_ACCESSORY_FAR+.1,'low','balanced');tinyVisible(false);
    at(SMALL_ACCESSORY_FAR+.1,'low','far');tinyVisible(true);
    at(SMALL_ACCESSORY_FAR*.7+.1,'low','near');tinyVisible(false);
    at(SMALL_ACCESSORY_NEAR*.7-.1,'low','near');tinyVisible(true);
    at(50);tinyVisible(false);
    at(50,'medium');tinyVisible(true);at(50,'high');tinyVisible(true);at(50,'ultra');tinyVisible(true);
    at(50,'low','off');tinyVisible(true);at(50);tinyVisible(false);
    states.tiny.position=[50,.3,0];at(50);tinyVisible(true);
    tiny.forEach((m,i)=>vector(m.position.toArray(),resolve(pieces[i],states).position,'live tiny pose'));
    assert.deepEqual(fixture,snapshot,'render policy changed native piece/entity geometry');
  }finally{batch.dispose();scene.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});test.dispose();accent.dispose();}
});

test('compact actual villa batches reduce opaque fixed submissions without losing triangles or transparent geometry',()=>{
 const w=buildWorld(),pieces=w.pieces.filter(p=>estateDetailKey(p)&&!p.id.startsWith('legacyvilla.')),fixture={...w,pieces};
 const {resolve,dynamic}=dynamicResolver(fixture);
 const materialKeys=[...new Set(pieces.map(estateSurfaceKey))];
 const materials={};
 for(const p of pieces)materials[estateSurfaceKey(p)]??=new T.MeshStandardMaterial({transparent:(w.palette[p.material]?.opacity??1)<1});
 const original=new Set(),expectedSeparate=[];
 for(const p of pieces){
  const m=materials[estateSurfaceKey(p)],cast=!m.transparent&&!['grass','terrain','soil','water'].includes(p.material)&&Math.max(...p.size)>.32;
  if(m.transparent||p.material==='water'){expectedSeparate.push(p);continue;}
  if(!dynamic.has(p.id))original.add([estateDetailKey(p),staticSectorKey(p,fixture),m.uuid,cast].join('/'));
 }
 const scene=new T.Scene(),batch=assembleResidence(scene,fixture,materials,resolve,dynamic);
 try{
  const compact=compactEstateDetailKeys(fixture);
  assert.deepEqual([...compact].sort(),['01','02','03','04','05','06','clubhouse']);
  assert.equal(batch.stats.submitted,pieces.length);assert.ok(batch.stats.fixedDraws<original.size*.85,
    JSON.stringify({before:original.size,after:batch.stats.fixedDraws}));
  assert.equal(batch.stats.separateDraws,expectedSeparate.length);
  for(const p of expectedSeparate){
    const mesh=scene.getObjectByName(p.id);assert.ok(mesh instanceof T.Mesh,p.id);
    assert.equal(mesh.material,materials[estateSurfaceKey(p)]);
  }
  let actual=0;scene.traverse(o=>{if(o instanceof T.Mesh)actual+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});
  // Current native pieces are rectangular authored boxes. If future villas
  // add shaped pieces, preserve the per-box baseline and explicit topology.
  const expected=pieces.reduce((sum,p)=>{
    if(p.shape==='mesh'&&p.faces?.length)return sum+p.faces.reduce((n,f)=>n+Math.max(0,f.length-2),0);
    if(!p.shape||p.shape==='box')return sum+12;
    let g;
    if(p.shape==='cylinder'||p.shape==='cone')g=new T.CylinderGeometry(p.shape==='cone'?0:.5,.5,1,p.smooth?16:10,1);
    else if(p.shape==='sphere')g=new T.SphereGeometry(.5,p.smooth?16:10,8);
    else if(p.shape==='bevel')g=new RoundedBoxGeometry(...p.size,2,Math.min(...p.size,.28)*.15);
    else g=new T.BoxGeometry(...p.size);
    const n=(g.index?.count??g.attributes.position.count)/3;g.dispose();return sum+n;
  },0);
  assert.equal(actual,expected,'native triangle topology changed');
  for(const [key,group] of batch.details){
    assert.ok(compact.has(key));
    const size=new T.Box3().setFromObject(group).getSize(new T.Vector3());
    assert.ok(size.x<=24.01&&size.z<=24.01,key);
  }
 }finally{batch.dispose();scene.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});for(const m of Object.values(materials))m.dispose();}
});

test('oversized prospective villa fails compact policy using rotated transformed bounds',()=>{
 const full=buildWorld(),pieces=[
  {id:'villa.01.a',zone:'VILLA_01_A',position:[0,1,0],size:[1,2,1],material:'test'},
  {id:'villa.01.b',zone:'VILLA_01_B',position:[20,1,0],size:[2,2,12],rotation:[0,Math.PI/2,0],material:'test'},
  {id:'villa.02.a',zone:'VILLA_02_A',position:[50,1,0],size:[1,2,1],material:'test'}
 ];
 assert.deepEqual([...compactEstateDetailKeys({...full,pieces})],['02']);
});
test('ten legacy villas preserve authored shell triangles at distance and restore native doors/interior on approach',()=>{
 const w=buildWorld(),pieces=w.pieces.filter(p=>p.id.startsWith('legacyvilla.'));
 const fixture={...w,pieces},materials={};
 for(const p of pieces)materials[estateSurfaceKey(p)]??=new T.MeshStandardMaterial({transparent:(w.palette[p.material]?.opacity??1)<1});
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),{resolve,dynamic}=dynamicResolver(fixture);
 const batch=assembleResidence(scene,fixture,materials,resolve,dynamic);
 const lod=createEstateLOD(scene,fixture,materials,batch.details);
 try{
  assert.equal(batch.details.size,10);
  const root=scene.getObjectByName('Estate far proxies (render only)');
  assert.equal(root.children.length,10);
  camera.position.set(10000,2,10000);lod.update(camera,'low');
  assert.deepEqual(lod.stats,{near:0,far:10});
  let nearTriangles=0,farTriangles=0,nearMeshes=0,farMeshes=0;
  for(const [key,detail] of batch.details){
   const id=key.slice(7),proxy=root.getObjectByName('Estate LOD '+key);
   assert.ok(proxy.visible&&!detail.visible,key);
   const triangles=o=>{let count=0;o.traverse(m=>{if(m instanceof T.Mesh)count+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;});return count;};
   nearTriangles+=triangles(detail);farTriangles+=triangles(proxy);
   nearMeshes+=detail.children.length;farMeshes+=proxy.children.length;
   const shell=pieces.filter(p=>p.id.startsWith('legacyvilla.'+id+'.')&&p.material.startsWith('garden.neighbor.')&&p.material!=='garden.neighbor.interior');
   const exact=shell.reduce((sum,p)=>sum+(p.shape==='mesh'?p.faces.reduce((n,f)=>n+Math.max(0,f.length-2),0):12),0);
   assert.equal(triangles(proxy),exact,key+' altered exterior triangles');
   assert.ok(proxy.children.every(m=>m instanceof T.Mesh&&!m.material.transparent));
   const bounds=new T.Box3().setFromObject(proxy);assert.ok(!bounds.isEmpty());
   const center=bounds.getCenter(new T.Vector3());
   camera.position.copy(center);lod.update(camera,'low');
   assert.ok(detail.visible&&!proxy.visible,key+' native detail did not restore');
   camera.position.set(10000,2,10000);lod.update(camera,'low');
  }
  assert.ok(farTriangles<nearTriangles);assert.ok(farMeshes<nearMeshes*.65);
  lod.update(camera,'high');assert.ok([...batch.details.values()].every(g=>g.visible));
  lod.update(camera,'ultra');assert.equal(lod.stats.near,10);
 }finally{lod.dispose();batch.dispose();scene.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});for(const m of Object.values(materials))m.dispose();}
});
test('hidden villa LOD descendants skip all moving transform resolves and refresh current pose on restoration',()=>{
 const full=buildWorld(),zone='VILLA_01_LIVING',p={id:'villa.01.fixture.hinge',zone,material:'test',position:[0,1,0],size:[1,2,.1],collider:true};
 const entity={id:'fixture.door',zone,kind:'hinge',label:'door',position:[0,1,0],pieces:[p.id]};
 const fixture={...full,pieces:[p],entities:[entity]},scene=new T.Scene(),material=new T.MeshStandardMaterial();
 let resolves=0,position=[0,1,0];
 const batch=assembleResidence(scene,fixture,{test:material},()=>{resolves++;return {position,rotation:[0,0,0]};},new Set([p.id]));
 try{
  const mesh=scene.getObjectByName(p.id),group=batch.details.get('01');
  assert.ok(mesh&&group);
  batch.update({});assert.equal(resolves,1);
  group.visible=false;position=[4,1,0];
  for(let i=0;i<10;i++)batch.update({});
  assert.equal(resolves,1);assert.equal(batch.stats.movingHierarchySkipped,1);
  group.visible=true;batch.update({});assert.equal(resolves,2);assert.equal(batch.stats.movingHierarchySkipped,0);
  assert.deepEqual(mesh.position.toArray(),position);
 }finally{batch.dispose();scene.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});material.dispose();}
});