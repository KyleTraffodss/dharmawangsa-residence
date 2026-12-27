import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildWorld} from '../src/world/index.ts';
import {initialState} from '../src/game/household.ts';
import {SceneIndex} from '../src/game/scene.ts';
import {createEstateLOD,ESTATE_LOD_NEAR,ESTATE_LOD_FAR} from '../src/art/visuals/estate-lod.ts';
import {staticSectorKey} from '../src/art/visuals/surfaces.ts';
import {makeVehicleVisuals} from '../src/art/vehicles/index.ts';

test('native estate shells use exclusive instanced far proxies on Low with bounds hysteresis; High/Ultra keep detail',()=>{
  const world=buildWorld(),scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const keys=['01','02','03','04','05','06','clubhouse'];
  const details=new Map(keys.map(k=>{const g=new T.Group();scene.add(g);return [k,g]}));
  const lod=createEstateLOD(scene,world,{},details);
  const root=scene.getObjectByName('Estate far proxies (render only)');
  assert.ok(root);
  assert.equal(root.children.length,keys.length);
  const proxies=new Map(root.children.map(p=>[p.name.replace('Estate LOD ',''),p]));
  for(const k of keys){
    const p=proxies.get(k);
    assert.ok(p.children.length>0&&p.children.every(c=>c instanceof T.InstancedMesh&&c.count>0));
    assert.equal(p.visible,false);
  }
  const exclusive=()=>{for(const k of keys)assert.notEqual(details.get(k).visible,proxies.get(k).visible,k)};
  camera.position.set(10000,2,10000);lod.update(camera,'low');
  assert.deepEqual(lod.stats,{near:0,far:7});exclusive();
  for(const k of keys){
    const proxy=proxies.get(k),bounds=new T.Box3();
    for(const c of proxy.children)bounds.union(c.boundingBox);
    const z=(bounds.min.z+bounds.max.z)/2;
    const at=distance=>{camera.position.set(bounds.max.x+distance,2,z);lod.update(camera,'low');exclusive()};
    at(ESTATE_LOD_NEAR-1);assert.ok(details.get(k).visible);
    at((ESTATE_LOD_NEAR+ESTATE_LOD_FAR)/2);assert.ok(details.get(k).visible);
    at(ESTATE_LOD_FAR+1);assert.ok(proxy.visible);
    at((ESTATE_LOD_NEAR+ESTATE_LOD_FAR)/2);assert.ok(proxy.visible);
    at(ESTATE_LOD_NEAR-1);assert.ok(details.get(k).visible);
  }
  camera.position.set(10000,2,10000);
  for(const quality of ['high','ultra']){lod.update(camera,quality);assert.deepEqual(lod.stats,{near:7,far:0});exclusive()}
  let disposed=0;
  for(const p of proxies.values())for(const mesh of p.children)mesh.addEventListener('dispose',()=>disposed++);
  lod.dispose();assert.equal(root.parent,null);assert.ok(disposed>0);assert.ok([...details.values()].every(g=>g.visible));
});

test('static sector keys isolate wide slabs and separate sprawling zones; compact native zone stays grouped',()=>{
  const world=buildWorld(),zone=world.zones.find(z=>z.max[0]-z.min[0]<24&&z.max[2]-z.min[2]<24);
  assert.ok(zone);
  const p={id:'test.a',zone:zone.id,position:[0,0,0],size:[1,1,1],material:'oak'};
  assert.equal(staticSectorKey(p,world),zone.id);
  const unknown={...p,zone:'TEST_LARGE'};
  assert.notEqual(staticSectorKey(unknown,world),staticSectorKey({...unknown,position:[25,0,0]},world));
  assert.notEqual(staticSectorKey({...p,size:[30,1,2]},world),staticSectorKey({...p,id:'test.b',size:[30,1,2]},world));
});

