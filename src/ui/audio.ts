import {defaults,type Settings,type V3} from '../contract.ts';
import {createVehicleAudio} from './audio-vehicle';
import {createAmbienceAudio} from './audio-ambience';
import {createFxAudio} from './audio-fx';
import {createMusicAudio} from './audio-music';
import type {SoundScene} from './types';
export type {SoundScene,AmbientEmitter} from './types';

type Mark={start:number;duration:number};
type Atlas={marks:Record<string,Mark>; audio:AudioBuffer};
const clamp=(x:number)=>Math.min(1,Math.max(0,Number.isFinite(x)?x:0));
const dist=(a:V3,b:V3)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);

const cues:Record<string,string>={
  seat:'cloth',lie:'cloth',screen:'switch',appliance:'switch',light:'switch',dimmer:'switch',door:'hinge',
  pool:'splash',water:'tap',garden:'cloth',inspect:'ui',carry:'pick',vehicle:'close',curtain:'fabric',
  slide:'slider',throw:'pick',bell:'bell',blocked:'block',open:'hinge',wood:'drop',step:'step_stone'
};
const loops:Record<string,string>={
  tap:'flow',hose:'flow',sink:'flow',water:'flow',kettle:'flow',shower:'shower',sprinkler:'shower',fireplace:'fire',
  engine:'engine',vacuum:'vacuum',appliance:'machine',oven:'machine',microwave:'machine',pump:'pump',screen:'screen',
  washer:'machine',dishwasher:'machine',fridge:'fridge',refrigerator:'fridge',fan:'ac',ac:'ac',hood:'ac',cooktop:'fire'
};
const materials=new Set(['wood','tile','stone','grass','wet','water']);
function sliceName(id:string){
  const k=id.toLowerCase();
  if(/^step[:_-]/.test(k)||/^footstep[:_-]/.test(k)){
    const name=k.replace(/^(?:foot)?step[:_-]/,'');
    return 'step_'+(materials.has(name)?name:'stone');
  }
  return cues[k]??k;
}
/** Small deterministic algorithmic room response. A few distinct early reflections,
 * short diffuse tail. No sample recordings, device input or network effects. */
function chamber(c:AudioContext){
  const b=c.createBuffer(2,Math.floor(c.sampleRate*.57),c.sampleRate);
  let state=64811;
  for(let ch=0;ch<2;ch++){
    const x=b.getChannelData(ch);
    for(let i=0;i<x.length;i++){
      const age=i/c.sampleRate;
      state=(Math.imul(1664525,state)+1013904223)>>>0;
      if(age>.017)x[i]=(state/2147483648-1)*.052*Math.exp(-age*11.5);
    }
    for(const delay of [.012,.019,.027,.031,.047])x[Math.round((delay+ch*.002)*c.sampleRate)]+=.28*Math.exp(-delay*15);
  }
  return b;
}
/** QA-only scalar analyser metrics. No waveform is exposed, retained or
 * recorded; these are local samples solely of this game's own audio graph. */
