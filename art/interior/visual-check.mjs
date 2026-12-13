/**
 * Render the project's software.ts against a memory-backed Canvas to inspect
 * its real pixel output. No browser, display timing, GL, CSS or UI is claimed.
 * Node >=24 for native strip-types and crc32.
 */
import {writeFileSync} from 'node:fs';
import {deflateSync,crc32} from 'node:zlib';
import {strict as assert} from 'node:assert';
import {createCanvasFallback} from '../../src/software.ts';
import {buildWorld} from '../../src/world/index.ts';
import {makeGame} from '../../src/game/index.ts';
import {dynamicResolver} from '../../src/render.ts';

const dest=new URL('../../docs/interior/',import.meta.url);
const captures={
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
const canvas={dataset:{},getContext(){return {putImageData(p){pixels=p;count++;}}},remove(){}};
globalThis.document={createElement(){return canvas;}};
const w=buildWorld(),game=makeGame(w);await game.ready;
const host={clientWidth:576,clientHeight:396,append(){}};
const fallback=createCanvasFallback(host,w,dynamicResolver(w).resolve);
const facts={method:'Actual software.ts with a memory-backed Canvas, no browser/GPU, 576x396. Render CPU cost excludes putImageData hardware transfer and display. Not measured game frame rates.',poses:{}};
for(const [id,[eye,at]] of Object.entries(captures)){
  const dx=at[0]-eye[0],dy=at[1]-eye[1],dz=at[2]-eye[2];
  const yaw=Math.atan2(-dx,-dz), pitch=Math.atan2(dy,Math.hypot(dx,dz));
  const input={eye,yaw,pitch,environment:{...game.environment,hour:id==='desk'?21:15.8},settings:game.settings,objects:game.objects,dt:1/60};
  const elapsed=[];
  for(let i=0;i<5;i++){
    const start=performance.now();
    fallback.render(input,true);
    elapsed.push(performance.now()-start);
  }
  elapsed.shift();elapsed.sort((a,b)=>a-b);
  const colorCount=new Set(new Uint32Array(pixels.data.buffer)).size;
  assert(colorCount>24,id+' lacks color information');
  const png=encode(pixels);
  writeFileSync(new URL('software-'+id+'.png',dest),png);
  facts.poses[id]={eye,at,yaw,pitch,colorCount,medianMs:+((elapsed[1]+elapsed[2])/2).toFixed(2)};
  console.log(id, facts.poses[id].medianMs,colorCount);
}
assert.equal(count,Object.keys(captures).length*5);
writeFileSync(new URL('software-scenes.json',dest),JSON.stringify(facts,null,2)+'\n');
fallback.dispose();game.dispose();
