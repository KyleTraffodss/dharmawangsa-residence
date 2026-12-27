/**
 * Original procedural surface library for Dharmawangsa Residence.
 * No source images, external downloads, trademarks, or copied textures.
 * Deterministic toroidal material fields; all images use lossless PNG/zlib.
 * Albedos are neutral sRGB multipliers; other maps are linear scalar data,
 * and normals encode OpenGL tangent-space positive Y.
 * Run: node scripts/build-estate-pbr.mjs
 */
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const target = fileURLToPath(new URL('../public/assets/materials/estate-realism/', import.meta.url));
const FULL=1024, DETAIL=512;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const U8=v=>Math.round(clamp(v,0,255));
const wrap=(v,p)=>((v%p)+p)%p;
const smooth=t=>t*t*(3-2*t);
const mix=(a,b,t)=>a+(b-a)*t;
const dist=(t,center)=>Math.abs(wrap(t-center+.5,1)-.5);
const line=(t,c,width)=>1-smooth(clamp(dist(t,c)/width,0,1));
function hash(x,y,s) {
  let h=Math.imul(x+1,0x632be5ab)^Math.imul(y+1,0x85157af5)^Math.imul(s,0x9e3779b1);
  h=Math.imul(h^(h>>>16),0x7feb352d);
  h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967295;
}
// Periodic bilinearly interpolated value noise, including anisotropic grain.
function noise(u,v,s,nx,ny=nx) {
  const X=u*nx, Y=v*ny, ix=Math.floor(X), iy=Math.floor(Y);
  const tx=smooth(X-ix), ty=smooth(Y-iy);
  const x0=wrap(ix,nx), x1=wrap(ix+1,nx), y0=wrap(iy,ny), y1=wrap(iy+1,ny);
  return mix(mix(hash(x0,y0,s),hash(x1,y0,s),tx),mix(hash(x0,y1,s),hash(x1,y1,s),tx),ty);
}
const configs = [
  // Footprint in metres; wood grain follows v, whose span differs by mesh UV.
  {name:'plaster',span:[3.45,1.8],seed:11},
  {name:'stone',span:[2.6,2.6],seed:23},
  {name:'wood',span:[1.4,3.1],seed:37},
  {name:'concrete',span:[2.5,2.5],seed:41},
  {name:'asphalt',span:[2.1,2.1],seed:53},
  {name:'metal',span:[2,2],seed:67}
];
// Outputs: neutral albedo byte, relief (metres), roughness multiplier, AO.
function field(out,i,u,v,c) {
  const s=c.seed;
  const a=noise(u,v,s,5)-.5, b=noise(u,v,s+1,17)-.5;
  const d=noise(u,v,s+2,61)-.5, f=noise(u,v,s+3,211)-.5;
  let al=248, h=0, r=242, ao=255;
  switch(c.name) {
  case 'plaster': {
    const cloud=Math.max(0,noise(u,v,s+4,9,21)-.56)*2.3;
    const streak=Math.max(0,noise(u,v,s+5,43,7)-.64)*cloud;
    al=248+8*a+5*b+4*d+3*f-9*cloud-11*streak;
    h=.0012*b+.00065*d+.00034*f;
    r=245+6*a+7*d; ao=254-5*cloud-2*Math.max(0,-d);
    break;
  }
  case 'stone': {
    const strata=noise(u,v,s+4,13,31)-.5;
    const vein=Math.pow(Math.max(0,1-Math.abs(2*noise(u+.08*b,v,s+5,7,11)-1)*14),2);
    const pits=Math.pow(Math.max(0,(-f-.19)*3.2),2);
    al=245+12*a+9*b+10*d+5*f+7*strata-5*vein-9*pits;
    h=.0019*b+.00115*d+.0006*f-.00045*vein-.0009*pits;
    r=226+12*a+10*d+6*pits; ao=254-12*pits-3*vein;
    break;
  }
  case 'wood': {
    const warp=.009*noise(u,v,s+4,9,5);
    const g=noise(u+warp,v,s+5,105,6)-.5;
    const grain=noise(u+warp,v,s+6,244,13)-.5;
    const growth=noise(u+warp,v,s+7,28,4)-.5;
    const pores=Math.pow(Math.max(0,(-grain-.12)*2.7),2);
    al=245+14*growth+10*g+5*grain+3*b-6*pores;
    h=.0009*g+.00035*grain+.00025*growth-.00035*pores;
    r=225+10*growth+10*g; ao=254-9*pores;
    break;
  }
  case 'concrete': {
    const seam=.7*line(v,.24,.003)+.55*line(u,.54,.0026);
    const pores=Math.pow(Math.max(0,(-f-.21)*3.5),2);
    const wash=Math.max(0,noise(u,v,s+4,9,16)-.59);
    al=248+9*a+7*b+4*d+5*f-12*seam-10*pores-10*wash;
    h=.0011*b+.00065*d+.0005*f-.0018*seam-.0008*pores;
    r=245+6*a+6*d; ao=255-15*seam-11*pores;
    break;
  }
  case 'asphalt': {
    const agg=noise(u,v,s+4,319)-.5;
    const patch=smooth(clamp((noise(u,v,s+5,6,8)-.49)*3.5,0,1));
    const grain=Math.max(0,f+.08);
    al=243+8*a+5*b+7*d+17*agg+8*f-7*patch;
    h=.0006*b+.0007*d+.0012*agg+.00075*f;
    r=249+4*patch-5*grain; ao=254-11*Math.max(0,-agg);
    break;
  }
  case 'metal': {
    const brush=noise(u,v,s+4,194,8)-.5;
    const fine=noise(u,v,s+5,311,31)-.5;
    const water=Math.max(0,noise(u,v,s+6,75,8)-.69);
    al=249+4*a+3*b+4*brush+2*f-7*water;
    h=.00007*brush+.000045*f+.000025*fine;
    r=225+12*b+10*brush+8*water; ao=255-2*water;
    break;
  }
  }
  out.albedo[i]=U8(al); out.height[i]=h; out.rough[i]=U8(r); out.ao[i]=U8(ao);
}
const crcTable=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++) c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(bytes) { let c=0xffffffff;for(const v of bytes)c=crcTable[(c^v)&255]^(c>>>8);return(c^0xffffffff)>>>0; }
function chunk(type,data) {
 const t=Buffer.from(type,'ascii'), body=Buffer.concat([t,data]), header=Buffer.alloc(4), tail=Buffer.alloc(4);
 header.writeUInt32BE(data.length);tail.writeUInt32BE(crc32(body));return Buffer.concat([header,body,tail]);
}
function encodePng(w,h,channels,data) {
 const stride=w*channels, raw=Buffer.alloc((stride+1)*h), rowA=Buffer.alloc(stride), rowB=Buffer.alloc(stride);
 for(let y=0;y<h;y++){
  const p=y*stride,q=y*(stride+1); let scoreA=0,scoreB=0;
  for(let x=0;x<stride;x++){
   const v=data[p+x],left=x>=channels?data[p+x-channels]:0,above=y?data[p+x-stride]:0;
   const a=(v-left)&255,b=(v-above)&255;
   rowA[x]=a;rowB[x]=b;scoreA+=Math.min(a,256-a);scoreB+=Math.min(b,256-b);
  }
  const useSub=scoreA<=scoreB;raw[q]=useSub?1:2;(useSub?rowA:rowB).copy(raw,q+1);
 }
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=channels===3?2:0;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw,{level:6})),chunk('IEND',Buffer.alloc(0))]);
}
function readVerify(file,w,h,c,expected) {
 const b=readFileSync(file); if(!b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw Error('PNG signature: '+file);
 const stride=w*c; let pos=8, idat=[], hasEnd=false;
 while(pos<b.length){
  const n=b.readUInt32BE(pos), typ=b.toString('ascii',pos+4,pos+8), end=pos+8+n;
  if(end+4>b.length||b.readUInt32BE(end)!==crc32(b.subarray(pos+4,end)))throw Error('PNG CRC: '+file);
  const d=b.subarray(pos+8,end);
  if(typ==='IHDR'&&(d.readUInt32BE(0)!==w||d.readUInt32BE(4)!==h||d[8]!==8||d[9]!==(c===3?2:0)))throw Error('PNG format: '+file);
  if(typ==='IDAT')idat.push(d);if(typ==='IEND')hasEnd=true;pos=end+4;
 }
 const raw=inflateSync(Buffer.concat(idat)), decoded=Buffer.alloc(stride*h);
 if(!hasEnd||raw.length!==(stride+1)*h)throw Error('PNG stream: '+file);
 for(let y=0;y<h;y++){
  const p=y*stride,q=y*(stride+1),filter=raw[q];
  if(filter!==1&&filter!==2)throw Error('PNG filter: '+file);
  for(let x=0;x<stride;x++){
   const delta=filter===1?(x>=c?decoded[p+x-c]:0):(y?decoded[p+x-stride]:0);
   decoded[p+x]=(raw[q+x+1]+delta)&255;
  }
 }
 if(!decoded.equals(Buffer.from(expected)))throw Error('PNG decoded pixels: '+file);
 return {bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')};
}
function downsample(src) {
 const out=new Uint8Array(DETAIL*DETAIL);
 for(let y=0;y<DETAIL;y++)for(let x=0;x<DETAIL;x++){
  const i=(y*2)*FULL+x*2;out[y*DETAIL+x]=U8((src[i]+src[i+1]+src[i+FULL]+src[i+FULL+1])/4);
 }
 return out;
}
function normals(height,c) {
 const n=new Uint8Array(DETAIL*DETAIL*3), step=FULL/DETAIL;
 for(let y=0;y<DETAIL;y++)for(let x=0;x<DETAIL;x++){
   const sx=x*step,sy=y*step;
   const at=(ix,iy)=>height[wrap(iy,FULL)*FULL+wrap(ix,FULL)];
   const dx=(at(sx+step,sy)-at(sx-step,sy))/(2*c.span[0]/DETAIL);
   const dy=(at(sx,sy+step)-at(sx,sy-step))/(2*c.span[1]/DETAIL);
   const l=Math.hypot(dx,dy,1),i=(y*DETAIL+x)*3;
   n[i]=U8((.5-.5*dx/l)*255);n[i+1]=U8((.5+.5*dy/l)*255);n[i+2]=U8((.5+.5/l)*255);
 }
 return n;
}
mkdirSync(target,{recursive:true});
const receipts=[];
function save(c,suffix,w,h,channels,data){
 const fileName=c.name+'-'+suffix+'.png',file=join(target,fileName);
 writeFileSync(file,encodePng(w,h,channels,data));
 const receipt={file:fileName,width:w,height:h,channels,...readVerify(file,w,h,channels,data)};
 receipts.push(receipt);console.log(JSON.stringify(receipt));
}
for(const c of configs) {
 const count=FULL*FULL,out={albedo:new Uint8Array(count),height:new Float32Array(count),rough:new Uint8Array(count),ao:new Uint8Array(count)};
 for(let y=0;y<FULL;y++)for(let x=0;x<FULL;x++)field(out,y*FULL+x,(x+.5)/FULL,(y+.5)/FULL,c);
 save(c,'albedo',FULL,FULL,1,out.albedo);
 save(c,'albedo-low',DETAIL,DETAIL,1,downsample(out.albedo));
 save(c,'normal',DETAIL,DETAIL,3,normals(out.height,c));
 save(c,'roughness',DETAIL,DETAIL,1,downsample(out.rough));
 save(c,'ao',DETAIL,DETAIL,1,downsample(out.ao));
}
const bytes=receipts.reduce((n,r)=>n+r.bytes,0);
const digest=createHash('sha256').update(receipts.map(r=>r.file+':'+r.sha256).join('\n')).digest('hex');
console.log(JSON.stringify({files:receipts.length,bytes,sha256OfFileHashList:digest,source:'Original procedural fields; lossless PNG/zlib disk compression only'}));
