import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import * as T from 'three';
import {createEstatePbr} from '../src/art/visuals/estate-pbr.ts';
import {estateSurfaceKey,mapSurface,splitCircuits} from '../src/art/visuals/surfaces.ts';
import {estateShadowAnchor} from '../src/art/visuals/atmosphere.ts';
import {assembleResidence,dynamicResolver} from '../src/render.ts';
import {buildWorld} from '../src/world/index.ts';
import {initialState} from '../src/game/household.ts';
import {ESTATE_DETAIL_LOTS} from '../src/world/estate-details/layout.ts';

const families={aLime:'plaster',aStone:'stone',aEave:'wood',aTimber:'wood',concrete:'concrete',asphalt:'asphalt',aFrame:'metal'};
const channels=['albedo-low','albedo','normal','roughness','ao'];
const uniqueFamilies=[...new Set(Object.values(families))];
const assetDir=new URL('../public/assets/materials/estate-realism/',import.meta.url);
const pngSignature=Buffer.from([137,80,78,71,13,10,26,10]);
const crcTable=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
const crc32=bytes=>{let c=0xffffffff;for(const n of bytes)c=crcTable[(c^n)&255]^(c>>>8);return (c^0xffffffff)>>>0;};

function decodePng(name,size,components){
 const bytes=readFileSync(new URL(name,assetDir));assert.ok(bytes.subarray(0,8).equals(pngSignature),name);
 let cursor=8,header=false,end=false;const chunks=[];
 while(cursor<bytes.length){
  assert.ok(cursor+12<=bytes.length,name+' chunk header');
  const len=bytes.readUInt32BE(cursor),stop=cursor+8+len,type=bytes.toString('ascii',cursor+4,cursor+8);
  assert.ok(stop+4<=bytes.length,name+' chunk bounds');
  assert.equal(bytes.readUInt32BE(stop),crc32(bytes.subarray(cursor+4,stop)),name+' CRC '+type);
  const data=bytes.subarray(cursor+8,stop);
  if(type==='IHDR'){
   assert.equal(cursor,8);assert.equal(len,13);assert.equal(data.readUInt32BE(0),size);assert.equal(data.readUInt32BE(4),size);
   assert.deepEqual([...data.subarray(8)],[8,components===3?2:0,0,0,0],name+' image format');header=true;
  }
  if(type==='IDAT'){assert.ok(header&&!end);chunks.push(data);}
  if(type==='IEND'){assert.equal(len,0);assert.equal(stop+4,bytes.length);end=true;}
  cursor=stop+4;
 }
 assert.ok(header&&end&&chunks.length,name+' missing PNG chunks');
 const stride=size*components,raw=inflateSync(Buffer.concat(chunks));
 assert.equal(raw.length,(stride+1)*size,name+' inflated size');
 const pixels=Buffer.alloc(stride*size);
 for(let y=0;y<size;y++){
  const row=y*stride,base=y*(stride+1),filter=raw[base];
  assert.ok(filter===1||filter===2,name+' unsupported procedural PNG filter');
  for(let x=0;x<stride;x++){
   const prior=filter===1?(x>=components?pixels[row+x-components]:0):(y?pixels[row+x-stride]:0);
   pixels[row+x]=(raw[base+x+1]+prior)&255;
  }
 }
 return {pixels,bytes:bytes.length};
}

test('six distinct original PBR families: 30 complete CRC-valid compressed PNGs with correct channels and nonconstant physical maps',()=>{
 const names=uniqueFamilies.flatMap(f=>channels.map(c=>f+'-'+c+'.png')).sort();
 assert.deepEqual(readdirSync(assetDir).filter(n=>n.endsWith('.png')).sort(),names);
 let bytes=0; const albedos=[];
 for(const family of uniqueFamilies){
  let full;
  for(const channel of ['albedo',...channels.filter(c=>c!=='albedo')]){
   const size=channel==='albedo'?1024:512,components=channel==='normal'?3:1;
   const name=family+'-'+channel+'.png',decoded=decodePng(name,size,components);bytes+=decoded.bytes;
   const p=decoded.pixels;let min=255,max=0;
   for(let i=0;i<p.length;i++){min=Math.min(min,p[i]);max=Math.max(max,p[i]);}
   assert.ok(max>min,name+' constant map');
   if(channel==='albedo'){full=p;albedos.push(p);}
   if(channel==='albedo-low')for(let y=0;y<512;y++)for(let x=0;x<512;x++){
    const at=y*2*1024+x*2;
    assert.equal(p[y*512+x],Math.round((full[at]+full[at+1]+full[at+1024]+full[at+1025])/4),name+' exact downsample');
   }
   if(channel==='normal')for(let i=0;i<p.length;i+=3){
    const [x,y,z]=[(p[i]-127.5)/127.5,(p[i+1]-127.5)/127.5,(p[i+2]-127.5)/127.5];
    assert.ok(z>0&&Math.abs(Math.hypot(x,y,z)-1)<.014,name+' invalid tangent normal');
   }
  }
 }
 for(let i=0;i<albedos.length;i++)for(let j=0;j<i;j++)assert.ok(!albedos[i].equals(albedos[j]),'duplicate surface family');
 assert.ok(bytes<8*1024*1024,'compressed on-disk asset budget exceeded: '+bytes);
});