const native=(world)=>new SceneIndex(world,Object.fromEntries(world.entities.map(e=>[e.id,initialState(e)])));
const cells=(v)=>Math.floor(v/2.5);
const brute=(all,x,z,r)=>all.filter(b=>cells(b.min[0])<=cells(x+r)&&cells(b.max[0])>=cells(x-r)&&cells(b.min[2])<=cells(z+r)&&cells(b.max[2])>=cells(z-r));
const ids=boxes=>[...boxes].map(b=>b.piece.id);
function bruteZone(scene,[x,y,z]){
  let best;
  for(const a of scene.zones){
    if(x<a.min[0]||x>a.max[0]||z<a.min[2]||z>a.max[2]||y<a.min[1]-.15||y>a.max[1]+.12)continue;
    if(!best||a.floor>best.floor)best=a;
  }
  return best;
}
test('cached native grid matches brute rectangular candidate and zone selection, preserves snapshot order and updates hinges',()=>{
  const world=buildWorld(),scene=native(world);
  const all=[...scene.around(0,0,200)];
  const points=[[-18,0,0],[0,0,19],[44,0,22],[60,0,-15],[68,.12,22],[91,-.6,21],[100,0,-30],[3,3,1]];
  for(let i=0;i<80;i++)points.push([((i*73)%150)-25,(i%4)*1.4,((i*37)%120)-50]);
  for(const [x,y,z] of points){
    const r=.41;const first=scene.around(x,z,r),saved=ids(first);
    assert.deepEqual([...saved].sort(),ids(brute(all,x,z,r)).sort());
    const second=scene.around(x,z,r);assert.notEqual(first,second);assert.deepEqual(ids(second),saved);
    first.clear();assert.deepEqual(ids(scene.around(x,z,r)),saved);
    assert.equal(scene.zoneAt([x,y,z]),bruteZone(scene,[x,y,z]));
  }
  const before=scene.broadphaseStats();assert.ok(before.hits>0&&before.cachedRectangles>0&&before.zoneCells>0);
  const door=world.entities.find(e=>e.kind==='hinge'&&e.id.startsWith('villa.'));
  assert.ok(door);
  const [x,,z]=door.position;
  const old=scene.around(x,z,2);scene.around(x,z,2);
  const misses=scene.broadphaseStats().misses;
  scene.states[door.id].current=1;scene.states[door.id].value=1;scene.update(door);
  const updated=scene.around(x,z,2);
  const allAfter=[...scene.around(0,0,200)];
  assert.deepEqual(ids(updated).sort(),ids(brute(allAfter,x,z,2)).sort());
  assert.ok(scene.broadphaseStats().misses>misses);
  assert.ok([...old].some(b=>b.entity===door&&!updated.has(b)));
  assert.ok(scene.broadphaseStats().cachedRectangles<=128);
});

test('far Low vehicle batches render occupied driver proxies; High clears far batch counts',()=>{
  const scene=new T.Scene(),visual=makeVehicleVisuals(scene);
  const car={id:'qa.ai',kind:'car',position:[60,0,0],yaw:0,speed:4,steering:.1,wheelRotation:.2,suspension:0,occupied:true,driver:'ai'};
  const cam={x:0,y:0,z:0};
  visual.update([car],cam,'low');
  const group=scene.getObjectByName('estate-vehicle-far-instances');assert.ok(group);
  const count=()=>group.children.reduce((s,m)=>s+m.count,0);
  const occupied=count();assert.ok(occupied>0);
  visual.update([{...car,occupied:false}],cam,'low');assert.ok(count()<occupied);
  visual.update([car],cam,'high');assert.equal(count(),0);
  visual.dispose();assert.equal(group.parent,null);
});

test('native road lighting fixtures have bounded unique physical poles and diffusers',()=>{
  const world=buildWorld();
  const street=world.entities.filter(e=>e.id.startsWith('estate.streetlamp.inspect.'));
  const park=world.entities.filter(e=>e.id.startsWith('facility.park.lamp.inspect.'));
  assert.equal(street.length,14);assert.equal(park.length,3);
  const byId=new Map(world.pieces.map(p=>[p.id,p]));
  const all=[...street,...park];
  assert.equal(new Set(all.map(e=>e.id)).size,17);
  for(const e of all){assert.ok(e.pieces.some(id=>id.endsWith('.diffuser')&&byId.has(id)));assert.ok(e.pieces.some(id=>id.endsWith('.pole')&&byId.get(id)?.collider))}
});

