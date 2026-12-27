import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {activeGraphics,defaults,sanitizeGraphics} from '../src/contract.ts';
import {parseSave,SaveStore,sanitizeSettings} from '../src/game/index.ts';
import {createFramePacer} from '../src/game/frame-pacing.ts';
import {createEstateLOD,ESTATE_LOD_FAR} from '../src/art/visuals/estate-lod.ts';
import {buildWorld} from '../src/world/index.ts';
import {raw,session,checkPrior} from './v2-creative-audit-tools.mjs';
import {moduleFor,world,environment,source} from './mobile-viewport.fixture.mjs';

const custom={enabled:true,renderScale:.7,adaptiveResolution:false,fpsLimit:45,viewDistance:135,lodDistance:'near',shadows:'off',reflections:false,textureQuality:'low',antialias:false};
test('explicit custom graphics values are strictly sanitized, disabled controls stay inactive',()=>{
  assert.deepEqual(sanitizeGraphics(custom),custom);
  assert.notEqual(sanitizeGraphics(custom),custom);
  assert.deepEqual(sanitizeGraphics({...custom,renderScale:8,viewDistance:1}),{...custom,renderScale:1.5,viewDistance:60});
  assert.deepEqual(sanitizeGraphics({enabled:false,renderScale:0,viewDistance:999,reflections:false}),{enabled:false,renderScale:.5,viewDistance:220,reflections:false});
  assert.deepEqual(sanitizeGraphics({enabled:true,renderScale:NaN,viewDistance:Infinity,adaptiveResolution:'false',fpsLimit:25,lodDistance:'fake',shadows:'medium',reflections:0,textureQuality:'invalid',antialias:'on',unexpected:true}),{enabled:true});
  for(const v of [undefined,null,[],true,{}, {enabled:'true'},Object.create({enabled:true})])assert.equal(sanitizeGraphics(v),undefined);
  assert.equal(activeGraphics(defaults),undefined);
  assert.equal(activeGraphics({...defaults,graphics:{...custom,enabled:false}}),undefined);
  assert.deepEqual(activeGraphics({...defaults,graphics:custom}),custom);
});

test('legacy v1 retains exact settings; explicit graphics persist through save import/export and Residence restore',async t=>{
  const legacy=JSON.parse(raw),store=new SaveStore(),g=await session(t,false);
  assert.deepEqual(sanitizeSettings(legacy.settings),legacy.settings);
  assert.equal(Object.hasOwn(parseSave(legacy).settings,'graphics'),false);
  for(const graphics of [custom,{...custom,enabled:false},{enabled:true,fpsLimit:0,adaptiveResolution:false,antialias:true}]){
    const settings={...legacy.settings,graphics};
    const incoming=store.import(store.export({...legacy,settings}));
    assert.ok(incoming);assert.deepEqual(incoming.settings,settings);
    assert.ok(g.restore(incoming));assert.deepEqual(g.settings,settings);
    assert.deepEqual(store.import(store.export(g.snapshot())).settings,settings);
  }
  assert.ok(g.restore(store.import(raw)));
  assert.equal(Object.hasOwn(g.settings,'graphics'),false);
  assert.deepEqual(g.snapshot().settings,legacy.settings);
  checkPrior(g);
});

test('frame cap paces submissions with no burst catch-up and leaves unrestricted RAF uncapped',()=>{
  const p=createFramePacer();
  const submitted=(time,cap,playing=true)=>{if(!p.shouldRender(time,cap,playing))return false;p.recordSubmission(time);return true};
  assert.ok(submitted(0,30));assert.equal(submitted(16,30),false);assert.equal(submitted(32,30),false);assert.ok(submitted(34,30));
  assert.ok(submitted(1000,30));assert.equal(submitted(1001,30),false);
  p.reset();assert.ok(submitted(1010,0));assert.ok(submitted(1011,0));
  assert.equal(p.snapshot().submittedFrames,2);
  assert.ok(submitted(1100,60));assert.equal(submitted(1101,60),false);
});

test('actual custom estate LOD can shorten, extend, or disable distance downgrades without changing preset High',()=>{
  const w=buildWorld(),scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const keys=['01','02','03','04','05','06','clubhouse'];
  const details=new Map(keys.map(k=>{const g=new T.Group();scene.add(g);return [k,g]}));
  const lod=createEstateLOD(scene,w,{},details);
  try{
    const root=scene.getObjectByName('Estate far proxies (render only)');
    assert.ok(root);
    const proxy=root.children.find(p=>p.name==='Estate LOD 01');assert.ok(proxy);
    const bounds=new T.Box3();for(const c of proxy.children)bounds.union(c.boundingBox);
    camera.position.set(bounds.max.x+ESTATE_LOD_FAR*.8,2,(bounds.min.z+bounds.max.z)/2);
    lod.update(camera,'high','near');assert.ok(proxy.visible);assert.equal(details.get('01').visible,false);
    lod.update(camera,'high','off');assert.equal(proxy.visible,false);assert.ok(details.get('01').visible);
    lod.update(camera,'low','far');assert.equal(proxy.visible,false);
    camera.position.set(10000,2,10000);
    lod.update(camera,'low','off');assert.deepEqual(lod.stats,{near:7,far:0});
    lod.update(camera,'high');assert.deepEqual(lod.stats,{near:7,far:0});
  }finally{lod.dispose();}
});

