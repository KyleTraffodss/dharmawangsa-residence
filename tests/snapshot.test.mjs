import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {moduleFor,world,settings,environment,source} from './mobile-viewport.fixture.mjs';

const png=()=>new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aY1sAAAAASUVORK5CYII=','base64')],{type:'image/png'});
function timers(){
  let next=0;const active=new Map();
  return {active,setTimeout:(fn,ms)=>{const id=++next;active.set(id,{fn,ms});return id;},clearTimeout:id=>active.delete(id),
    fire(id){const entry=active.get(id);assert.ok(entry);active.delete(id);entry.fn();}};
}
function queueFixture(){
  const t=timers(),callbacks=[],calls=[];
  const {createSnapshotCapture,SNAPSHOT_TIMEOUT_MS}=moduleFor('src/render.ts',{Blob,setTimeout:t.setTimeout,clearTimeout:t.clearTimeout},{'./art/visuals.ts':{setupVisuals(){},mapSurface(){}}});
  const canvas={width:640,height:360,toBlob(fn,type){calls.push(type);callbacks.push(fn);}};
  return {t,callbacks,calls,canvas,queue:createSnapshotCapture(canvas),timeout:SNAPSHOT_TIMEOUT_MS};
}
test('one-shot capture waits for rendered frame, starts exactly one PNG encode and has no idle-frame work (unit stub)',async()=>{
  const {queue,calls,callbacks,t,timeout}=queueFixture();
  queue.rendered();assert.deepEqual(calls,[]);
  const p=queue.request();assert.equal(queue.needsFrame,true);assert.equal(timeout,8000);
  assert.deepEqual([...t.active.values()].map(x=>x.ms),[8000]);assert.deepEqual(calls,[]);
  await assert.rejects(queue.request(),/masih diproses/i);
  queue.rendered();assert.equal(queue.needsFrame,false);assert.deepEqual(calls,['image/png']);
  queue.rendered();assert.deepEqual(calls,['image/png']);
  await assert.rejects(queue.request(),/masih diproses/i);
  const expected=png();callbacks[0](expected);assert.equal(await p,expected);assert.equal(t.active.size,0);
  queue.rendered();assert.equal(calls.length,1);
  const again=queue.request();queue.rendered();assert.equal(calls.length,2);callbacks[1](expected);
  assert.equal(await again,expected);queue.dispose();assert.equal(t.active.size,0);
});
test('capture handles invalid PNG result, missing camera, encoder exceptions, timeout, stale callback, cancel and dispose (unit stub)',async()=>{
  const {queue,callbacks,canvas,t}=queueFixture();
  for(const bad of [null,new Blob([],{type:'image/png'}),new Blob(['x'],{type:'image/jpeg'})]){
    const p=queue.request();queue.rendered();callbacks.at(-1)(bad);await assert.rejects(p,/PNG/i);
    assert.equal(t.active.size,0);
  }
  canvas.width=0;const unavailable=queue.request();queue.rendered();await assert.rejects(unavailable,/belum siap/i);canvas.width=640;
  const original=canvas.toBlob;canvas.toBlob=()=>{throw Error('encoder failure');};
  const failed=queue.request();queue.rendered();await assert.rejects(failed,/encoder failure|tidak berhasil/i);canvas.toBlob=original;
  const expired=queue.request();queue.rendered();const old=callbacks.at(-1);t.fire([...t.active.keys()][0]);
  await assert.rejects(expired,/waktu tunggu/i);
  const fresh=queue.request();queue.rendered();const freshCallback=callbacks.at(-1);old(png());
  await assert.rejects(queue.request(),/masih diproses/i);const expected=png();freshCallback(expected);assert.equal(await fresh,expected);
  const cancelled=queue.request();queue.rendered();const stale=callbacks.at(-1);queue.cancel('context lost');await assert.rejects(cancelled,/context lost/);
  stale(expected);assert.equal(t.active.size,0);
  const closing=queue.request();queue.dispose();await assert.rejects(closing,/ditutup/i);await assert.rejects(queue.request(),/ditutup/i);
  assert.equal(t.active.size,0);
});
test('actual view wiring captures only after WebGL render and retains non-preserved drawing buffer; software loss fallback and dispose (unit renderer/canvas stubs)',async()=>{
  let now=1000,attrs,frameCount=0;const canvases=new Set(),events=[],t=timers(),host={clientWidth:320,clientHeight:180,append(c){canvases.add(c);}};
  class Canvas extends EventTarget{
    dataset={};style={};hidden=false;width=300;height=150;callbacks=[];
    getContext(kind,opts){if(kind==='webgl2'){attrs=opts;return {};}assert.equal(kind,'2d');return {putImageData:(image)=>{this.image=image;events.push('cpu-paint');}};}
    toBlob(fn,type){events.push('encode');assert.equal(type,'image/png');this.callbacks.push(fn);}
    remove(){canvases.delete(this);}
  }
  class RendererSpy{
    shadowMap={};constructor({canvas}){this.domElement=canvas;}
    setPixelRatio(r){this.ratio=r;}
    setSize(w,h){this.domElement.width=Math.floor(w*this.ratio);this.domElement.height=Math.floor(h*this.ratio);}
    render(){frameCount++;events.push('webgl-render');}
    dispose(){}
  }
  const {createView}=moduleFor('src/render.ts',{document:{createElement:()=>new Canvas()},matchMedia:()=>({matches:false}),devicePixelRatio:1,performance:{now:()=>now},Blob,setTimeout:t.setTimeout,clearTimeout:t.clearTimeout,ImageData:class{constructor(data,width,height){Object.assign(this,{data,width,height});}}},{
    three:{...T,WebGLRenderer:RendererSpy},'./art/visuals.ts':{setupVisuals:()=>({materials:{},update(){},dispose(){}}),mapSurface(){}}
  });
  const view=createView(host,world),frame=()=>view.render({eye:[0,1.6,0],yaw:0,pitch:0,environment,settings,objects:{},dt:1/60});
  try{
    assert.equal(attrs.preserveDrawingBuffer,false);assert.equal(view.mode,'webgl');
    frame();assert.deepEqual(events,['webgl-render']);events.length=0;
    const pending=view.captureSnapshot();assert.equal(view.needsSnapshotFrame,true);assert.deepEqual(events,[]);assert.equal(frameCount,1);
    frame();assert.equal(view.needsSnapshotFrame,false);assert.deepEqual(events,['webgl-render','encode']);const expected=png();view.canvas.callbacks[0](expected);assert.equal(await pending,expected);
    events.length=0;frame();assert.deepEqual(events,['webgl-render']);
    const gpu=view.canvas,lossPending=view.captureSnapshot();gpu.dispatchEvent(new Event('webglcontextlost',{cancelable:true}));
    await assert.rejects(lossPending,/grafis|terputus/i);assert.equal(view.mode,'canvas');assert.notEqual(view.canvas,gpu);
    events.length=0;const fallbackPending=view.captureSnapshot();frame();assert.deepEqual(events,['cpu-paint','encode']);view.canvas.callbacks[0](expected);assert.equal(await fallbackPending,expected);
    gpu.dispatchEvent(new Event('webglcontextrestored'));assert.equal(view.mode,'webgl');assert.equal(view.canvas,gpu);
    const disposed=view.captureSnapshot();view.dispose();await assert.rejects(disposed,/ditutup/i);await assert.rejects(view.captureSnapshot(),/ditutup/i);
    assert.equal(canvases.size,0);assert.equal(t.active.size,0);
  }finally{view.dispose();}
});
test('browser download helper creates actual anchor action in stub DOM, unique timestamped PNG names, delayed cleanup and rejects invalid data',()=>{
  const t=timers(),calls=[],urls=[],anchors=[];
  const doc={body:{append(a){calls.push('append');assert.equal(a.hidden,true);}},createElement(tag){assert.equal(tag,'a');const a={click(){calls.push('click');},remove(){calls.push('remove');}};anchors.push(a);return a;}};
  const fakeURL={createObjectURL(blob){assert.ok(blob instanceof Blob);const url='blob:stub-'+urls.length;urls.push(url);calls.push('url');return url;},revokeObjectURL(url){calls.push('revoke:'+url);}};
  const {downloadSnapshot}=moduleFor('src/game/snapshot.ts',{document:doc,URL:fakeURL,Blob,Date,setTimeout:t.setTimeout});
  const time=new Date(2026,11,28,3,4,5);
  assert.throws(()=>downloadSnapshot(new Blob([],{type:'image/png'}),time),/kosong|tidak valid/i);
  assert.throws(()=>downloadSnapshot(new Blob(['x'],{type:'image/jpeg'}),time),/kosong|tidak valid/i);
  assert.throws(()=>downloadSnapshot(png(),new Date(NaN)),/waktu/i);
  assert.equal(urls.length,0);
  for(const [i,name] of ['dharmawangsa-20261228-030405.png','dharmawangsa-20261228-030405-02.png'].entries()){
    assert.equal(downloadSnapshot(png(),time),name);assert.equal(anchors[i].download,name);assert.equal(anchors[i].href,urls[i]);
  }
  assert.deepEqual(calls,['url','append','click','remove','url','append','click','remove']);
  assert.deepEqual([...t.active.values()].map(x=>x.ms),[60000,60000]);
  for(const id of [...t.active.keys()])t.fire(id);
  assert.deepEqual(calls.slice(-2),urls.map(u=>'revoke:'+u));
  doc.createElement=()=>({click(){throw Error('blocked');},remove(){calls.push('remove-failed');}});
  assert.throws(()=>downloadSnapshot(png(),time),/blocked/);
  assert.deepEqual(calls.slice(-2),['revoke:blob:stub-2','remove-failed']);assert.equal(t.active.size,0);
});
test('actual game capture path invokes queued renderer and PNG downloader without OS screenshot API',()=>{
  const main=source('src/main.ts');
  assert.match(main,/captureSnapshot\s*\(\s*\)/);
  assert.match(main,/downloadSnapshot\s*\(/);
  assert.match(main,/F8/);
  assert.match(source('src/ui/index.ts'),/Ambil foto\s*\(PNG\)/);
});

test('camera outdoor depth range materially improves conventional 24-bit quantization while close interaction keeps .055 m plane',()=>{
 const {CAMERA_NEAR,CAMERA_CLOSE_NEAR,nearPlaneFor}=moduleFor('src/render.ts',{}, {'./art/visuals.ts':{setupVisuals(){},mapSurface(){}}});
 const zone={id:'GF_TEST',min:[-2,0,-2],max:[2,3,2],anchor:[0,0,0],floor:0,label:'room'};
 assert.equal(nearPlaneFor([0,1.65,0],[zone]),CAMERA_CLOSE_NEAR);
 assert.equal(nearPlaneFor([2.2,1.65,0],[zone]),CAMERA_CLOSE_NEAR);
 assert.equal(nearPlaneFor([40,1.65,0],[zone]),CAMERA_NEAR);
 assert.equal(nearPlaneFor([10,1.2,10],[],[{position:[10,0,10]}]),CAMERA_CLOSE_NEAR);
 assert.equal(CAMERA_CLOSE_NEAR,.055);assert.equal(CAMERA_NEAR,.12);
 // Evaluate real Three.js projection matrices, conventional normalised depth.
 const step=(near,far,z)=>{
  const camera=new T.PerspectiveCamera(55,1,near,far);
  const depth=d=>(new T.Vector3(0,0,-d).project(camera).z+1)*.5;
  return 1/((depth(z+.01)-depth(z))/.01*(2**24-1));
 };
 for(const far of [95,180,220]){
   const d=far-1,old=step(CAMERA_CLOSE_NEAR,far,d),now=step(CAMERA_NEAR,far,d);
   assert.ok(old/now>2.17&&old/now<2.19,JSON.stringify({far,old,now}));
 }
});
test('snapshot queue reports distinct frame wait and encoding wait, and cancelled callback cannot revive a request',async()=>{
 const {queue,t,callbacks}=queueFixture();
 const a=queue.request();t.fire([...t.active.keys()][0]);await assert.rejects(a,/frame kamera habis/i);
 const b=queue.request();queue.rendered();t.fire([...t.active.keys()][0]);await assert.rejects(b,/enkode PNG habis/i);
 const c=queue.request();queue.rendered();queue.cancel('hidden');await assert.rejects(c,/hidden/);
 callbacks.at(-1)(png());assert.equal(t.active.size,0);
});