test('Low scale budget ignores duplicate timestamps and hidden intervals and recovers with hysteresis',async()=>{
  const {LowRenderBudget,LOW_INITIAL_SCALE,LOW_MIN_SCALE,LOW_MAX_SCALE}=await import('../src/art/visuals/low-budget.ts');
  const b=new LowRenderBudget();let now=0;assert.equal(b.scale,LOW_INITIAL_SCALE);
  const run=(n,dt,active=true)=>{for(let i=0;i<n;i++){now+=dt;b.sample(now,active);}};
  run(2,16);for(let i=0;i<80;i++)b.sample(now,true);assert.equal(b.scale,LOW_INITIAL_SCALE);
  run(70,60,false);assert.equal(b.scale,LOW_INITIAL_SCALE);
  run(18,60);assert.equal(b.scale,LOW_MIN_SCALE);
  run(60,60);assert.equal(b.scale,LOW_MIN_SCALE);
  b.suspend();run(50,20);assert.equal(b.scale,LOW_MIN_SCALE);
  run(160,20);assert.ok(b.scale>LOW_MIN_SCALE&&b.scale<=LOW_MAX_SCALE);
  run(3000,20);assert.equal(b.scale,LOW_MAX_SCALE);
  b.reset();assert.equal(b.scale,LOW_INITIAL_SCALE);
  assert.equal(b.sample(NaN,true),LOW_INITIAL_SCALE);
});

test('frame profile bounds samples, rejects invalid timings, and invalidates hidden intervals',async()=>{
  const {createFrameProfile}=await import('../src/game/frame-profile.ts');
  const p=createFrameProfile(2),row=rafMs=>({rafMs,inputMs:1,tickMs:2,audioMs:3,hudMs:4,renderCpuMs:5,frameCpuMs:15});
  assert.equal(p.snapshot().samples.rafMs,null);
  p.record(row(20));p.record(row(40));p.record(row(60));p.record(row(501));p.record(row(0));
  const s=p.snapshot();assert.equal(s.validFrames,2);assert.equal(s.droppedFrames,2);
  assert.deepEqual(s.samples.rafMs,{mean:50,median:50,p95:60,max:60});
  assert.equal(s.samples.renderCpuMs.mean,5);
  p.invalidate();assert.equal(p.snapshot().validFrames,0);assert.equal(p.snapshot().samples.rafMs,null);
});

test('Low surface quality removes only normal and roughness maps and restores same refs outside Low',async()=>{
  const {setSurfaceQuality}=await import('../src/art/visuals/surfaces.ts');
  const color=new T.Texture(),normal=new T.Texture(),rough=new T.Texture();
  const material=new T.MeshStandardMaterial({map:color,normalMap:normal,roughnessMap:rough,roughness:.6,metalness:.25,opacity:.5,transparent:true});
  const materials={test:material};
  setSurfaceQuality(materials,'high');assert.equal(material.normalMap,normal);assert.equal(material.roughnessMap,rough);
  setSurfaceQuality(materials,'low');assert.equal(material.map,color);assert.equal(material.normalMap,null);assert.equal(material.roughnessMap,null);
  const version=material.version;setSurfaceQuality(materials,'low');assert.equal(material.version,version);
  assert.equal(material.roughness,.6);assert.equal(material.metalness,.25);assert.equal(material.opacity,.5);assert.equal(material.transparent,true);
  setSurfaceQuality(materials,'ultra');assert.equal(material.normalMap,normal);assert.equal(material.roughnessMap,rough);
  setSurfaceQuality(materials,'low');setSurfaceQuality(materials,'medium');assert.equal(material.normalMap,normal);assert.equal(material.roughnessMap,rough);
  material.dispose();color.dispose();normal.dispose();rough.dispose();
});

test('fixed-scale profiling override requires explicit diagnostic and valid single decimal',async()=>{
  const {parsePerfScale}=await import('../src/art/visuals/low-budget.ts');
  assert.equal(parsePerfScale('?perf=1&perfScale=.85'),.85);
  assert.equal(parsePerfScale('?perf=1&perfScale=0.55'),.55);
  for(const query of ['?perfScale=.85','?perf=0&perfScale=.85','?perf=1&perfScale=.54','?perf=1&perfScale=.86','?perf=1&perfScale=NaN','?perf=1&perfScale=8e-1','?perf=1&perfScale=.6&perfScale=.7'])assert.equal(parsePerfScale(query),undefined,query);
});


test('fixed-scale profiling safely declines absent browser query APIs in the real VM module',async()=>{
  const {moduleFor}=await import('./mobile-viewport.fixture.mjs');
  const {parsePerfScale}=moduleFor('src/art/visuals/low-budget.ts',{URLSearchParams:undefined});
  assert.equal(parsePerfScale(''),undefined);
  assert.equal(parsePerfScale('?perf=1&perfScale=.85'),undefined);
  const browser=moduleFor('src/art/visuals/low-budget.ts',{URLSearchParams});
  assert.equal(browser.parsePerfScale('?perf=1&perfScale=.85'),.85);
});