function makeLoader(){
 const entries=new Map(),disposals=new Map();
 return {entries,disposals,load(url,onLoad,_progress,onError){
  assert.ok(!entries.has(url),'duplicate request '+url);
  const texture=new T.Texture();disposals.set(texture,0);
  texture.addEventListener('dispose',()=>disposals.set(texture,disposals.get(texture)+1));
  entries.set(url,{texture,complete:()=>onLoad(texture),fail:()=>onError(new Error('mock decode failure'))});return texture;
 }};
}
const uri=(f,c)=>'./assets/materials/estate-realism/'+f+'-'+c+'.png';

test('PBR loader caches six family fallbacks, lazily upgrades maps, tolerates decode failure and restores materials without double disposal',async()=>{
 const loader=makeLoader(),pbr=createEstatePbr(loader,8);
 const materials=Object.fromEntries(Object.keys(families).map(k=>[k,new T.MeshStandardMaterial({roughness:.71,color:0x9a9a9a})]));
 const original=new T.Texture(),originalNormal=new T.Texture(),originalRough=new T.Texture(),originalAO=new T.Texture();
 Object.assign(materials.aLime,{map:original,normalMap:originalNormal,roughnessMap:originalRough,aoMap:originalAO,aoMapIntensity:.8});
 const baselineColor=materials.aLime.color.getHex();
 assert.equal(pbr.bind(new T.MeshStandardMaterial(),'unknown'),false);
 for(const [k,m] of Object.entries(materials))assert.equal(pbr.bind(m,k),true);
 assert.equal(loader.entries.size,6);
 assert.equal(materials.aLime.map,original);
 assert.equal(materials.aLime.normalMap,null);
 let ready=false;const readyPromise=pbr.ready().then(()=>{ready=true;});
 await Promise.resolve();assert.equal(ready,false,'startup did not await diffuse');
 for(const f of uniqueFamilies)loader.entries.get(uri(f,'albedo-low')).complete();
 await readyPromise;
 for(const [k,m] of Object.entries(materials)){
  const low=loader.entries.get(uri(families[k],'albedo-low')).texture;
  assert.equal(m.map,low);assert.equal(low.colorSpace,T.SRGBColorSpace);assert.equal(low.channel,0);
  assert.equal(low.wrapS,T.RepeatWrapping);assert.equal(low.wrapT,T.RepeatWrapping);assert.ok(low.anisotropy<=2);
  assert.equal(m.normalMap,null);assert.equal(m.roughnessMap,null);assert.equal(m.aoMap,null);
  assert.deepEqual(low.repeat.toArray(),[1,1]);
 }
 assert.equal(materials.aEave.map,materials.aTimber.map);
 pbr.setLow(false);assert.equal(loader.entries.size,30);
 assert.equal(materials.aLime.map,loader.entries.get(uri('plaster','albedo-low')).texture);
 // Toggle back before decode to exercise asynchronous map supersession.
 pbr.setLow(true);
 for(const f of uniqueFamilies)for(const c of channels.filter(c=>c!=='albedo-low')){
  if(f==='metal'&&c==='normal')loader.entries.get(uri(f,c)).fail();
  else loader.entries.get(uri(f,c)).complete();
 }
 assert.equal(materials.aLime.normalMap,null);assert.equal(materials.aLime.aoMap,null);
 pbr.setLow(false);
 for(const [k,m] of Object.entries(materials)){
  const f=families[k];
  assert.equal(m.map,loader.entries.get(uri(f,'albedo')).texture);
  assert.equal(m.map.colorSpace,T.SRGBColorSpace);
  assert.equal(m.normalMap,f==='metal'?null:loader.entries.get(uri(f,'normal')).texture);
  assert.equal(m.roughnessMap,loader.entries.get(uri(f,'roughness')).texture);
  assert.equal(m.aoMap,loader.entries.get(uri(f,'ao')).texture);
  assert.equal(m.aoMapIntensity,.55);
  for(const tex of [m.normalMap,m.roughnessMap,m.aoMap].filter(Boolean)){
   assert.equal(tex.colorSpace,T.NoColorSpace);assert.equal(tex.channel,0);assert.deepEqual(tex.repeat.toArray(),[1,1]);
  }
  assert.equal(m.roughness,.71);
 }
 assert.equal(materials.aLime.color.getHex(),baselineColor);
 pbr.setLow(true);pbr.setLow(false);assert.equal(loader.entries.size,30);
 pbr.dispose();pbr.dispose();
 assert.equal(materials.aLime.map,original);assert.equal(materials.aLime.normalMap,originalNormal);
 assert.equal(materials.aLime.roughnessMap,originalRough);assert.equal(materials.aLime.aoMap,originalAO);assert.equal(materials.aLime.aoMapIntensity,.8);
 assert.ok([...loader.disposals.values()].every(n=>n===1));
 for(const entry of loader.entries.values())entry.complete();
 assert.equal(materials.aLime.map,original);assert.ok([...loader.disposals.values()].every(n=>n===1));
 const pendingLoader=makeLoader(),pending=createEstatePbr(pendingLoader,1),m=new T.MeshStandardMaterial();
 pending.bind(m,'aLime');const startup=pending.ready();pending.dispose();await startup;
 pendingLoader.entries.get(uri('plaster','albedo-low')).complete();
 assert.equal(m.map,null);assert.deepEqual([...pendingLoader.disposals.values()],[1]);
 const noRenderer=createEstatePbr(null,1);assert.equal(noRenderer.bind(m,'aLime'),false);await noRenderer.ready();noRenderer.dispose();
 for(const item of Object.values(materials))item.dispose();m.dispose();
});

