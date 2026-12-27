/// <reference types="vite/client" />
import './screen.css';
import { defaults, poolsOf, sanitizeGraphics, activeGraphics, type Settings, type V3 } from './contract.ts';
import { buildWorld } from './world/index.ts';
import { createView } from './render.ts';
import { makeGame, SaveStore, type ActionResult } from './game/index.ts';
import { mountUI } from './ui/index.ts';
import { createAudio } from './ui/audio.ts';
import type { UIView } from './ui/types.ts';
import { createFrameProfile } from './game/frame-profile.ts';
import { createFramePacer } from './game/frame-pacing.ts';
import { retainVehicleMovement } from './game/control-transition.ts';
import { downloadSnapshot } from './game/snapshot.ts';

const host=document.querySelector<HTMLElement>('#world')!;
const overlay=document.querySelector<HTMLElement>('#interface')!;
const settingKey='dharmawangsa.settings.v1';
function checkedSettings(x:unknown):Settings{
  const o:Record<string,unknown>=x&&typeof x==='object'?x as Record<string,unknown>:{};
  const quality=typeof o.quality==='string'&&['auto','low','medium','high','ultra'].includes(o.quality)?o.quality as Settings['quality']:defaults.quality;
  const n=(k:keyof Settings,min:number,max:number)=>{
    const v=o[k];return typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):defaults[k] as number;
  };
  const flag=(k:keyof Settings)=>typeof o[k]==='boolean'?o[k] as boolean:defaults[k] as boolean;
  const graphics=sanitizeGraphics(o.graphics);
  return {quality,...(graphics?{graphics}:{}),fov:n('fov',70,110),sensitivity:n('sensitivity',.2,3),master:n('master',0,1),ambience:n('ambience',0,1),sfx:n('sfx',0,1),...(typeof o.muted==='boolean'?{muted:o.muted}:{}),...(typeof o.music==='boolean'?{music:o.music}:{}),textScale:n('textScale',.9,1.6),invertY:flag('invertY'),reducedMotion:flag('reducedMotion'),reticle:flag('reticle'),touch:flag('touch')};
}
function getSettings():Settings{
  try{return checkedSettings(JSON.parse(localStorage.getItem(settingKey)??'null'));}
  catch{return checkedSettings(null);}
}
let settings=getSettings();
const view: UIView={mode:'loading',settings,environment:{hour:15.8,weather:'clear',running:false},phase:'Menyiapkan denah dan benda rumah.'};
let game:ReturnType<typeof makeGame> | undefined, display:ReturnType<typeof createView>|undefined;
let normalGame:typeof game,creativeGame:typeof game,explorationStarted=false;
const store=new SaveStore();
const audio=createAudio(import.meta.env.DEV&&new URLSearchParams(location.search).get('qa')==='estate');
let save:Awaited<ReturnType<typeof store.read>>=null;
let creativeSave:Awaited<ReturnType<typeof store.read>>=null, noteUntil=0, touchForward=0,touchSide=0,joyLookX=0,joyLookY=0;
let lastTarget='', selected=0, lastAutosave=0, pointerOwned=false, showHelp=true;
let lastAudio=0, lastHud=0, anim=0, last=0,lastRender=0;
let qaFrameMs=0;
let snapshotGeneration=0,snapshotDisposed=false;
const frameProfile=new URLSearchParams(location.search).get('perf')==='1'?createFrameProfile():undefined;
let profileTickMs=0,profileWasValid=false;
const framePacer=createFramePacer();
const keys=new Set<string>(), keyboard=new Map<string,string>();
let saveQueue:Promise<void>=Promise.resolve();
const coarse=()=>matchMedia('(pointer: coarse)').matches;
function toast(msg:string){view.message=msg;noteUntil=performance.now()+4200;paintUI();}
function paintUI(){
  view.settings=settings;
  const editor=game?.creative;
  view.hasSave=!!(editor?creativeSave:save);
  view.creative=editor?{editing:editor.selected?.label,reason:editor.reason,valid:editor.valid,
    angle:Math.round(editor.angle*180/Math.PI),finish:editor.finish,canUndo:editor.canUndo,canRedo:editor.canRedo}:undefined;
  view.touch=settings.touch||coarse();
  view.locked=pointerOwned;
  view.help=showHelp;
  view.fallback=display?.mode==='canvas'?'Mode kompatibilitas 3D. Kontrol dan interaksi tetap sama; cahaya, material, dan bayangan disederhanakan.':undefined;
  if(game){
    view.environment={...game.environment};
    view.zone=game.zone?.id;
    view.position=[...game.player.position] as V3;view.yaw=game.cameraYaw;
    view.driving=game.vehicle?{kind:game.vehicle.kind,speedKmh:Math.round(Math.abs(game.vehicle.speed)*3.6),reversing:game.vehicle.speed<-.1}:undefined;
    view.held=game.held?.label;view.posture=game.player.mode;
    const componentTarget=game.target?.id.startsWith("car.")&&game.nearVehicle?.id==="estate.hero-car"; const vehicleTarget=game.vehicle??(componentTarget?undefined:game.nearVehicle);
    const target=vehicleTarget?{id:vehicleTarget.id,label:vehicleTarget.kind==='car'?'Mobil':'Motor',detail:undefined}:editor?.selected??game.target;
    if(target?.id!==lastTarget){selected=0;lastTarget=target?.id??'';}
    const acts=game.actions;
    if(selected>=acts.length)selected=0;
    view.target=target?{label:target.label,actions:acts,index:selected,detail:target.detail}:undefined;
  }
  ui.update({...view});
}
function flush(say=false){
  if(!game)return Promise.resolve();
  // Capture both the snapshot and its slot now. Switching modes while an
  // IndexedDB transaction is pending must not redirect a delayed write.
  const source=game,data=source.snapshot(),creative=!!source.creative;
  saveQueue=saveQueue.catch(()=>{}).then(async()=>{
    try{
      const wrote=await store.write(data,creative?'creative':'main');
      if(wrote){
        if(creative)creativeSave=data;else save=data;
        if(say&&game===source)toast(creative?'Tata ruang kreatif disimpan di browser ini.':'Progres disimpan di browser ini.');
      }else if(say&&game===source)toast('Progres tidak bisa disimpan di browser ini.');
    }catch{if(say&&game===source)toast('Penyimpanan gagal. Kamu masih bisa ekspor cadangan.');}
  });
  return saveQueue;
}
function clearInput(){
  keys.clear();keyboard.clear();touchForward=touchSide=joyLookX=joyLookY=0;game?.stop();
}
function releasePointer(){if(document.pointerLockElement===display?.canvas)try{document.exitPointerLock();}catch{/* unsupported */}}
function acquirePointer(){
  if(!display||settings.touch||coarse()||document.pointerLockElement===display.canvas)return;
  try{
    // Do not steal keyboard or focus; pointer lock is solely a user-gesture convenience.
    const request=display.canvas.requestPointerLock?.();
    if(request)void request.catch(()=>{if(view.mode==='play')toast('Mouse bebas. Kamu tetap bisa menoleh dengan Q/R atau tombol panah.');});
  }catch{toast('Gunakan Q/R atau tombol panah untuk menoleh.');}
}
function play(tryMouse:boolean){
  view.mode='play';view.panel=undefined;framePacer.reset();clearInput();lastAudio=0;void audio.unlock(settings).catch(()=>{});if(tryMouse)acquirePointer(); paintUI();
}
function pause(panel?:UIView['panel']){
  if(view.mode!=='play'&&view.mode!=='photo')return;
  display?.cancelSnapshot('Pengambilan foto dibatalkan saat permainan dijeda.');view.mode='pause';view.panel=panel;framePacer.reset();clearInput();releasePointer();audio.suspend();void flush();paintUI();
}
function applySettings(s:Settings){
  settings=checkedSettings(s);
  game?.setSettings(settings);
  try{localStorage.setItem(settingKey,JSON.stringify(settings));}catch{/* denied */}
  paintUI();
}
function notify(r:ActionResult,report=true){
  if(r.sound)audio.cue(r.sound,r.position);
  if(report&&r.message)toast(r.message);
}
function contextAct(verb?:string){
  if(view.mode!=='play'||!game)return;
  const id=game.actions[selected]?.id;
  const editing=!!game.creative?.selected,driving=!!game.vehicle;
  const result=game.act(verb??id);
  if(driving!==!!game.vehicle){selected=0;lastTarget='';retainVehicleMovement(keys,keyboard);touchForward=touchSide=joyLookX=joyLookY=0;game.stop();}
  if(editing!==!!game.creative?.selected){
    // Do not let a held movement key turn an editor nudge into a step on
    // the next frame. The HUD also releases its joystick pointer here.
    selected=0;clearInput();view.message=undefined;
  }
  if(result.ok&&game.creative&&['place','undo','redo','reset-placement'].includes(result.verb))void flush();
  if(!result.ok&&!game.target&&!game.held&&!result.message)return;
  notify(result,true);paintUI();
}
function cycle(direction:number){
  const count=game?.actions.length??0;if(count<2||game?.creative?.selected)return;
  selected=(selected+direction+count)%count;paintUI();
}
function keyboardAction(code:string,down:boolean){
  if(!down){keys.delete(code);return;}
  if(keys.has(code))return;
  keys.add(code);
  if(view.mode!=='play')return;
  if(code==='KeyH'&&game?.vehicle){audio.cue(game.vehicle.kind==='motor'?'horn:motor':'horn',game.vehicle.position);return;}
  const bindings:Record<string,string|undefined>={KeyE:undefined,KeyF:'inspect',KeyX:'alternate',KeyV:'rotate',KeyG:'drop',KeyT:'throw'};
  if(game?.creative?.selected)Object.assign(bindings,{KeyE:'place',KeyF:'reset-placement',KeyX:'recolor',KeyG:'cancel'});
  if(Object.hasOwn(bindings,code))contextAct(bindings[code]);
  if(code==='Escape')pause();
  if(code==='Tab')pause('map');
  if(code==='BracketLeft'||code==='BracketRight')cycle(code==='BracketRight'?1:-1);
}
async function loadSave(){
  if(!game)return false;
  const source=game,creative=!!source.creative;
  await saveQueue;
  const data=await store.read(creative?'creative':'main').catch(()=>null);
  if(source!==game||!data||!game.restore(data))return false;
  if(creative)creativeSave=data;else save=data;
  game.setSettings(settings);return true;
}
function download(name:string,blob:Blob){
  const href=URL.createObjectURL(blob),a=document.createElement('a');a.download=name;a.href=href;a.click();
  setTimeout(()=>URL.revokeObjectURL(href),4000);
}
function snapshotVisible(){
  return !snapshotDisposed&&!document.hidden&&document.hasFocus()&&(view.mode==='play'||view.mode==='photo');
}
async function capturePhoto(){
  const source=display,session=game,generation=snapshotGeneration;
  if(!source||!session||view.captureBusy||!snapshotVisible())return;
  const current=()=>snapshotVisible()&&source===display&&session===game&&generation===snapshotGeneration;
  view.captureBusy=true;paintUI();
  let message:string|undefined;
  try{
    // The renderer encodes its freshly drawn camera frame, without the HTML HUD.
    const blob=await source.captureSnapshot();
    if(!current())return;
    const filename=downloadSnapshot(blob);
    message='Foto siap diunduh: '+filename;
  }catch{
    if(current())message='Foto belum bisa diunduh. Coba lagi.';
  }finally{
    view.captureBusy=false;
    if(!snapshotDisposed){
      if(message)toast(message);else paintUI();
    }
  }
}
function stageCreative(session:ReturnType<typeof makeGame>){
  // The first room offers a clear, unobstructed upholstered bench, not a
  // street gate the player cannot edit. Continue returns to the saved view.
  session.walker.warp([-2.67,0,4.35],Math.PI,-.598);session.refresh();
}
function switchMode(creative:boolean){
  if(!normalGame||!game||!!game.creative===creative)return;
  const fromTitle=view.mode==='title';
  if(!fromTitle)void flush();
  if(creative){
    if(!creativeGame){
      const session=makeGame(world,settings,{creative:true});
      if(creativeSave&&!session.restore(creativeSave)){
        session.dispose();view.creativeRecovery=true;
        toast('Simpanan kreatif tidak valid. Pilih Pulihkan mode kreatif.');return;
      }
      if(!creativeSave)stageCreative(session);
      creativeGame=session;
    }
    game=creativeGame;
  }else{
    if(!explorationStarted&&save&&!normalGame.restore(save)){
      toast('Simpanan eksplorasi tidak valid. Buka menu utama.');return;
    }
    if(game.creative?.selected)game.creative.cancel();
    game=normalGame;explorationStarted=true;
  }
  game.setSettings(settings);showHelp=false;view.message=undefined;lastTarget='';selected=0;
  play(true);
  if(creative){
    if(!creativeSave)void flush();
    toast('Bidik perabot, lalu pilih Tata. Simpanan kreatif terpisah.');
  }else toast('Kembali ke eksplorasi.');
}
const ui=mountUI(overlay,{
  creative:switchMode,
  resetCreative(){
    if(!game)return;
    if(view.creativeRecovery){
      // The menu displays a separate, explicit recovery confirmation. Do not
      // clear storage or reset the exploration controller on this branch.
      game=creativeGame=makeGame(world,settings,{creative:true});
      view.creativeRecovery=false;creativeSave=null;
    }else{
      if(!game.creative)return;
      game.reset();
    }
    game.setSettings(settings);stageCreative(game);selected=0;showHelp=false;
    play(true);void flush();toast('Rumah kreatif kembali seperti semula.');
  },
  start(resume){
    if(!game)return;
    if(resume){
      if(!save||!game.restore(save)){toast('Simpanan tidak valid. Pilih Mulai baru.');return;}
      // Preferences belong to the current player, not the older world snapshot.
      game.setSettings(settings);
    }else{game.reset();game.setSettings(settings);}
    explorationStarted=true;showHelp=!resume;view.message=undefined;play(true);if(!resume)void flush();
  },
  pause:()=>pause(),
  resume:()=>play(true),
  settings:applySettings,
  environment(e){if(!game)return;Object.assign(game.environment,e);paintUI();},
  act:contextAct,
  move(x,forward){touchSide=x;touchForward=forward;},
  look(dx,dy){if(view.mode==='play'){joyLookX+=dx;joyLookY+=dy;}},
  key:keyboardAction,
  save:()=>void flush(true),
  load:()=>void loadSave().then(ok=>toast(ok?'Simpanan dimuat.':'Tidak ada simpanan valid.')),
  reset(){if(!game)return;if(game.creative?.selected)game.creative.cancel();const ok=game.teleport(world.spawn,world.spawnYaw);selected=0;toast(ok?'Kembali ke gerbang. Kondisi rumah tidak diubah.':'Tidak bisa menemukan titik yang aman.');if(ok)void flush();},
  title(){
    if(game?.creative?.selected)game.creative.cancel();
    display?.cancelSnapshot('Pengambilan foto dibatalkan saat kembali ke menu.');view.mode='title';view.panel=undefined;clearInput();releasePointer();audio.suspend();void flush();
    game=normalGame;view.message=undefined;paintUI();
  },
  photo(){if(view.mode==='photo'){pause();return;}view.mode='photo';view.panel=undefined;clearInput();releasePointer();audio.suspend();paintUI();},
  capture:()=>void capturePhoto(),
  exportSave(){if(game)download(game.creative?'dharmawangsa-kreatif.json':'dharmawangsa-simpanan.json',new Blob([store.export(game.snapshot())],{type:'application/json'}));},
  importSave(file){if(file.size>640_000){toast('Berkas simpanan terlalu besar.');return;}
    const source=game;void file.text().then(text=>{
    if(source!==game)return;
    const data=store.import(text);
    if(data&&!!game?.creative!==(data.mode==='creative')){toast('Buka cadangan dari mode yang sesuai.');return;}
    if(!data||!game?.restore(data)){toast('Berkas simpanan tidak valid.');return;}
    settings={...settings,...data.settings};applySettings(settings);void flush();toast('Simpanan diimpor.');
  }).catch(()=>toast('Tidak bisa membaca berkas simpanan.'));},
  retry:()=>location.reload(),
  dismissHelp(){showHelp=false;paintUI();},
  uiSound(){audio.cue('ui');}
});

