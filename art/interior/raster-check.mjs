/** Deterministic depth, alpha, frame reset and crossing-plane regressions.
 * Isolated CPU timing excludes scene transforms, UI, input and upload. */
import { strict as assert } from 'node:assert';
import { writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { DepthRaster } from './fallback-raster.ts';
const raster=new DepthRaster();
const red=[245,0,0], blue=[0,0,235], green=[0,240,0];
const read=(buf,x,y,w=64)=>Array.from(buf.subarray((y*w+x)*4,(y*w+x)*4+4));
const flat=(z)=>[[-z,-z,z],[z,-z,z],[z,z,z],[-z,z,z]];
const diagonal=[[-1,-1,1],[5,-5,5],[5,5,5],[-1,1,1]];
const reset=()=>raster.begin(64,64,32,.5,false,false);
for(const reverse of [true,false]){
  reset();
  raster.face(flat(2),blue,.5,2);
  if(reverse)raster.face(flat(2.5),red,1,2.5);
  raster.face(diagonal,green,1,3);
  if(!reverse)raster.face(flat(2.5),red,1,2.5);
  const buf=raster.finish();
  assert.deepEqual(read(buf,4,32),[0,240,0,255],'near section must hide glass');
  assert.deepEqual(read(buf,55,32),[122,0,118,255],'far section must sit behind glass');
  assert.deepEqual(read(buf,42,32),[0,120,118,255],'perspective-correct reciprocal depth');
}
reset();
raster.face(flat(3),red,1,3);
raster.face(flat(1),blue,.5,1);
raster.face(flat(2),green,.5,2);
const alpha=raster.finish();
for(let y=0;y<64;y++)for(let x=0;x<64;x++){
  assert.deepEqual(read(alpha,x,y),[61,60,118,255],'no shared-edge crack or duplicated blend');
}
reset();
raster.face([[0,0,1],[0,0,1],[0,0,1]],red,1,1);
assert.deepEqual(read(raster.finish(),0,0),[140,170,179,255]);
raster.begin(5,3,3,.76,true,true);
raster.face(flat(20),green,1,20);
assert.deepEqual(read(raster.finish(),2,1,5),[0,240,0,255]);
const seed=()=>{let n=60613;return ()=>((n=(n*1664525+1013904223)>>>0)/4294967296);};
const random=seed(),faces=[];
for(let i=0;i<9000;i++){
  const z=.12+random()*13,x=(random()-.5)*2.3,y=(random()-.5)*1.6;
  const a=.002+random()*.029,b=.003+random()*.022;
  const vertices=[[x*z,y*z,z],[(x+a)*z,y*z,z],[(x+a)*z,(y+b)*z,z]];
  if(i%3===0)vertices.push([x*z,(y+b)*z,z]);
  faces.push({vertices,alpha:i%61===0?.25:1,z,color:[Math.floor(random()*255),131,80]});
}
const samples=[];
for(let i=0;i<115;i++){
  const start=performance.now();
  raster.begin(576,396,288,.5,false,false);
  // Four full-screen overdraws are in addition to the small faces.
  for(let z=30;z>26;z--)raster.face(flat(z),red,1,z);
  for(const f of faces)raster.face(f.vertices,f.color,f.alpha,f.z);
  raster.finish();
  if(i>=15)samples.push(performance.now()-start);
}
samples.sort((a,b)=>a-b);
const report={method:'Node synthetic isolated depth stage only; excludes geometry transforms, browser upload, display and real gameplay.',node:process.version,width:576,height:396,faces:faces.length+4,iterations:samples.length,medianMs:+samples[50].toFixed(3),p95Ms:+samples[95].toFixed(3),depthAndAlpha:'pass'};
writeFileSync(new URL('../../docs/interior/raster-check.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(report);