test('estate material aliases stay out of authored house and native palette; real assembly selects alias with physical UV0',()=>{
 const world=buildWorld();const keys=Object.keys(families);
 const sample=world.pieces.filter(p=>keys.includes(p.material));
 assert.ok(sample.some(p=>p.id.startsWith('villa.'))&&sample.some(p=>!/^estate\.|^villa\.|^facility\./.test(p.id)));
 for(const p of sample){
  const estate=/^(estate|villa|facility)\./.test(p.id);
  assert.equal(estateSurfaceKey(p),estate?p.material+'@estate-pbr':p.material,p.id);
  assert.ok(world.palette[p.material],p.id);assert.ok(!p.material.endsWith('@estate-pbr'));
 }
 for(const prefix of ['estate.','villa.','facility.'])for(const k of keys)assert.equal(estateSurfaceKey({id:prefix+'fixture',material:k}),k+'@estate-pbr');
 assert.equal(estateSurfaceKey({id:'estate.fixture',material:'glass'}),'glass');
 const original=sample.find(p=>!(/^(estate|villa|facility)\./.test(p.id))&&p.material==='aLime');
 const estate=sample.find(p=>p.id.startsWith('villa.')&&p.material==='aLime');
 assert.ok(original&&estate);
 const m=new T.MeshStandardMaterial(),alias=new T.MeshStandardMaterial();
 const fixture={...world,pieces:[original,estate],entities:[]};
 const scene=new T.Scene(),{resolve,dynamic}=dynamicResolver(fixture);
 const assembled=assembleResidence(scene,fixture,{aLime:m,'aLime@estate-pbr':alias},resolve,dynamic);
 try{
  const seen=[];scene.traverse(o=>{if(o instanceof T.Mesh)seen.push(o.material);});
  assert.ok(seen.includes(m),'original was not rendered');assert.ok(seen.includes(alias),'estate alias was not used');
  assert.equal(assembled.stats.submitted,2);
 }finally{assembled.dispose();scene.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});m.dispose();alias.dispose();}
 for(const k of ['concrete','aFrame']){
  const p={id:'estate.uv-test',material:k,size:[2,1,2],position:[25,1,20]};
  const g=new T.BoxGeometry(...p.size);mapSurface(g,p,world);
  const uv=g.getAttribute('uv');assert.ok(uv.array.some(v=>Math.abs(v)>2),'not physical metre coordinates '+k);
  assert.ok([...uv.array].every(Number.isFinite));g.dispose();
 }
});

test('shadow anchor preserves authored house origin and follows estate on bounded 8m grid',()=>{
 for(const point of [[0,3],[-17,-14],[17,20],[0,19]])assert.deepEqual(estateShadowAnchor(...point),[0,3]);
 for(const [x,z] of [[48,-28],[103,33],[75,24],[88,-37]]){
  const [a,b]=estateShadowAnchor(x,z);
  assert.ok(Number.isInteger(a/8));assert.ok(Number.isInteger(b/8));assert.ok(Math.abs(a-x)<=4&&Math.abs(b-z)<=4);
 }
 assert.deepEqual(estateShadowAnchor(72.1,24.2),estateShadowAnchor(73.8,25.6));
});

