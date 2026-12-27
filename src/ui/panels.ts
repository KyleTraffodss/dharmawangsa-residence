import {defaults, type GraphicsOverrides, type Quality, type Weather} from '../contract';
import {button,el,glyph,clock,skies} from './components';
import type {UICallbacks,UIView} from './types';

const pct=(v:number)=>Math.round(100*v)+'%';
function slider(label:string,value:number,min:number,max:number,step:number,format:(n:number)=>string,accept:(n:number)=>void){
  const wrapper=el('label','d-range');
  const input=el('input');input.type='range';input.min=String(min);input.max=String(max);input.step=String(step);input.value=String(value);
  const out=el('span','d-value',format(value));out.setAttribute('aria-hidden','true');
  input.setAttribute('aria-valuetext',format(value));input.setAttribute('aria-label',label);input.name=label;
  input.oninput=()=>{out.textContent=format(input.valueAsNumber);input.setAttribute('aria-valuetext',out.textContent);accept(input.valueAsNumber);};
  wrapper.append(el('span','',label),out,input);return wrapper;
}
function toggle(label:string,value:boolean,accept:(on:boolean)=>void){
  const wrapper=el('label','d-toggle');
  const input=el('input');input.type='checkbox';input.name=label;input.checked=value;
  input.onchange=()=>accept(input.checked);wrapper.append(el('span','',label),input);return wrapper;
}
function options<T extends string>(label:string,value:T,choices:Record<T,string>,accept:(key:T)=>void){
  const wrapper=el('label','d-toggle',label);const select=el('select');select.name=label;
  for(const key of Object.keys(choices) as T[]){
    const item=el('option','',choices[key]);item.value=key;select.append(item);
  }
  select.value=value;select.onchange=()=>accept(select.value as T);
  wrapper.append(select);return wrapper;
}
function graphicsPanel(draft:GraphicsOverrides|undefined,accept:(g:GraphicsOverrides)=>void){
  let g:GraphicsOverrides=draft?{...draft}:{enabled:false};
  const group=el('div','d-group d-graphics');
  const details=el('div','d-graphics-details');
  const update=(next:Partial<GraphicsOverrides>)=>{g={...g,...next};accept({...g});};
  const show=(enabled:boolean)=>{update({enabled});details.hidden=!enabled;};
  const select=(label:string,value:string|number|undefined,choices:Record<string,string>,change:(v:string)=>void)=>
    options<string>(label,value===undefined?'preset':String(value),{preset:'Ikuti preset',...choices},change);
  const numerics=(start:number,end:number,step:number,format:(n:number)=>string,current?:number)=>{
    const choices:Record<string,string>={};
    for(let n=start;n<=end;n+=step)choices[String(n)]=format(n);
    if(current!==undefined&&!Object.hasOwn(choices,String(current)))choices[String(current)]=format(current);
    return choices;
  };
  const bool=(label:string,value:boolean|undefined,change:(v:boolean|undefined)=>void,on='Aktif',off='Nonaktif')=>
    select(label,value===undefined?undefined:String(value),{true:on,false:off},x=>change(x==='preset'?undefined:x==='true'));
  const scaleChoices=numerics(50,150,5,n=>n+'%',g.renderScale===undefined?undefined:g.renderScale*100);
  group.append(el('h3','','Grafis lanjutan'),el('p','d-note','Preset di atas tetap menjadi dasar. Ubah hanya pengaturan yang kamu inginkan.'),toggle('Gunakan pengaturan custom',g.enabled,show));
  details.hidden=!g.enabled;
  details.append(
    select('Resolusi render',g.renderScale===undefined?undefined:g.renderScale*100,scaleChoices,x=>update({renderScale:x==='preset'?undefined:Number(x)/100})),
    bool('Resolusi adaptif',g.adaptiveResolution,x=>update({adaptiveResolution:x})),
    select('Batas FPS',g.fpsLimit,{'0':'Tanpa batas',30:'30 FPS',45:'45 FPS',60:'60 FPS',90:'90 FPS',120:'120 FPS'},x=>update({fpsLimit:x==='preset'?undefined:Number(x) as GraphicsOverrides['fpsLimit']})),
    el('p','d-note','VSync diatur oleh browser dan layar. Batas FPS mengatur ritme render, bukan mematikan VSync.'),
    select('Jarak pandang',g.viewDistance,numerics(60,220,20,n=>n+' m',g.viewDistance),x=>update({viewDistance:x==='preset'?undefined:Number(x)})),
    select('Jarak detail (LOD)',g.lodDistance,{near:'Dekat',balanced:'Seimbang',far:'Jauh',off:'Detail penuh'},x=>update({lodDistance:x==='preset'?undefined:x as GraphicsOverrides['lodDistance']})),
    select('Bayangan',g.shadows,{off:'Nonaktif',low:'Rendah',high:'Tinggi'},x=>update({shadows:x==='preset'?undefined:x as GraphicsOverrides['shadows']})),
    bool('Refleksi',g.reflections,x=>update({reflections:x})),
    select('Detail tekstur',g.textureQuality,{low:'Ringan',full:'Penuh'},x=>update({textureQuality:x==='preset'?undefined:x as GraphicsOverrides['textureQuality']})),
    bool('Anti-aliasing',g.antialias,x=>update({antialias:x})),
    el('p','d-note','Resolusi 100% mengikuti ukuran tampilan; pengaturan anti-aliasing berlaku setelah halaman dimuat ulang.'));
  group.append(details);
  return group;
}
export function settingsPanel(body:HTMLElement,footer:HTMLElement,v:UIView,cb:UICallbacks,back:()=>void){
  let s:typeof v.settings={...v.settings};if(s.graphics)s.graphics={...s.graphics};
  function render(){
    const camera=el('div','d-group');camera.append(el('h3','','Pandangan'));
    if(!v.fallback){
      camera.append(options<Quality>('Kualitas grafis',s.quality,{auto:'Otomatis',low:'Rendah',medium:'Sedang',high:'Tinggi',ultra:'Ultra'},x=>s.quality=x),
        el('p','d-note','Jika gerakan tersendat, turunkan kualitas grafis.'));
    } else camera.append(el('p','d-note',v.fallback));
    camera.append(
      slider('Sudut pandang horizontal',s.fov,70,110,1,n=>n+'°',n=>s.fov=n),
      slider('Kepekaan kamera',s.sensitivity,.25,2.5,.05,pct,n=>s.sensitivity=n),
      toggle('Balik arah vertikal',s.invertY,x=>s.invertY=x),
      toggle('Kurangi gerakan',s.reducedMotion,x=>s.reducedMotion=x));
    const ui=el('div','d-group');ui.append(el('h3','','Tampilan'),
      slider('Ukuran teks',s.textScale,1,1.4,.05,pct,n=>s.textScale=n),
      toggle('Titik bidik',s.reticle,x=>s.reticle=x),
      toggle('Selalu tampilkan kontrol sentuh',s.touch,x=>s.touch=x));
    const audio=el('div','d-group');audio.append(el('h3','','Suara'),
      slider('Utama',s.master,0,1,.01,pct,n=>s.master=n),
      slider('Suasana',s.ambience,0,1,.01,pct,n=>s.ambience=n),
      slider('Efek',s.sfx,0,1,.01,pct,n=>s.sfx=n),
      toggle('Bisukan semua',!!s.muted,x=>s.muted=x),
      toggle('Musik latar',!!s.music,x=>s.music=x));
    body.replaceChildren(camera,...(v.fallback?[]:[graphicsPanel(s.graphics,g=>s.graphics=g)]),ui,audio);
  }
  render();
  footer.append(button('Pulihkan bawaan',()=>{s={...defaults};render();},'d-line'),
    button('Terapkan',()=>{cb.settings({...s});back();},'d-primary'));
}
export function weatherPanel(body:HTMLElement,footer:HTMLElement,v:UIView,cb:UICallbacks,back:()=>void){
  const state={...v.environment};
  const presets=el('div','d-periods');
  const time=slider('Waktu',state.hour,0,23.983333333333334,1/60,n=>clock(n+.00001),n=>state.hour=n);
  const field=time.querySelector('input')!;
  for(const [label,h] of [['Pagi',7],['Siang',12],['Senja',17.75],['Malam',21]] as const){
    presets.append(button(label,()=>{field.value=String(h);field.dispatchEvent(new Event('input'));},'d-line'));
  }
  body.append(time,presets,toggle('Waktu terus berjalan',state.running,x=>state.running=x),
      options<Weather>('Cuaca',state.weather,skies,x=>state.weather=x));
  footer.append(button('Batal',back,'d-line'),button('Terapkan',()=>{cb.environment({...state});back();},'d-primary'));
}
export function floorMap(body:HTMLElement,v:UIView){
  const zones=v.zones??[];
  const current=zones.find(z=>z.id===v.zone);
  const upstairs=(id:string)=>id.startsWith('L2_');
  let upper=upstairs(v.zone??'');
  const strip=el('div','d-periods');const diagram=el('div','d-plan');
  const legend=el('ol','d-legend');
  const buttons=['Lantai 1','Lantai 2'].map((s,i)=>button(s,()=>{upper=i===1;repaint();},'d-line'));
  strip.append(...buttons);
  const env=el('p','d-note','Posisimu: '+(current?.label??'di luar ruangan'));
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('aria-hidden','true');
  const add=(tag:string,attrs:Record<string,number|string>)=>{
    const n=document.createElementNS(svg.namespaceURI,tag);
    for(const [name,value] of Object.entries(attrs))n.setAttribute(name,String(value));
    svg.append(n);return n;
  };
  function repaint(){
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(upper===(i===1))));
    svg.replaceChildren();legend.replaceChildren();
    const list=zones.filter(z=>upstairs(z.id)===upper).sort((a,b)=>a.id==='EXT_GARDEN'?-1:b.id==='EXT_GARDEN'?1:0);
    if(!list.length)return;
    const left=Math.min(...list.map(z=>z.min[0])),right=Math.max(...list.map(z=>z.max[0]));
    const back=Math.min(...list.map(z=>z.min[2])),front=Math.max(...list.map(z=>z.max[2]));
    const r=(right-left)/32;
    svg.setAttribute('viewBox',[left-1.5,back-1.5,right-left+3,front-back+3].join(' '));
    list.forEach((z,i)=>{
      const a=z.min,b=z.max,here=z.id===v.zone;
      // The gallery and balcony share one trigger bounding box. Use their
      // two real slab extents from A1; drawing the box hides the bedroom.
      const areas=z.id==='L2_HALL_BALCONY'
        ? [[-4,-2.5,8,0],[4,8,12,10]]:[[a[0],a[2],b[0],b[2]]];
      for(const [x0,z0,x1,z1] of areas){
        add('rect',{x:x0,y:z0,width:x1-x0,height:z1-z0,stroke:'#22231e','stroke-width':.13,
          fill:here?'#edd3a6':z.id==='EXT_GARDEN'?'#94a086':(z.id==='EXT_POOL'||z.id==='EXT_FACILITY_POOL')?'#9cc5c3':z.id==='EXT_STREET'?'#b7b59f':'#e6e3d6'});
        let x=(x0+x1)/2,y=z.id==='EXT_GARDEN'?z0+1.75:(z0+z1)/2;
        if(here&&v.position&&Math.hypot(v.position[0]-x,v.position[2]-y)<1.5*r)x=x0+(x1-x0)*.23;
        add('text',{x,y,dy:'.34em','font-size':1.5*r,'font-weight':'650','text-anchor':'middle',fill:'#191c17'}).textContent=String(i+1);
      }
      const item=el('li',here?'d-here':'',z.label);if(here)item.setAttribute('aria-current','location');legend.append(item);
    });
    // Schematic step traces and the actual gate → foyer axis.
    if(!upper)add('path',{d:'M0 17V6.8',stroke:'#eee8d3','stroke-width':1.8,'stroke-dasharray':'1 .2'});
    if(list.some(z=>z.id==='L2_HALL_BALCONY'||z.id==='GF_FOYER')){
      add('rect',{x:1.5,y:0,width:1.8,height:5.94,fill:'#baa27e',stroke:'#303427','stroke-width':.1});
      for(let i=1;i<22;i++)add('path',{d:'M1.5 '+(.27*i)+'h1.8',stroke:'#303427','stroke-width':.06});
    }
    if(v.position&&upper===upstairs(v.zone??'')){
      const [x,,y]=v.position;
      add('path',{d:'M0-1.3 1 1 0 .6 -1 1Z',fill:'#372712',stroke:'#fff','stroke-width':.18,
        transform:'translate('+x+' '+y+') rotate('+(-(v.yaw??0)*180/Math.PI)+') scale('+r+')'});
    }
  }
  repaint();diagram.append(svg,legend);const tip=el('p','d-note');
  tip.append(glyph('steps'),' Tangga ada di kanan setelah pintu utama. Kolam berada di sebelah kiri jalan masuk.');
  body.append(strip,env,diagram,tip);
}
