/**
 * Render the project's software.ts against a memory-backed Canvas to inspect
 * its real pixel output. No browser, display timing, GL, CSS or UI is claimed.
 * Node >=24 for native strip-types and crc32.
 */
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {writeFileSync,readdirSync} from 'node:fs';
import {deflateSync,crc32} from 'node:zlib';
import {strict as assert} from 'node:assert';
import {createCanvasFallback} from '../../../src/software.ts';
import {buildWorld} from '../../../src/world/index.ts';
import {makeGame} from '../../../src/game/index.ts';
import {dynamicResolver} from '../../../src/render.ts';

const dest=new URL('../../../docs/environment/v2/',import.meta.url);
const captures={
 title:[[.15,2.35,23.1],[-.3,3.55,7.1]],
 pool:[[-1.24,1.63,12.45],[-7.53,2.42,7.24]],
 outside:[[.14,1.65,15.1],[-.24,3.41,6.8]],
 car:[[6.38,1.43,15.85],[9.44,.88,12]],
  office:[[2.981,5.437,-3.298],[-1.009,5.257,-6.019]],
  desk:[[.591,5.5,-4.293],[-1.733,4.943,-5.753]],
  living:[[-5.08,1.72,-1.286],[-8.81,2.391,4.5]],
  foyer:[[-.892,1.67,6.218],[.944,2.996,2.415]],
  lounge:[[-8.109,5.469,-.488],[-7.899,5.236,-4.813]],
  dining:[[-11.047,1.589,-.925],[-5.061,1.48,-5.711]],
  master:[[5.731,5.431,.751],[10.1,5.195,4.479]],
  closet:[[6.007,5.374,-2.971],[5.987,5.216,-5.707]],
  bath:[[9.941,5.407,-.665],[10.032,5.127,-5.892]],
  service:[[7.69,1.65,-3.19],[9.412,1.204,-6.933]]
};
const be=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b;};
const chunk=(tag,b)=>{const d=Buffer.concat([Buffer.from(tag),b]);return Buffer.concat([be(b.length),d,be(crc32(d))]);};
function encode(p){
  const raw=Buffer.from(p.data.buffer),rows=[];
  for(let i=0;i<p.height;i++)rows.push(Buffer.from([0]),raw.subarray(i*p.width*4,(i+1)*p.width*4));
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR',Buffer.concat([be(p.width),be(p.height),Buffer.from([8,6,0,0,0])])),
    chunk('IDAT',deflateSync(Buffer.concat(rows))),chunk('IEND',Buffer.alloc(0))]);
}
let pixels,count=0;
globalThis.ImageData=class ImageData{constructor(data,width,height){this.data=data;this.width=width;this.height=height;}};
// Decode local, licensed WebPs for a receiver-independent check. Only the
// texture decode is emulated; scene, raster, lights and projection are live.
const maps=new Map();
const list=readdirSync(new URL('../../../public/assets/environment/',import.meta.url)).filter(x=>x.endsWith('-color.webp')).sort();
const raw=execFileSync('python',['-B','-c',`
from pathlib import Path
from PIL import Image
import sys
for f in sorted(Path('public/assets/environment').glob('*-color.webp')):
 sys.stdout.buffer.write(Image.open(f).convert("RGBA").resize((256,256),Image.Resampling.BILINEAR).tobytes())
`],{cwd:fileURLToPath(new URL('../../../',import.meta.url)),maxBuffer:4*1024*1024});
list.forEach((name,i)=>maps.set(name,new Uint8ClampedArray(raw.subarray(i*262144,(i+1)*262144))));
assert.equal(maps.size,10);
const decoded=new Set();
globalThis.Image=class LocalImage{
  set src(v){this.key=v.split('/').at(-1);assert(maps.has(this.key));this.onload();}
};
globalThis.document={createElement(){return {dataset:{},getContext(mode,opts){
  if(!opts.willReadFrequently)return {putImageData(p){pixels=p;count++;}};
  let key;
  return {
    drawImage(image,x,y,w,h){key=image.key;assert.equal(w,256);assert.equal(h,256);},
    getImageData(){assert(maps.has(key));decoded.add(key);return {data:maps.get(key)}}
  };
},remove(){}};}};

const w=buildWorld(),game=makeGame(w);await game.ready;
const host={clientWidth:576,clientHeight:396,append(){}};
const fallback=createCanvasFallback(host,w,dynamicResolver(w).resolve);
await fallback.ready;
const facts={method:'Actual software.ts with a memory-backed Canvas, no browser/GPU, 576x396 still, 48 measured camera motion frames per viewport. Ten actual WebP colour maps decoded at 256x256 using Pillow in memory. Render CPU cost excludes putImageData hardware transfer and display. Not measured game frame rates.',poses:{}};
for(const [id,[eye,at]] of Object.entries(captures)){
  const dx=at[0]-eye[0],dy=at[1]-eye[1],dz=at[2]-eye[2];
  const yaw=Math.atan2(-dx,-dz), pitch=Math.atan2(dy,Math.hypot(dx,dz));
  const input={eye,yaw,pitch,environment:{...game.environment,hour:id==='desk'?21:15.8},settings:game.settings,objects:game.objects,dt:1/60};
  const elapsed=[];
  for(let i=0;i<3;i++)fallback.render(input,true);
  for(let i=0;i<5;i++){
    const start=performance.now();
    fallback.render(input,true);
    elapsed.push(performance.now()-start);
  }
  elapsed.shift();elapsed.sort((a,b)=>a-b);
  const colorCount=new Set(new Uint32Array(pixels.data.buffer)).size;
  assert(colorCount>24,id+' lacks color information');
  const png=encode(pixels);
  writeFileSync(new URL('cpu-after-'+id+'.png',dest),png);
  facts.poses[id]={eye,at,yaw,pitch,colorCount,medianMs:+((elapsed[1]+elapsed[2])/2).toFixed(2)};
  console.log(id, facts.poses[id].medianMs,colorCount);
}
assert.equal(count,Object.keys(captures).length*8);
assert.equal(decoded.size,10);
facts.motion=[];
for(const [width,height] of [[390,740],[740,390],[1363,936]]){
  host.clientWidth=width;host.clientHeight=height;
  const times=[],view=captures.pool[0],yaw=facts.poses.pool.yaw;
  const input={eye:view,yaw,pitch:.05,environment:{hour:15.8,running:false,weather:'clear'},settings:game.settings,objects:game.objects,dt:1/60};
  for(let i=0;i<52;i++){
    input.yaw=yaw+Math.sin(i*.135)*.68;input.pitch=.08*Math.cos(i*.11);
    const t=performance.now();fallback.render(input,true);
    if(i>=4)times.push(performance.now()-t);
  }
  const motionSize=[pixels.width,pixels.height];
  times.sort((a,b)=>a-b);
  fallback.render(input,true);fallback.render(input,true);
  const stillSize=[pixels.width,pixels.height];
  assert(motionSize[0]*motionSize[1]<stillSize[0]*stillSize[1]);assert(Math.abs(width/height-pixels.width/pixels.height)<.02);
  facts.motion.push({viewport:[width,height],motionSize,stillSize,n:times.length,medianMs:+times[24].toFixed(2),p95Ms:+times[45].toFixed(2)});
}
console.log('swipes',facts.motion);


writeFileSync(new URL('cpu-after.json',dest),JSON.stringify(facts,null,2)+'\n');
fallback.dispose();game.dispose();