const panes={
 A:[['front','glass-left.001'],['east','east-wall-glass.002']],
 B:[['front','front-window-glass.002'],['rear','rear-window-glass.002']],
 C:[['front','west-picture-glass.001'],['east','side-glass.002']]
};
function overlap(a,b,axis){return Math.min(a.position[axis]+a.size[axis]/2,b.position[axis]+b.size[axis]/2)-Math.max(a.position[axis]-a.size[axis]/2,b.position[axis]-b.size[axis]/2);}
test('all six villas have twelve real interior curtains, varied fabric/width, clear native collision volumes and six linked light circuits',()=>{
 const w=buildWorld(),byId=new Map(w.pieces.map(p=>[p.id,p]));
 const occupancy=w.pieces.filter(p=>/^villa\.\d{2}\.detail-occupancy-/.test(p.id));
 assert.equal(occupancy.length,104);
 assert.equal(new Set(occupancy.map(p=>p.id)).size,occupancy.length);
 const sets=[];
 for(const lot of ESTATE_DETAIL_LOTS){
  const prefix='villa.'+lot.id+'.',parts=occupancy.filter(p=>p.id.startsWith(prefix));
  assert.ok(parts.length>=13&&parts.every(p=>!p.collider),'collider or missing detail '+lot.id);
  const signature=[];
  for(const [panel,source] of panes[lot.type]){
   const cloth=byId.get(prefix+'detail-occupancy-'+panel+'-cloth.001'),glass=byId.get(prefix+source);
   const track=byId.get(prefix+'detail-occupancy-'+panel+'-track.001');
   assert.ok(cloth&&glass&&track,lot.id+' missing curtain or original glazing '+panel);
   assert.equal(glass.material,'glass');assert.ok(glass.collider);
   const normal=glass.size[0]<glass.size[2]?0:2,run=2-normal;
   assert.ok(cloth.size[normal]<=.034,'cloth is not flat and aligned');
   assert.ok(cloth.size[run]<glass.size[run],'curtain entirely blocks pane');
   assert.ok(overlap(cloth,glass,run)>=cloth.size[run]-.005,'cloth extends outside pane horizontally '+cloth.id);
   assert.ok(overlap(cloth,glass,1)>=cloth.size[1]-.005,'cloth extends outside pane vertically '+cloth.id);
   const gap=Math.abs(cloth.position[normal]-glass.position[normal])-(cloth.size[normal]+glass.size[normal])/2;
   assert.ok(gap>.001&&gap<.35,'curtain not separated near pane '+cloth.id+' gap '+gap);
   assert.equal(cloth.zone,glass.zone);
   assert.ok(w.palette[cloth.material]?.texture==='linen');
   signature.push([cloth.material,cloth.size[run]]);
   assert.ok(parts.filter(p=>p.id.startsWith(prefix+'detail-occupancy-'+panel+'-pleat.')).length>=3);
  }
  sets.push([lot.type,signature]);
  const circuit=w.entities.find(e=>e.id===prefix+'detail-occupancy-light');
  assert.ok(circuit);assert.equal(circuit.kind,'light');assert.equal(circuit.effect,'light');assert.equal(circuit.initial,Number(lot.id)%2);
  assert.equal(initialState(circuit).current,Number(lot.id)%2);
  assert.equal(circuit.pieces.length,2);
  const lamp=byId.get(prefix+'detail-occupancy-light-lens.001'),plate=byId.get(prefix+'detail-occupancy-light-switch.001');
  assert.ok(lamp&&plate);assert.deepEqual(new Set(circuit.pieces),new Set([lamp.id,plate.id]));
  assert.deepEqual(circuit.position,plate.position);
  assert.ok(w.palette[lamp.material].emissive);assert.ok(lamp.position[1]>2.8);
  for(const p of [lamp,plate]){assert.equal(p.parent,circuit.id);assert.equal(p.role,'FUNCTIONAL');}
 }
 for(const type of ['A','B','C']){
  const pair=sets.filter(p=>p[0]===type).map(p=>p[1]);assert.equal(pair.length,2);assert.notDeepEqual(pair[0],pair[1],type+' repeated occupancy');
 }
 for(const a of occupancy)for(const b of w.pieces){
  if(a.id===b.id)continue;
  assert.ok(![0,1,2].every(axis=>overlap(a,b,axis)>.001),'occupancy positive-volume overlap '+a.id+' / '+b.id);
 }
 splitCircuits(w);
 for(const lot of ESTATE_DETAIL_LOTS){
  const prefix='villa.'+lot.id+'.detail-occupancy-light',lens=byId.get(prefix+'-lens.001');
  assert.equal(lens.material,'estate.occupancy.diffuser@'+prefix);
  assert.ok(w.palette[lens.material].emissive);
 }
});
