import {button,el,glyph,clock,skies,actionId,actionName,type Glyph} from './components';
import type {UICallbacks,UIView} from './types';

function pressZone(node:HTMLElement,start:(e:PointerEvent)=>void,drag:(e:PointerEvent)=>void,end:()=>void){
  let id=-1;
  const cancel=()=>{if(id===-1)return;id=-1;node.classList.remove('is-down');end();};
  node.addEventListener('pointerdown',e=>{
    if(id!==-1||e.button!==0)return;
    e.preventDefault();e.stopPropagation();id=e.pointerId;
    try{node.setPointerCapture(id);}catch{/* Some embedded webviews do not support capture. */}
    node.classList.add('is-down');start(e);
  });
  node.addEventListener('pointermove',e=>{if(e.pointerId===id){e.preventDefault();drag(e);}});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])
    node.addEventListener(event,e=>{if((e as PointerEvent).pointerId===id)cancel();});
  return cancel;
}
function touchControls(host:HTMLElement,cb:UICallbacks){
  const reset:(()=>void)[]=[];
  const stick=el('div','d-stick'),thumb=el('i');
  stick.setAttribute('aria-label','Gerak');stick.setAttribute('role','img');stick.append(thumb);
  let x=0,y=0,r=0;
  const drive=(e:PointerEvent)=>{
    const dx=e.clientX-x,dy=e.clientY-y,dist=Math.max(r,Math.hypot(dx,dy));
    thumb.style.transform='translate('+dx/dist*r+'px,'+dy/dist*r+'px)';
    cb.move(dx/dist,-dy/dist);
  };
  reset.push(pressZone(stick,e=>{
    const b=stick.getBoundingClientRect();x=b.left+b.width/2;y=b.top+b.height/2;r=b.width*.33;drive(e);
  },drive,()=>{thumb.style.transform='';cb.move(0,0);}));
  let lx=0,ly=0;
  const look=el('div','d-look');look.setAttribute('aria-hidden','true');
  reset.push(pressZone(look,e=>{lx=e.clientX;ly=e.clientY;},e=>{cb.look(e.clientX-lx,e.clientY-ly);lx=e.clientX;ly=e.clientY;},()=>{}));
  function hold(label:string,icon:Glyph,code:string){
    const b=button(label,()=>{},'d-pad',icon,true);
    b.onclick=e=>{if(e.detail===0){cb.key(code,true);requestAnimationFrame(()=>cb.key(code,false));}};
    reset.push(pressZone(b,()=>cb.key(code,true),()=>{},()=>cb.key(code,false)));
    return b;
  }
  const pad=el('div','d-pad-group');
  const jump=hold('Lompat atau naik di air','up','Space'),dive=hold('Merunduk atau menyelam','down','KeyC');
  pad.append(jump,dive,hold('Berlari','run','ShiftLeft'));
  host.append(look,stick,pad);
  return ()=>reset.forEach(fn=>fn());
}