test('actual renderer honors custom drawing resolution and camera far plane; initial AA comes from persisted settings',()=>{
  const host={clientWidth:800,clientHeight:400,append(){}};
  let attrs,renderer;
  class Canvas extends EventTarget {
    dataset={};style={};hidden=false;width=300;height=150;
    getContext(kind,options){assert.equal(kind,'webgl2');attrs=options;return {};}
    remove(){}
  }
  class RendererSpy {
    shadowMap={};
    constructor({canvas}){this.domElement=canvas;renderer=this;}
    setPixelRatio(r){this.ratio=r;}
    setSize(w,h,style){assert.equal(style,false);this.domElement.width=Math.floor(w*this.ratio);this.domElement.height=Math.floor(h*this.ratio);}
    render(scene,camera){this.camera=camera.clone();}
    dispose(){}
  }
  const {createView}=moduleFor('src/render.ts',{
    document:{createElement:()=>new Canvas()},matchMedia:()=>({matches:false}),devicePixelRatio:2.625,
    performance:{now:()=>1000}
  },{
    three:{...T,WebGLRenderer:RendererSpy},
    './art/visuals.ts':{setupVisuals:()=>({materials:{},update(){},dispose(){}}),mapSurface(){}}
  });
  const s={...defaults,quality:'high',graphics:custom};
  const view=createView(host,world,s);
  const frame=settings=>view.render({eye:[0,1.6,0],yaw:0,pitch:0,environment,settings,objects:{},dt:1/60});
  try{
    assert.equal(attrs.antialias,false);
    frame(s);assert.equal(renderer.ratio,.7);assert.equal(view.canvas.width,560);assert.equal(view.canvas.height,280);assert.equal(renderer.camera.far,135);assert.equal(renderer.shadowMap.enabled,false);
    frame({...s,graphics:{...custom,enabled:false}});assert.equal(renderer.ratio,1.45);assert.equal(renderer.camera.far,180);assert.equal(renderer.shadowMap.enabled,true);
  }finally{view.dispose();}
});

test('custom texture and adaptive choices affect native rendering budget and restore preset inheritance',async()=>{
  const {setSurfaceQuality}=await import('../src/art/visuals/surfaces.ts');
  const {LowRenderBudget}=await import('../src/art/visuals/low-budget.ts');
  const color=new T.Texture(),normal=new T.Texture(),rough=new T.Texture();
  const material=new T.MeshStandardMaterial({map:color,normalMap:normal,roughnessMap:rough});
  const materials={fixture:material};
  try{
    setSurfaceQuality(materials,'high',{enabled:true,textureQuality:'low'});
    assert.equal(material.map,color);assert.equal(material.normalMap,null);assert.equal(material.roughnessMap,null);
    setSurfaceQuality(materials,'low',{enabled:true,textureQuality:'full'});
    assert.equal(material.normalMap,normal);assert.equal(material.roughnessMap,rough);
    setSurfaceQuality(materials,'low',{enabled:false,textureQuality:'full'});assert.equal(material.normalMap,null);
    setSurfaceQuality(materials,'high');assert.equal(material.normalMap,normal);
    const budget=new LowRenderBudget();budget.reset(.7,.55,.65);
    let now=0;for(let i=0;i<900;i++){now+=16;budget.sample(now,true)}
    assert.equal(budget.scale,.7);
    budget.reset(.5,.5,.65);assert.equal(budget.scale,.5);
    for(let i=0;i<900;i++){now+=16;budget.sample(now,true)}
    assert.equal(budget.scale,.5);
  }finally{material.dispose();color.dispose();normal.dispose();rough.dispose();}
});

test('actual settings UI enables custom controls without injecting them into untouched legacy preferences',()=>{
  class Node{
    constructor(tag){this.tag=tag;this.children=[];this.attributes={};this.textContent='';}
    append(...children){this.children.push(...children);}
    replaceChildren(...children){this.children=children;}
    setAttribute(k,v){this.attributes[k]=v;}
  }
  const {settingsPanel}=moduleFor('src/ui/panels.ts',{document:{createElement:tag=>new Node(tag)}});
  const body=new Node('main'),footer=new Node('footer'),original=JSON.parse(raw).settings;
  const all=n=>[n,...n.children.flatMap(all)];
  const named=name=>all(body).find(n=>n.name===name);
  const submit=()=>all(footer).find(n=>n.tag==='button'&&n.children.some(c=>c.textContent==='Terapkan')).onclick();
  let applied;
  settingsPanel(body,footer,{settings:original},{settings:s=>applied=JSON.parse(JSON.stringify(s))},()=>{});
  submit();assert.deepEqual(applied,original);
  const toggle=named('Gunakan pengaturan custom');assert.ok(toggle);
  toggle.checked=true;toggle.onchange();
  for(const [name,value] of [['Resolusi render','70'],['Batas FPS','45'],['Anti-aliasing','false']]){
    const input=named(name);assert.ok(input);input.value=value;input.onchange();
  }
  submit();assert.deepEqual(applied.graphics,{enabled:true,renderScale:.7,fpsLimit:45,antialias:false});
  assert.equal(Object.hasOwn(original,'graphics'),false);
  const notices=all(body).map(x=>x.textContent).join(' ');
  assert.match(notices,/VSync diatur oleh browser/);assert.match(notices,/anti-aliasing berlaku setelah halaman dimuat ulang/i);
});

test('frame pacing in actual main loop occurs after simulation and before display submission',()=>{
  const main=source('src/main.ts');
  const gate=main.indexOf('framePacer.shouldRender');
  assert.ok(gate>0);
  const before=main.slice(0,gate),after=main.slice(gate);
  assert.match(before,/game\.step\(/);
  assert.match(after,/display\.render\(/);
});
