// State/material and effect harness. Runs under Node; deliberately not a
// substitute for WebGL device tests or a human gameplay walkthrough.
import * as T from 'three';
import {buildWorld} from '../../src/world/index.ts';
import {setupVisuals,mapSurface} from '../../src/art/visuals.ts';
import {initialState} from '../../src/game/household.ts';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {cpus} from 'node:os';
const repo=new URL('../../',import.meta.url);
const sha=data=>createHash('sha256').update(data).digest('hex');
const world=buildWorld(),scene=new T.Scene(),camera=new T.PerspectiveCamera(57,16/9,.055,95);
const states=Object.fromEntries(world.entities.map(e=>[e.id,initialState(e)]));
const pbr=new Set();
const report={scope:'No browser and no GPU draws. Local scene logic, asset bytes, geometry and repeat units. Timing is CPU-only for the A3 update, not game FPS.',node:process.version,three:T.REVISION,cpu:cpus()[0].model};
for(const p of world.pieces){
  const m=world.palette[p.material];assert.ok(m,p.id);
  if(m.texture)pbr.add(m.texture);
}
const maps=readFileSync(new URL('docs/environment/maps.csv',repo),'utf8').trim().split(/\r?\n/).slice(1);
let disk=0,est=0;
assert.equal(maps.length,30);
for(const row of maps){
  const [id,channel,w,path,n,,digest]=row.split(',');
  const bytes=readFileSync(new URL(path,repo));
  assert.equal(sha(bytes),digest,id+':'+channel);
  assert.equal(bytes.length,+n);assert.equal(bytes.toString('ascii',8,12),'WEBP');
  disk+=+n;est+=4*w*w*4/3;
}
const inks=readFileSync(new URL('docs/environment/sources.csv',repo),'utf8').trim().split(/\r?\n/).slice(1);
for(const row of inks){
  const [url,path,n,digest]=row.split(','),bytes=readFileSync(new URL(path,repo));
  assert.equal(sha(bytes),digest,url);assert.equal(bytes.length,+n);
}
report.maps={maps:maps.length,originals:inks.length,diskBytes:disk,estimatedRgba8WithMipsMiB:+(est/1048576).toFixed(2),sampledFamilies:[...pbr].sort()};
assert([...pbr].every(name=>['walnut','teak','limestone','marble','travertine','roof','asphalt','paver','linen','rug','grass','tile'].includes(name)));
let projected=0,totalUV=0;
for(const p of world.pieces){
  if(!world.palette[p.material].texture)continue;
  let g;
  if(p.vertices&&p.faces){
    g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p.vertices.flat(),3));
    const indices=[];
    for(const f of p.faces)for(let i=1;i<f.length-1;i++)indices.push(f[0],f[i],f[i+1]);
    g.setIndex(indices);g.computeVertexNormals();
    if(!p.smooth){g=g.toNonIndexed();g.computeVertexNormals();}
  }else if(p.shape==='sphere')g=new T.SphereGeometry(.5,10,8).scale(...p.size);
  else if(p.shape==='cylinder'||p.shape==='cone')g=new T.CylinderGeometry(p.shape==='cone'?0:.5,.5,1,10).scale(...p.size);
  else g=new T.BoxGeometry(...p.size);
  mapSurface(g,p,world);const data=g.getAttribute('uv');
  assert(data, p.id+' missing UVs');assert([...data.array].every(Number.isFinite),p.id+' non-finite UVs');
  totalUV+=data.count;projected++;g.dispose();
}
report.uvProjection={projected,coordinates:totalUV,notes:'Box proxy for bevels; actual mesh topology for custom shapes. Checks finite UVs, not a seam guarantee.'};
const start=performance.now(),visual=setupVisuals(scene,null,world);
await visual.ready;
report.setupMs=+(performance.now()-start).toFixed(3);
const env={hour:12,weather:'clear',running:false};
const step=(q='high',dt=1/60)=>visual.update(env,dt,camera,q,states);
camera.position.set(0,1.65,19);step();
const sky=scene.getObjectByName('Langit tropis'),rain=scene.getObjectByName('Hujan'),sun=scene.getObjectByName('Matahari');
const surface=scene.getObjectByName('Kolam • permukaan reflektif');
assert(sky&&rain&&sun&&surface);
const keyDay=sun.intensity,skyDay=sky.material.uniforms.top.value.getHexString();
assert(!rain.visible);assert.equal(surface.position.y,world.pool.surface);
const dayColor=scene.fog.color.getHexString();
env.hour=18;step();const keyDusk=sun.intensity;
env.hour=23;step();const keyNight=sun.intensity;assert(keyDay>keyDusk&&keyDusk>keyNight);assert.notEqual(scene.fog.color.getHexString(),dayColor);
env.weather='rain';for(let i=0;i<90;i++)step();
assert(rain.visible&&rain.material.uniforms.alpha.value>0);
const drops=rain.geometry.getAttribute('position');
for(let i=0;i<drops.count;i+=2){
  const x=drops.getX(i),z=drops.getZ(i);
  assert(!(Math.abs(x)<12.75&&Math.abs(z)<8.78));assert(!(x>3.7&&x<12.3&&z>7&&z<16.85));
  assert.equal(drops.getY(i),drops.getY(i+1));
}
report.sky={day:skyDay,sunIntensity:{day:keyDay,dusk:keyDusk,night:keyNight},coveredDropViolations:0,dropCount:drops.count/2};
camera.position.set(-5,-.74,12);step();assert.equal(scene.fog.density,.22);
camera.position.set(-5,1.61,9.42);step();assert(scene.fog.density<.06);
states['pool.lamp'].current=1;states['pool.pump'].current=.83;step('ultra');
assert.equal(surface.material.uniforms.lamp.value,1);assert.equal(surface.material.uniforms.pump.value,.83);
assert.equal(sun.shadow.mapSize.x,3072);
const poolLamp=visual.materials['garden.aqua@pool.lamp'];assert(poolLamp.emissiveIntensity>1);
states['pool.lamp'].current=0;step('low');assert.equal(poolLamp.emissiveIntensity,0);assert.equal(sun.shadow.mapSize.x,1024);
const water=world.entities.filter(e=>e.kind==='water');
for(const e of water){
  const prefix=e.effect==='sink'?'Isi • ':['tap','bath'].includes(e.effect)?'Aliran • ':'Tetes • ';
  const m=scene.getObjectByName(prefix+e.id);
  assert(m,e.id+' missing water visual');
  const state=states[e.id];state.current=1;state.fill=.54;step();
  assert(m.visible,e.id);if(e.effect==='sink')assert(m.position.y>e.position[1]);
  if(m.isInstancedMesh)assert(m.instanceMatrix.array.every(Number.isFinite));
  state.current=0;state.fill=0;step();assert(!m.visible,e.id);
}
const leaf=scene.children.filter(c=>c.isInstancedMesh&&c.name.startsWith('Kebun'));
report.effects={
  circuits:Object.keys(visual.materials).filter(x=>x.includes('@')).length,waterNodes:water.length,
  underWater:true,switchedPool:true,shadows:'1024 / 2048 / 3072',
  foliageBatches:leaf.length,foliageInstances:leaf.reduce((n,m)=>n+m.count,0),
  foliageTriangles:leaf.reduce((n,m)=>n+m.geometry.index.count/3*m.count,0),
  contactMasks:scene.getObjectByName('Kontak lantai').count,
};
assert.equal(leaf.length,7);
for(const m of leaf){
  assert(m.geometry.attributes.position.array.every(Number.isFinite));assert(m.geometry.attributes.normal.array.every(Number.isFinite));
  assert(m.instanceMatrix.array.every(Number.isFinite));
}
const canopy=world.pieces.find(p=>p.parent==='garden.parasol'&&p.shape==='mesh');
const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(canopy.vertices.flat(),3));
mapSurface(g,canopy,world);
const extent=()=>{g.computeBoundingBox();return g.boundingBox.getSize(new T.Vector3()).x;};
const opened=extent();
states['garden.parasol'].current=0;step();const folded=extent();
states['garden.parasol'].current=1;step();assert(Math.abs(opened-extent())<.001);assert(folded<opened*.2);
report.effects.parasolSpanM=[+opened.toFixed(3),+folded.toFixed(3)];
g.dispose();
const times=[];
for(let i=0;i<2400;i++){
  env.hour=(i%1440)/60;env.weather=['rain','clear','overcast'][Math.floor(i/320)%3];
  camera.position.set(Math.sin(i*.04)*11,1.65,Math.cos(i*.05)*13);
  const start=performance.now();step();const delta=performance.now()-start;if(i>=200)times.push(delta);
}
times.sort((a,b)=>a-b);
report.cpuOnly={samples:times.length,medianMs:+times[1100].toFixed(5),p95Ms:+times[2090].toFixed(5),worstMs:+times.at(-1).toFixed(4)};
visual.dispose();assert.equal(scene.children.length,0);
report.disposal='All A3 scene objects detached. No claim about driver memory.';
writeFileSync(new URL('docs/environment/art-audit.json',repo),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));

