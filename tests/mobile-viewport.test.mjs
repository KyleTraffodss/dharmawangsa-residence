// Fast deterministic contracts. See mobile-viewport.md for DOM and Android checks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {parse} from 'postcss';
import * as THREE from 'three';
import {moduleFor,mountTouch,source,world,hosts,settings,environment} from './mobile-viewport.fixture.mjs';

const css=parse(source('src/screen.css')+'\n'+source('src/ui/residence.css'));
function declarations(selector,conditional=false){
  const values={};
  css.walkRules(rule=>{
    if(!rule.selectors.includes(selector))return;
    if(conditional ? rule.parent.name!=='supports' : rule.parent.type!=='root')return;
    rule.walkDecls(d=>{values[d.prop]=d.value;});
  });
  return values;
}
function needs(selector,expected){
  const got=declarations(selector);
  for(const [prop,value] of Object.entries(expected))assert.equal(got[prop],value,selector+' / '+prop);
}
test('M01 · no opaque paint on the held look plane, stick or full HUD; button feedback remains',()=>{
  // Guard against the original .d-ui .is-down rule, including in a media query.
  const rejectPaint=sheet=>sheet.walkRules(rule=>{
    for(const selector of rule.selectors){
      if(!/\.is-down\b|\.d-(?:look|touch|hud)\b/.test(selector))continue;
      if(/(?:button|\.d-pad)\.is-down\b/.test(selector))continue;
      rule.walkDecls(/^(?:background(?:-color|-image)?|box-shadow|backdrop-filter)$/,d=>{
        assert.match(d.value,/^(?:transparent|none)$/,selector+' paints '+d.prop+':'+d.value);
      });
    }
  });
  assert.throws(()=>rejectPaint(parse('.d-ui .is-down{background-color:#565343}')),/paints/);
  rejectPaint(css);
  needs('.d-ui .d-look.is-down',{background:'transparent','box-shadow':'none'});
  needs('.d-ui .d-look:active',{'-webkit-tap-highlight-color':'transparent'});
  assert.ok(declarations('.d-ui button.is-down')['background-color']);
  assert.ok(declarations('.d-ui .d-pad.is-down').background);
  assert.match(declarations('.d-stick').background,/^#[\da-f]{6}[0-9a-e][\da-f]$/i);
});

test('M02 · dynamic viewport and fallback cover one surface, with a single visible canvas',()=>{
  const meta=source('index.html').match(/<meta\s+name="viewport"[^>]*>/)?.[0]??'';
  for(const item of ['width=device-width','initial-scale=1','viewport-fit=cover'])assert.ok(meta.includes(item));
  assert.doesNotMatch(meta,/user-scalable\s*=\s*no|maximum-scale\s*=\s*1\b/);
  for(const tag of ['html','body'])needs(tag,{height:'100%',margin:'0',overflow:'hidden','overscroll-behavior':'none'});
  needs('#residence',{position:'fixed',inset:'0',width:'100%',height:'100%',overflow:'hidden'});
  assert.equal(declarations('#residence',true).height,'100dvh');
  for(const layer of ['#world','#interface','#world canvas','.d-ui','.d-hud','.d-touch','.d-look'])
    needs(layer,{position:'absolute',inset:'0'});
  needs('#world canvas',{width:'100%',height:'100%',display:'block','object-fit':'fill'});
  needs('#world canvas[hidden]',{display:'none'});
  for(const layer of ['#world','#world canvas','.d-look','.d-touch','.d-stick','.d-ui .d-pad'])
    needs(layer,{'touch-action':'none'});
  for(const layer of ['#interface','.d-ui','.d-clock','.d-reticle','.d-notice'])needs(layer,{'pointer-events':'none'});
  for(const layer of ['.d-stick','.d-look','.d-ui button'])needs(layer,{'pointer-events':'auto'});
  const left=declarations('.d-look').left;
  assert.match(left,/^\d+(?:\.\d+)?%$/);
  assert.ok(parseFloat(left)<=50,'right half must receive swipe input');
});

// Minimal event surface, not a DOM layout engine. Computed-style verification
// is separate so the normal Node test command needs no additional packages.
class Element extends EventTarget {
  children=[];style={};className='';hidden=false;
  classList={
    contains:k=>this.className.split(' ').includes(k),
    add:k=>{if(!this.classList.contains(k))this.className+=' '+k;},
    remove:k=>{this.className=this.className.split(' ').filter(s=>s!==k).join(' ');},
    toggle:(k,add)=>add?this.classList.add(k):this.classList.remove(k)
  };
  setAttribute(k,v){if(k==='class')this.className=v;}
  append(...items){this.children.push(...items);}
  replaceChildren(...items){this.children=items;}
  remove(){}
  querySelector(key){
    if(this.classList.contains(key.slice(1)))return this;
    for(const child of this.children){const match=child.querySelector(key);if(match)return match;}
  }
}
function input(){
  const window=Object.assign(new EventTarget(),{Event,document:{createElement:()=>new Element(),createElementNS:()=>new Element()}});
  return {...mountTouch(window,new Element()),window};
}

test('M03 · large held swipes cross the stick region; three simultaneous touches stay independent',()=>{
  const t=input(),{pointer,stick,look,pad,walker}=t;
  try{
    pointer(stick,'pointerdown',1,70,670);pointer(stick,'pointermove',1,70,580);
    assert.deepEqual(t.moves.at(-1),[0,1]);
    assert.equal(pointer(look,'pointerdown',2,370,300).defaultPrevented,true);
    pointer(pad,'pointerdown',3);
    assert.deepEqual(t.captures.map(([node,id])=>[node===look,id]),[[false,1],[true,2],[false,3]]);
    assert.deepEqual(t.keys,[['Space',true]]);
    pointer(look,'pointerdown',4,180,260);pointer(look,'pointermove',4,100,80);
    assert.equal(t.deltas.length,0);
    for(const [x,y] of [[2,790],[390,8],[0,850],[392,4]]){
      assert.equal(pointer(look,'pointermove',2,x,y).defaultPrevented,true);
      assert.ok(look.classList.contains('is-down'));
      assert.ok(walker.direction.every(Number.isFinite));
      assert.ok(Math.abs(walker.player.pitch)<Math.PI*.5);
      assert.deepEqual(t.moves.at(-1),[0,1]);
    }
    assert.deepEqual(t.deltas,[[-368,490],[388,-782],[-390,842],[392,-846]]);
    assert.ok(Math.abs(walker.player.yaw)>.01);
    pointer(pad,'pointerup',3);pointer(stick,'pointercancel',1);
    assert.deepEqual(t.keys.at(-1),['Space',false]);
    assert.deepEqual(t.moves.at(-1),[0,0]);assert.equal(stick.children[0].style.transform,'');
    pointer(look,'pointermove',2,284,100);assert.deepEqual(t.deltas.at(-1),[-108,96]);
    pointer(look,'pointerup',2);
    for(const node of [look,pad,stick])assert.ok(!node.classList.contains('is-down'));
  }finally{t.dispose();}
});

test('M04 · cancel, capture loss, pause and blur discard held input; next touch starts at its own origin',()=>{
  const t=input(),{pointer,stick,look,pad}=t;
  try{
    for(const end of ['pointercancel','lostpointercapture','blur','pause']){
      pointer(look,'pointerdown',2,240,150);pointer(stick,'pointerdown',1,79,625);pointer(pad,'pointerdown',3);
      if(end==='blur')t.window.dispatchEvent(new Event('blur'));
      else if(end==='pause'){t.paint('pause');t.paint('play');}
      else for(const [node,id] of [[look,2],[stick,1],[pad,3]])pointer(node,end,id);
      assert.deepEqual(t.moves.at(-1),[0,0]);assert.deepEqual(t.keys.at(-1),['Space',false]);
      for(const node of [look,pad,stick])assert.ok(!node.classList.contains('is-down'),end);
      const before=t.deltas.length;
      pointer(look,'pointermove',2,3,40);assert.equal(t.deltas.length,before);
      pointer(look,'pointerdown',7,700,70);pointer(look,'pointermove',7,688,84);
      assert.deepEqual(t.deltas.at(-1),[-12,14]);pointer(look,'pointerup',7);
    }
  }finally{t.dispose();}
});

// Real view code, Three camera and CPU raster. Replace only graphics hardware,
// scene dressing and the host's DOM size/clock. This does not exercise a GPU.
function viewFixture(accelerated){
  let time=1000;
  const canvases=new Set();
  const host={append:canvas=>canvases.add(canvas)};
  class Canvas extends EventTarget {
    dataset={};style={};hidden=false;width=300;height=150;
    getContext(kind){
      if(kind==='webgl2')return accelerated?{}:null;
      assert.equal(kind,'2d');
      return {putImageData:(image,x,y)=>{assert.deepEqual([x,y],[0,0]);this.image=image;}};
    }
    remove(){canvases.delete(this);}
  }
  class RendererSpy {
    shadowMap={};
    constructor({canvas}){this.domElement=canvas;}
    setPixelRatio(r){this.ratio=r;}
    setSize(w,h,style){
      assert.equal(style,false,'CSS should own viewport size');
      const c=this.domElement;
      c.css=[w,h];c.width=Math.floor(w*this.ratio);c.height=Math.floor(h*this.ratio);
    }
    render(scene,camera){this.domElement.camera=camera.clone();}
    dispose(){}
  }
  const {createView}=moduleFor('src/render.ts',{
    document:{createElement:()=>new Canvas()},matchMedia:()=>({matches:true}),devicePixelRatio:2.625,
    performance:{now:()=>time},
    ImageData:class {constructor(data,width,height){Object.assign(this,{data,width,height});}}
  },{
    three:{...THREE,WebGLRenderer:RendererSpy},
    './art/visuals.ts':{setupVisuals:()=>({materials:{},update(){},dispose(){}}),mapSurface(){}}
  });
  const scene={...world,pieces:[{id:'wall',zone:'exterior',position:[0,1.6,-4],size:[1.8,2,.5],material:'red'}],palette:{red:{color:'#ad3c20'}}};
  const view=createView(host,scene);
  function frame(w,h,yaw=0,pitch=0){
    Object.assign(host,{clientWidth:w,clientHeight:h});time+=200;
    view.render({eye:[0,1.6,0],yaw,pitch,environment,settings,objects:{},dt:1/60});
    const c=view.canvas;
    assert.deepEqual([...canvases].filter(x=>!x.hidden),[c]);
    assert.ok(Math.abs(c.width*h-c.height*w)<=Math.max(w,h),'backing aspect drift > one pixel');
    if(c.image){
      const {width,height,data}=c.image;
      assert.deepEqual([width,height,data.length],[c.width,c.height,4*c.width*c.height]);
      for(let i=3;i<data.length;i+=4)if(data[i]!==255)assert.fail('unpainted CPU pixel at '+(i-3)/4);
    }else{
      assert.deepEqual(c.css,[w,h]);
      assert.equal(c.camera.aspect,w/h);
      assert.ok(c.camera.projectionMatrix.elements.every(Number.isFinite));
    }
    return c;
  }
  return {view,frame,canvases};
}

test('M05 · real Canvas raster fills all pixels at 11 toolbar/rotation sizes and extreme view angles',()=>{
  const {frame,view,canvases}=viewFixture(false);
  try{
    assert.equal(view.mode,'canvas');
    for(const [w,h] of hosts){
      const c=frame(w,h);
      const i=4*(Math.floor(c.height/2)*c.width+Math.floor(c.width/2));
      const center=Array.from(c.image.data.slice(i,i+3));
      assert.ok(center[0]>center[1],'camera sees the red wall');
      const turned=frame(w,h,2.55,-1.38);
      assert.notDeepEqual(Array.from(turned.image.data.slice(i,i+3)),center);
      frame(w,h,-2.55,1.38);
    }
  }finally{view.dispose();}
  assert.equal(canvases.size,0);
});

test('M06 · real Three camera follows host through rotation; context loss/return replaces canvas once',()=>{
  const {frame,view,canvases}=viewFixture(true);
  try{
    assert.equal(view.mode,'webgl');
    for(const [w,h] of hosts)frame(w,h,1.2,-.6);
    const gpu=view.canvas,event=new Event('webglcontextlost',{cancelable:true});
    gpu.dispatchEvent(event);assert.equal(event.defaultPrevented,true);
    assert.equal(view.mode,'canvas');assert.equal(gpu.hidden,true);
    const backup=frame(915,412);
    assert.ok(backup.image);assert.notEqual(backup,gpu);
    frame(915,350);
    gpu.dispatchEvent(new Event('webglcontextrestored'));
    assert.equal(view.mode,'webgl');assert.equal(frame(915,350),gpu);
    assert.equal(canvases.size,1);
  }finally{view.dispose();}
  assert.equal(canvases.size,0);
});

test('M07 · keep the look finger captured as the HUD repaints and the host changes height and orientation',()=>{
  const t=input(),{pointer,stick,look,walker}=t;
  const {frame,view}=viewFixture(false);
  try{
    pointer(stick,'pointerdown',5,70,625);
    pointer(look,'pointerdown',6,350,280);
    let last=[350,280];
    for(const [w,h] of hosts.slice(0,8)){
      t.paint('play'); // repeated UI updates must not replace an active drag
      const point=[Math.round(.74*w),Math.round(.46*h)];
      pointer(look,'pointermove',6,...point);
      assert.deepEqual(t.deltas.at(-1),[point[0]-last[0],point[1]-last[1]]);
      assert.ok(look.classList.contains('is-down'));
      assert.ok(t.moves.at(-1)[1]>.9);
      frame(w,h,walker.player.yaw,walker.player.pitch);
      last=point;
    }
    assert.equal(t.captures.length,2);
    pointer(look,'pointerup',6);pointer(stick,'pointerup',5);
    assert.deepEqual(t.moves.at(-1),[0,0]);
  }finally{t.dispose();view.dispose();}
});