export function makeHUD(root:HTMLElement,cb:UICallbacks,key:(k:string)=>string){
  const hud=el('div','d-hud');root.append(hud);
  const reticle=el('div','d-reticle');reticle.setAttribute('aria-hidden','true');
  const pause=button('Jeda',cb.pause,'d-pause','pause',true);pause.title='Jeda (Esc)';
  const snapshot=cb.capture?button('Ambil foto (PNG)',cb.capture,'d-snapshot','photo',true):undefined;
  if(snapshot){snapshot.title='Ambil foto (PNG) - F8';snapshot.setAttribute('aria-keyshortcuts','F8');hud.classList.add('has-snapshot');}
  const status=el('div','d-clock');
  const prompt=el('div','d-prompt');prompt.setAttribute('aria-live','polite');prompt.setAttribute('aria-atomic','true');
  const carry=el('div','d-carry'),help=el('div','d-tutorial'),touch=el('div','d-touch');
  const mode=el('div','d-posture');
  const speed=el('div','d-vehicle-speed');speed.hidden=true;speed.setAttribute('aria-label','Kecepatan kendaraan');
  hud.append(touch,reticle,pause,...(snapshot?[snapshot]:[]),status,prompt,carry,help,mode,speed);
  let prev='',carried='',weather='',lastHelp='',lastMode='',isTouch=false,hiddenHelp=false;
  let cancel:(()=>void)|undefined;
  let editing=false;
  const tools=el('section','d-creative-edit');
  tools.hidden=true;tools.setAttribute('aria-label','Penataan perabot');
  const readout=el('div','d-creative-readout');
  const item=el('strong'),detail=el('span'),blocked=el('div','d-creative-error');
  blocked.setAttribute('role','status');readout.append(item,detail);
  const actions=el('div','d-creative-actions');
  tools.append(readout,blocked,actions);
  const history=el('div','d-creative-history');
  history.hidden=true;
  const undo=button('Urungkan',()=>cb.act('undo'),'d-undo','reset',true);
  undo.title='Urungkan (Ctrl+Z)';
  const redo=button('Ulangi',()=>cb.act('redo'),'d-redo','reset',true);
  redo.title='Ulangi (Ctrl+Shift+Z)';
  history.append(undo,redo);hud.append(history,tools);
  let lastLayout='',place:HTMLButtonElement|undefined;
  function editor(v:UIView,mobile:boolean){
    const e=v.creative;
    if(editing!==!!e?.editing){reset();editing=!!e?.editing;hud.classList.toggle('d-creative-active',editing);}
    tools.hidden=!editing;
    history.hidden=!e||editing||!!v.held||v.posture==='seated'||v.posture==='lying'||!e.canUndo&&!e.canRedo;
    undo.disabled=!e?.canUndo;redo.disabled=!e?.canRedo;
    if(!e?.editing)return;
    const specs=[
      ['place','Taruh','KeyE'],['rotate','Putar','KeyV'],['recolor','Warna','KeyX'],
      ['reset-placement','Asal','KeyF'],['cancel','Batal','KeyG']
    ];
    const layout=mobile?'touch':specs.map(s=>key(s[2])).join('/');
    if(lastLayout!==layout){
      lastLayout=layout;actions.replaceChildren();
      for(const [verb,label,code] of specs){
        const b=button(label,()=>cb.act(verb),verb==='place'?'d-use':'d-other');
        if(!mobile)b.prepend(el('kbd','',key(code)));
        if(verb==='place')place=b;
        if(verb==='reset-placement')b.title='Kembalikan posisi dan warna awal perabot';
        if(verb==='rotate')b.title='Putar 15°';
        actions.append(b);
      }
    }
    const info=(mobile?'Tuas':movementKeys())+' geser · '+e.angle+'° · '+e.finish;
    if(item.textContent!==e.editing)item.textContent=e.editing;
    if(detail.textContent!==info)detail.textContent=info;
    if(blocked.textContent!==e.reason)blocked.textContent=e.reason;
    blocked.hidden=!e.reason;if(place)place.disabled=!e.valid;
    tools.classList.toggle('d-creative-blocked',!e.valid);
  }
  const reset=()=>{cancel?.();};
  const movementKeys=()=>['KeyW','KeyA','KeyS','KeyD'].map(key).join('');
  function tutorial(v:UIView){
    const visible=v.help!==false&&!hiddenHelp;
    if(!visible){help.hidden=true;return;}
    const h=isTouch?'Geser tuas untuk berjalan. Usap sisi kanan untuk melihat. Ketuk aksi saat membidik benda.':
      movementKeys()+' untuk berjalan. Lihat sekitar dengan '+(v.locked?'tetikus':key('KeyQ')+'/'+key('KeyR')+' atau tombol panah')+'. Tekan '+key('KeyE')+' saat membidik benda.';
    help.hidden=false;
    if(h!==lastHelp){
      const close=button('Tutup panduan',()=>{hiddenHelp=true;help.hidden=true;cb.dismissHelp?.();},'d-close','close',true);
      help.replaceChildren(el('span','',h),close);lastHelp=h;
    }
  }
  function update(v:UIView){
    const shown=v.mode==='play';
    if(!shown){if(!hud.hidden){reset();prev=carried=lastMode='';prompt.replaceChildren();carry.replaceChildren();}if(v.mode==='title')hiddenHelp=false;hud.hidden=true;return;}
    hud.hidden=false;
    if(snapshot){
      const busy=!!v.captureBusy;
      const label=busy?'Mengambil foto...':'Ambil foto (PNG)';
      if(snapshot.disabled!==busy)snapshot.disabled=busy;
      if(snapshot.getAttribute('aria-busy')!==String(busy))snapshot.setAttribute('aria-busy',String(busy));
      if(snapshot.getAttribute('aria-label')!==label){snapshot.setAttribute('aria-label',label);snapshot.title=busy?label:label+' - F8';}
    }
    const mobile=v.touch??(v.settings.touch||matchMedia('(pointer:coarse)').matches);
    if(mobile!==isTouch){
      reset();cancel=undefined;touch.replaceChildren();isTouch=mobile;
      if(mobile)cancel=touchControls(touch,cb);
      hud.classList.toggle('d-mobile',mobile);
      prev='';carried='';
    }
    editor(v,mobile);
    const t=editing?undefined:v.target,hasTarget=!!t?.actions.length;
    reticle.hidden=editing||!v.settings.reticle;
    reticle.classList.toggle('is-active',hasTarget);
    const sky=v.environment, time=clock(sky.hour);
    const skyIcon=sky.weather==='clear'?sky.hour<5.5||sky.hour>=18.5?'moon':'sky':sky.weather;
    const where=v.zones?.find(z=>z.id===v.zone)?.label;
    const sign=time+skyIcon+where+!!v.creative;
    if(sign!==weather){
      status.replaceChildren();
      if(v.creative)status.append(el('strong','d-creative-badge','Kreatif'));
      status.append(glyph(skyIcon),el('span','',time));
      if(where)status.append(el('span','d-room',where));
      status.setAttribute('aria-label',[v.creative?'Kreatif':'',time,skies[sky.weather],where].filter(Boolean).join(', '));
      weather=sign;
    }
    const id=t?t.label+':'+t.index+':'+t.actions.map(a=>actionId(a)+actionName(a)).join('/')+':'+mobile+key('KeyE'):'';
    if(id!==prev){
      prev=id;prompt.replaceChildren();
      if(t&&hasTarget){
        const active=t.actions[t.index??0]??t.actions[0];
        if(mobile){
          prompt.append(el('span','d-object',t.label));
          const strip=el('div','d-choices');
          for(const a of t.actions)strip.append(button(actionName(a),()=>cb.act(actionId(a)),a===active?'d-use':'d-other'));
          prompt.append(strip);
        }else {
          const item=el('div','d-intent');
          item.append(el('kbd','',key('KeyE')),el('span','d-verb',actionName(active)),el('span','d-object',t.label));
          prompt.append(item);
          if(t.actions.length>1){
            const next=t.actions[((t.index??0)+1)%t.actions.length];
            prompt.append(el('span','d-alts','Gulir atau [ ]: '+actionName(next)+(t.actions.length>2?' +'+(t.actions.length-2):'')));
          }
        }
      }
    }
    prompt.hidden=!hasTarget;
    const held=v.held??'';
    if(held!==carried){
      carried=held;carry.replaceChildren();
      if(held){
        carry.append(el('span','d-object',held));
        const actions=[['KeyV','Putar'],['KeyG','Letakkan'],['KeyT','Lempar']];
        for(const [code,label] of actions){
          if(mobile)carry.append(button(label,()=>{cb.key(code,true);cb.key(code,false);},'d-other'));
          else{const item=el('span');item.append(el('kbd','',key(code)),' '+label.toLowerCase());carry.append(item);}
        }
      }
    }
    carry.hidden=!held;
    const resting=v.posture==='seated'||v.posture==='lying';
    const posture=resting?'Bangun':v.posture==='swim'?'Berenang':'';
    if(lastMode!==posture+mobile+hasTarget){
      mode.replaceChildren();
      if(resting&&!hasTarget){
        if(mobile)mode.append(button('Bangun',()=>cb.act(),'d-use'));
        else mode.append(el('kbd','',key('KeyE')),' Bangun');
      }
      lastMode=posture+mobile+hasTarget;
    }
    mode.hidden=hasTarget||!resting;
    const vehicle=v.driving;
    speed.hidden=!vehicle;
    if(vehicle){const label=vehicle.speedKmh+' km/jam'+(vehicle.reversing?' · Mundur':'');if(speed.textContent!==label)speed.textContent=label;speed.title=mobile?'Tuas mengemudi; tombol lompat adalah rem tangan':movementKeys()+' mengemudi · '+key('Space')+' rem tangan';}
    tutorial(v);
    if(hasTarget||held||resting||v.message||v.creative||vehicle)help.hidden=true;
  }
  window.addEventListener('blur',reset);window.addEventListener('resize',reset);
  return {update,dispose:()=>{reset();window.removeEventListener('blur',reset);window.removeEventListener('resize',reset);hud.remove();}};
}