function onKey(ev:KeyboardEvent){
  if(ev.type==='keyup'){const code=keyboard.get(ev.code)??ev.code;keyboard.delete(ev.code);keyboardAction(code,false);return;}
  if(view.mode==='play'&&game?.creative&&(ev.ctrlKey||ev.metaKey)&&!ev.altKey&&['KeyZ','KeyY'].includes(ev.code)){
    ev.preventDefault();if(!ev.repeat)contextAct(ev.code==='KeyY'||ev.shiftKey?'redo':'undo');return;
  }
  if(ev.altKey||ev.ctrlKey||ev.metaKey)return;
  // F8 is outside the remappable movement/action keys.
  if(ev.code==='F8'&&!ev.shiftKey){
    if(ev.isComposing||ev.defaultPrevented||!snapshotVisible())return;
    if((ev.target instanceof HTMLInputElement)||(ev.target instanceof HTMLSelectElement)||(ev.target instanceof HTMLTextAreaElement)||(ev.target instanceof HTMLElement&&ev.target.isContentEditable))return;
    ev.preventDefault();if(!ev.repeat)void capturePhoto();return;
  }
  if(view.mode!=='play')return;
  if((ev.target instanceof HTMLInputElement)||(ev.target instanceof HTMLSelectElement)||(ev.target instanceof HTMLTextAreaElement))return;
  const code=ui.mapKey?.(ev.code)??ev.code;
  const recognized=/^(Key[WASDQRECXFGVTH]|Arrow(?:Left|Right|Up|Down)|Shift(?:Left|Right)|Space|Escape|Tab|BracketLeft|BracketRight)$/.test(code);
  if(!recognized)return;
  ev.preventDefault();if(ev.repeat)return;
  keyboard.set(ev.code,code);keyboardAction(code,true);
}
window.addEventListener('keydown',onKey);window.addEventListener('keyup',onKey);
window.addEventListener('blur',()=>{snapshotGeneration++;display?.cancelSnapshot('Pengambilan foto dibatalkan saat jendela ditinggalkan.');if(view.mode==='play')pause();else clearInput();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){snapshotGeneration++;display?.cancelSnapshot('Pengambilan foto dibatalkan saat jendela ditinggalkan.');if(view.mode==='play')pause();}});
document.addEventListener('pointerlockchange',()=>{
  const was=pointerOwned;pointerOwned=document.pointerLockElement===display?.canvas;
  if(was&&!pointerOwned&&view.mode==='play')pause();else paintUI();
});
document.addEventListener('mousemove',ev=>{if(pointerOwned&&view.mode==='play')game?.look(ev.movementX,ev.movementY);});
host.addEventListener('click',()=>{if(view.mode==='play')acquirePointer();});
host.addEventListener('wheel',ev=>{
  if(view.mode!=='play'||!game)return;
  if(ev.shiftKey&&game.held){ev.preventDefault();game.adjustCarry(-Math.sign(ev.deltaY)*.075);return;}
  if(game.actions.length<2)return;
  ev.preventDefault();cycle(Math.sign(ev.deltaY));
},{passive:false});
window.addEventListener('pagehide',()=>{snapshotGeneration++;display?.cancelSnapshot('Pengambilan foto dibatalkan saat jendela ditinggalkan.');if(view.mode==='play')void flush();});
const axis=(a:string,b:string)=>Number(keys.has(a))-Number(keys.has(b));
const lim=(n:number)=>Math.max(-1,Math.min(1,n));
let wasBraking=false;
function input(now:number,dt:number){
  if(!game)return;
  const sensitivityBase=1.5;
  const yaw=Number(keys.has('ArrowRight')||keys.has('KeyR'))-Number(keys.has('ArrowLeft')||keys.has('KeyQ'));
  const pitch=axis('ArrowDown','ArrowUp');
  game.look(joyLookX+yaw*dt*355*sensitivityBase,joyLookY+pitch*dt*250*sensitivityBase);joyLookX=joyLookY=0;
  const vehicleBefore=game.vehicle, speedBefore=vehicleBefore?.speed??0;
  const braking=keys.has('Space');
  const tickStart=frameProfile?performance.now():0;
  game.step(dt,{forward:lim(axis('KeyW','KeyS')+touchForward),right:lim(axis('KeyD','KeyA')+touchSide),run:keys.has('ShiftLeft')||keys.has('ShiftRight'),crouch:keys.has('KeyC'),jump:keys.has('Space')});
  if(frameProfile)profileTickMs=performance.now()-tickStart;
  const vehicleAfter=game.vehicle;
  if(vehicleBefore&&vehicleAfter===vehicleBefore&&Math.abs(speedBefore)>2){
    const lost=Math.abs(speedBefore)-Math.abs(vehicleAfter.speed);
    if(braking&&!wasBraking)audio.cue(vehicleAfter.kind==='motor'?'brake:motor':'brake',vehicleAfter.position,.8);
    else if(!braking&&lost>2.7)audio.cue('impact',vehicleAfter.position,Math.min(1,lost/7));
  }
  wasBraking=braking;
  for(const event of game.drainEvents())notify(event,event.verb!=='footstep' && event.verb!=='step');
  if(now-lastAutosave>18000){lastAutosave=now;if(now>25000)void flush();}
}
function frame(now:number){
  anim=requestAnimationFrame(frame);
  if(import.meta.env.DEV)qaFrameMs=last ? now-last : 0;
  const rafMs=last?now-last:0;
  const dt=Math.min(.128,Math.max(0,(now-(last||now))*.001));last=now;
  const profileValid=!!frameProfile&&view.mode==='play'&&!document.hidden&&document.hasFocus();
  if(frameProfile&&!profileValid&&profileWasValid){frameProfile.invalidate();framePacer.reset();}
  profileWasValid=profileValid;
  const frameStart=profileValid?performance.now():0;
  let inputMs=0,audioMs=0,hudMs=0;
  if(!game||!display)return;
  if(view.mode==='play'){input(now,dt);if(profileValid)inputMs=performance.now()-frameStart;}
  if(now-lastAudio>140&&view.mode==='play'){
    const audioStart=profileValid?performance.now():0;
    lastAudio=now;
    const openRatio=world.entities.filter(e=>e.kind==='hinge'&&/door|pintu/i.test(e.label)).some(e=>(game!.objects[e.id]?.current??0)>.75) ? .45 : 0;
    const emitters=world.entities.flatMap(e=>{
      const s=game?.objects[e.id],effect=e.effect??'';
      if(!s)return [];
      const timed=e.kind==='hinge'&&(s.timer??0)>0;
      if(!timed&&s.current<=.1)return [];
      let sound='';
      if(e.kind==='water'&&!['sink','flush'].includes(effect))sound=/shower/i.test(effect)?'shower':/sprinkler|hose/.test(effect)?effect:'tap';
      if(e.kind==='screen')sound='screen';
      if(e.kind==='vehicle'&&effect==='engine'){
        if(e.id==='car.start'&&game?.vehicles.some(v=>v.id==='estate.hero-car'))return [];
        sound='engine';
      }
      if(e.kind==='appliance'||timed)sound=effect;
      if(!sound)return [];
      const level=timed?.6:s.current*(e.kind==='screen'?(s.level??1):1);
      return [{id:e.id,sound,position:e.position,zone:e.zone,level:Math.min(1,level)}];
    });
    const pools=poolsOf(world).map(p=>({position:[(p.min[0]+p.max[0])*.5,p.surface,(p.min[2]+p.max[2])*.5] as V3,pump:(game!.objects[p.pumpId??'pool.pump']?.current??0)>.1}));
    audio.update({pools,settings,environment:game.environment,position:game.vehicle?.position??game.eye,yaw:game.cameraYaw,vehicles:game.vehicles,playerVehicle:game.vehicle?.id,zone:game.zone?.id??'',underwater:game.player.underwater,openings:openRatio,emitters});
    if(profileValid)audioMs=performance.now()-audioStart;
  }
  if(view.message&&now>noteUntil)view.message=undefined;
  if(now-lastHud>110){const hudStart=profileValid?performance.now():0;paintUI();lastHud=now;if(profileValid)hudMs=performance.now()-hudStart;}
  const captureFrame=display.needsSnapshotFrame;
  if(!captureFrame&&view.mode!=='play'&&now-lastRender<65)return;
  const fpsLimit=activeGraphics(settings)?.fpsLimit??0;
  if(!framePacer.shouldRender(now,fpsLimit,view.mode==='play')&&!captureFrame){
    if(profileValid&&frameProfile)frameProfile.record({rafMs,inputMs,tickMs:profileTickMs,audioMs,hudMs,renderCpuMs:0,frameCpuMs:performance.now()-frameStart});
    return;
  }
  const renderDt=Math.min(.1,(now-(lastRender||now))*.001);lastRender=now;
  const staged=view.mode==='title';
  const eye:V3=staged?[.15,2.35,23.1]:game.eye;
  const renderStart=profileValid?performance.now():0;
  display.render({eye,yaw:staged ? .028 : game.cameraYaw,pitch:staged ? .075 : game.cameraPitch,vehicles:game.vehicles,objects:game.renderObjects,environment:game.environment,settings,dt:renderDt,playing:view.mode==='play',frameTime:now});
  if(profileValid&&frameProfile){framePacer.recordSubmission(now);const end=performance.now();frameProfile.record({rafMs,inputMs,tickMs:profileTickMs,audioMs,hudMs,renderCpuMs:end-renderStart,frameCpuMs:end-frameStart});}
}
let world:ReturnType<typeof buildWorld>;
async function launch(){
  paintUI();
  try{
    await new Promise<void>(go=>requestAnimationFrame(()=>go()));
    world=buildWorld(); view.zones=world.zones;view.phase='Menyiapkan kontrol, material, dan simpanan.';paintUI();
    game=normalGame=makeGame(world,settings);
    display=createView(host,world,settings);
    display.canvas.setAttribute('aria-label','Pemandangan rumah dalam tiga dimensi');
    await Promise.all([game.ready.catch(()=>{}), display.ready, store.read().then(found=>{save=found;}).catch(()=>{}),
      store.read('creative').then(found=>{creativeSave=found;}).catch(()=>{})]);
    view.creativeRecovery=store.unreadable.has('creative');
    view.mode='title';paintUI();anim=requestAnimationFrame(frame);
  }catch(err){console.error(err);view.mode='error';view.phase='Rumah belum bisa dimuat. Coba muat ulang dari jaringan yang stabil.';paintUI();}
}
// Explicit opt-in production performance telemetry; no player state or mutable controls.
if(frameProfile){Object.defineProperty(window,'__ESTATE_PERF__',{configurable:true,value:Object.freeze({snapshot:()=>({
  mode:view.mode,visibility:document.visibilityState,focused:document.hasFocus(),quality:settings.quality,
  canvas:display?{width:display.canvas.width,height:display.canvas.height,cssWidth:display.canvas.clientWidth,cssHeight:display.canvas.clientHeight}:null,
  renderStats:display&&'stats' in display&&display.mode==='webgl'?{...display.stats}:null,
  submissionStats:framePacer.snapshot(),
  ...frameProfile.snapshot(),
})})});}
// Explicit DEV-only diagnostics. The production build tree-shakes this branch.
if(import.meta.env.DEV && new URLSearchParams(location.search).get('qa')==='estate'){
  void import('./game/qa-state.ts').then(({estateSnapshot})=>{
    Object.defineProperty(window,'__ESTATE_QA__',{ configurable:true,value:Object.freeze({
      snapshot:()=>estateSnapshot(game,view.mode,settings,pointerOwned,qaFrameMs,keys),
      audio:()=>audio.diagnosticsSnapshot(),
    }) });
  });
}
void launch();
if(import.meta.hot)import.meta.hot.dispose(()=>{snapshotDisposed=true;snapshotGeneration++;cancelAnimationFrame(anim);audio.dispose();normalGame?.dispose();creativeGame?.dispose();display?.dispose();ui.dispose?.();});