export function readAudioMeter(node:AnalyserNode,sampleRate:number){
  const samples=new Float32Array(node.fftSize),frequencies=new Float32Array(node.frequencyBinCount);
  node.getFloatTimeDomainData(samples);node.getFloatFrequencyData(frequencies);
  let square=0,peak=0,dominantDb=-Infinity,dominantHz=0;
  for(const x of samples){if(!Number.isFinite(x))continue;square+=x*x;peak=Math.max(peak,Math.abs(x));}
  for(let i=1;i<frequencies.length;i++){
    const hz=i*sampleRate/node.fftSize,db=frequencies[i];
    if(hz>=80&&hz<=4000&&Number.isFinite(db)&&db>dominantDb){dominantDb=db;dominantHz=hz;}
  }
  return {rms:Math.sqrt(square/samples.length),peak,dominantHz,dominantDb:Number.isFinite(dominantDb)?dominantDb:null};
}
const silentMeter=()=>({rms:0,peak:0,dominantHz:0,dominantDb:null});
function graph(c:AudioContext,diagnostics=false){
  const gain=(to:AudioNode,v=1)=>{const g=c.createGain();g.gain.value=v;g.connect(to);return g;};
  const filter=(to:AudioNode)=>{
    const f=c.createBiquadFilter();f.type='lowpass';f.Q.value=-2;f.frequency.value=17000;f.connect(to);return f;
  };
  const limit=c.createDynamicsCompressor();
  limit.threshold.value=-12;limit.knee.value=6;limit.ratio.value=12;limit.attack.value=.003;limit.release.value=.13;
  const tap=(to:AudioNode)=>{
    const a=c.createAnalyser();a.fftSize=4096;a.smoothingTimeConstant=0;a.connect(to);return a;
  };
  const output=diagnostics?tap(c.destination):undefined;
  limit.connect(output??c.destination);
  const master=gain(limit,0),ui=gain(master,0),active=gain(master,0),sub=filter(active);
  const fx=gain(sub,0),ambience=gain(sub,0),outdoor=filter(ambience),room=gain(fx,0);
  const echo=c.createConvolver();echo.normalize=false;echo.buffer=chamber(c);echo.connect(room);
  const dry=gain(fx);dry.connect(echo);
  const meters=output?{output,own:tap(fx),traffic:tap(fx)}:undefined;
  return {gain,filter,master,active,ui,fx,ambience,sub,outdoor,room,dry,meters};
}
type Graph=ReturnType<typeof graph>;
type Voice={source:AudioBufferSourceNode; channel:GainNode; panner?:PannerNode; lowpass?:BiquadFilterNode;key:string;ends?:number};
function glide(p:AudioParam,v:number,c:AudioContext,time=.04){
  p.setTargetAtTime(v,c.currentTime,time);
}
function spatial(c:AudioContext,to:AudioNode,p:V3){
  const a=c.createPanner();a.panningModel='equalpower';a.distanceModel='inverse';a.refDistance=1.45;a.rolloffFactor=1.08;a.maxDistance=35;
  a.positionX.value=p[0];a.positionY.value=p[1];a.positionZ.value=p[2];a.connect(to);return a;
}
export function createAudio(diagnostics=false){
  let c:AudioContext|undefined,g:Graph|undefined;
  let vehicle:ReturnType<typeof createVehicleAudio>|undefined, ambient:ReturnType<typeof createAmbienceAudio>|undefined, fx:ReturnType<typeof createFxAudio>|undefined, music:ReturnType<typeof createMusicAudio>|undefined;
  let live=false,dead=false,loading=false,silenceTimer=0;
  let settings=defaults,scene:SoundScene|undefined;
  const bank:Record<string,Atlas>={};
  const continuous=new Map<string,Voice>(),shorts=new Set<Voice>(),lastPlayed=new Map<string,number>();
  let nextBird=0,stepNo=0;
  async function load(name:string,ctx:AudioContext){
    const base=new URL('assets/audio/'+name,document.baseURI);
    const [marks,audio]=await Promise.all([
      fetch(base.href+'.json').then(r=>{if(!r.ok)throw Error('Audio index');return r.json();}),
      fetch(base.href+'.flac').then(r=>{if(!r.ok)throw Error('Audio file');return r.arrayBuffer();}).then(b=>ctx.decodeAudioData(b))
    ]);
    if(dead||ctx!==c)return;
    bank[name]={marks,audio};
    if(scene&&live)update(scene);
  }
  function apply(s:Settings){
    settings=s;
    if(!c||!g)return;
    glide(g.master.gain,s.muted?0:clamp(s.master),c,.013);
    glide(g.fx.gain,clamp(s.sfx),c);
    glide(g.ui.gain,clamp(s.sfx)*.28,c);
    glide(g.ambience.gain,clamp(s.ambience),c);
  }
  async function unlock(prefs?:Settings){
    if(dead||typeof AudioContext==='undefined')return;
    clearTimeout(silenceTimer);
    if(!c){c=new AudioContext({latencyHint:'interactive'});g=graph(c,diagnostics);
      vehicle=createVehicleAudio(c,g.meters?.traffic??g.fx,g.meters?.own); ambient=createAmbienceAudio(c,g.gain(g.ambience,.25));
      fx=createFxAudio(c,g.fx); music=createMusicAudio(c,g.active);
    }
    const ctx=c;
    // A fresh Play transition must not replay a prior mode or exit scene.
    clearScene();
    live=true;apply(prefs??settings);
    glide(g!.active.gain,1,ctx,.06);
    if(!loading){
      loading=true;
      for(const name of ['foley','home','garden'])
        void load(name,ctx).catch(()=>{/* Missing/unsupported compressed audio must not block play. */});
    }
    if(ctx.state!=='running')await ctx.resume();
    if(live&&scene)update({...scene,settings});
  }
  // Some hosted/embedded browsers defer resume() after the initial Play
  // event. A subsequent trusted keyboard or pointer input resumes while
  // still playing, rather than leaving the scene silently suspended.
  function retryUnlock(e:Event){
    if(!e.isTrusted||!live||dead||!c||c.state==='running'||c.state==='closed')return;
    const ctx=c;
    void ctx.resume().then(()=>{
      if(live&&!dead&&c===ctx&&scene)update(scene);
    }).catch(()=>{/* Later trusted gestures may retry. */});
  }
  if(typeof document!=='undefined'){
    document.addEventListener('pointerdown',retryUnlock,true);
    document.addEventListener('keydown',retryUnlock,true);
  }
  function stop(v:Voice){
    if(!c)return;
    const time=c.currentTime;
    v.channel.gain.cancelScheduledValues(time);v.channel.gain.setTargetAtTime(0,time,.025);
    try{v.source.stop(Math.min(v.ends??Infinity,time+.14));}catch{ /* already ended */ }
  }
  function clearScene(){
    scene=undefined;vehicle?.clear();fx?.clear();
    for(const v of [...continuous.values(),...shorts]){
      v.source.onended=null;
      try{v.source.stop();}catch{/* already ended */}
      v.source.disconnect();v.channel.disconnect();v.panner?.disconnect();v.lowpass?.disconnect();
    }
    continuous.clear();shorts.clear();lastPlayed.clear();
  }
  function suspend(){
    live=false;clearScene();
    if(!c||!g)return;
    glide(g.active.gain,0,c,.017);
    window.clearTimeout(silenceTimer);
    silenceTimer=window.setTimeout(()=>{if(c&&!dead&&!live)void c.suspend().catch(()=>{});},110);
  }
  function play(name:string,key:string,out:AudioNode,level:number,at?:V3,loop=false,rate=1){
    const atlas=bank[name];
    if(!atlas||!c||!g)return;
    const mark=atlas.marks[key];if(!mark)return;
    const src=c.createBufferSource();src.buffer=atlas.audio;src.playbackRate.value=rate;
    const panner=at?spatial(c,out,at):undefined;
    const lowpass=at&&loop?g.filter(panner!):undefined;
    const channel=g.gain(lowpass??panner??out,loop?0:level);
    src.connect(channel);
    const voice:Voice={source:src,channel,panner,lowpass,key};
    src.onended=()=>{
      shorts.delete(voice);
      src.disconnect();channel.disconnect();panner?.disconnect();lowpass?.disconnect();
    };
    if(loop){
      src.loop=true;src.loopStart=mark.start;src.loopEnd=mark.start+mark.duration;
      src.start(0,mark.start+Math.random()*mark.duration);
      glide(channel.gain,level,c,.13);
    }else{
      // End on the sprite boundary even when pitch variation changes playback time.
      const now=c.currentTime;src.start(now,mark.start);voice.ends=now+mark.duration/rate;src.stop(voice.ends);shorts.add(voice);
    }
    return voice;
  }
  function cue(id:string,position?:V3,level=1){
    if(!live||!c||!g||settings.muted||!settings.master||!settings.sfx)return;
    const base=sliceName(id);const t=c.currentTime;
    const foot=base.startsWith('step_');
    if(t-(lastPlayed.get(base)??-1)<(foot?.132:.038))return;
    lastPlayed.set(base,t);
    if(!bank.foley||/^(?:(?:horn|brake)(?::motor)?|impact)$/.test(id)){fx?.cue(id,position,level);return;}
    let key=foot?base+'_'+((stepNo++)%3):base;
    if(!Object.hasOwn(bank.foley.marks,key)){fx?.cue(id,position,level);return;}
    if(shorts.size>=12){
      const old=shorts.values().next().value as Voice;shorts.delete(old);stop(old);
    }
    const gain=foot?.54:key==='ui'?.31:key==='bird'?.45:.68;
    const variation=key==='bell'||key==='ui'||key==='done'?1:(.965+Math.random()*.075);
    play('foley',key,key==='ui'?g.ui:g.dry,clamp(level)*gain,position,false,variation);
  }
  function update(s:SoundScene){
    scene=s;apply(s.settings);
    if(!c||!g||!live)return;
    const ctx=c,m=g;
    const p=s.position,l=ctx.listener;
    const inside=!s.zone.startsWith('EXT_')&&!(s.zone.includes('BALCONY')&&p[2]>=8);
    const gap=clamp(s.openings??0),rain=s.environment.weather==='rain',day=s.environment.hour>5&&s.environment.hour<18.5;
    const under=!!s.underwater;
    for(const [param,value] of [[l.positionX,p[0]],[l.positionY,p[1]],[l.positionZ,p[2]],[l.forwardX,-Math.sin(s.yaw)],[l.forwardZ,-Math.cos(s.yaw)]] as const)
      glide(param,value,ctx,.026);
    vehicle?.update(s);ambient?.update(s);music?.update(s);
    glide(m.sub.frequency,under?495:17800,ctx,.09);
    glide(m.outdoor.frequency,inside?690+gap*7400:16500,ctx,.125);
    glide(m.room.gain,under?.08:inside?s.zone.includes('BATH')?.22:s.zone.includes('FOYER')?.18:.115:.018,ctx,.19);
    const wanted=new Set<string>();
    function keep(id:string,name:string,key:string,out:AudioNode,level:number,at?:V3,blocked=false){
      if(level<.001)return;
      wanted.add(id);
      let voice=continuous.get(id);
      if(voice&&voice.key!==key){stop(voice);continuous.delete(id);voice=undefined;}
      if(!voice){
        voice=play(name,key,out,level,at,true);
        if(!voice)return;
        continuous.set(id,voice);
      }
      glide(voice.channel.gain,level,ctx,.14);
      if(voice.lowpass)glide(voice.lowpass.frequency,blocked?1050+gap*2800:16200,ctx,.13);
      if(voice.panner&&at){
        const a=voice.panner;glide(a.positionX,at[0],ctx);glide(a.positionY,at[1],ctx);glide(a.positionZ,at[2],ctx);
      }
    }
    const outside=inside?.18+gap*.53:1;
    keep('wind','garden','leaves',m.outdoor,outside*(rain?.24:day?.36:.21));
    if(!day)keep('night','garden','insects',m.outdoor,outside*(rain?.095:.21));
    if(rain){
      keep('rain','garden','rain',m.outdoor,outside*.56);
      keep('roof','garden','roof',m.ambience,inside?.34:.11);
    }
    if((s.zone==='EXT_POOL'||s.zone==='EXT_FACILITY_POOL')||under)keep('pool','garden','pool',m.ambience,under?.56:.33);
    if(inside)keep('room','home','room',m.ambience,.17);
    const nearest=(s.emitters??[]).filter(e=>Object.hasOwn(loops,e.sound)&&dist(p,e.position)<18&&(e.level??1)>0)
      .sort((a,b)=>dist(p,a.position)-dist(p,b.position)).slice(0,5);
    for(const e of nearest){
      const blocked=!!e.zone&&e.zone!==s.zone;
      keep('obj:'+e.id,'home',loops[e.sound],m.dry,(blocked?.31:1)*.58*clamp(e.level??1),e.position,blocked);
    }
    for(const [id,voice] of continuous)if(!wanted.has(id)){continuous.delete(id);stop(voice);}
    if(day&&!rain&&ctx.currentTime>=nextBird){
      if(nextBird&&bank.foley)play('foley','bird',m.outdoor,outside*.19,undefined,false,.8+Math.random()*.4);
      nextBird=ctx.currentTime+6+Math.random()*19;
    }
  }
  function dispose(){
    dead=true;live=false;clearTimeout(silenceTimer);
    if(typeof document!=='undefined'){
      document.removeEventListener('pointerdown',retryUnlock,true);
      document.removeEventListener('keydown',retryUnlock,true);
    }
    vehicle?.dispose();ambient?.dispose();fx?.dispose();music?.dispose();
    for(const v of [...continuous.values(),...shorts]){v.source.onended=null;v.source.disconnect();v.source.stop();}
    continuous.clear();shorts.clear();for(const name in bank)delete bank[name];
    if(c&&c.state!=='closed')void c.close().catch(()=>{});c=undefined;g=undefined;
  }
  function diagnosticsSnapshot(){
    if(!diagnostics)return undefined;
    const meters=g?.meters, running=c?.state==='running';
    const meter=(n:AnalyserNode|undefined)=>running&&n&&c?readAudioMeter(n,c.sampleRate):silentMeter();
    return {state:c?.state??'uninitialized',live,sampleRate:c?.sampleRate??0,
      muted:!!settings.muted,master:settings.master,sfx:settings.sfx,
      own:meter(meters?.own),traffic:meter(meters?.traffic),output:meter(meters?.output)};
  }
  return {unlock,suspend,cue,update,dispose,diagnosticsSnapshot};
}
