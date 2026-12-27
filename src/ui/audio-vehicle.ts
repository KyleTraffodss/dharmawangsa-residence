import type {SoundScene} from './types';
import type {VehicleState} from '../game/types';
import {createFxAudio} from './audio-fx.ts';

const MAX_VOICES=4;
const RANGE=36;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
type Voice={
  kind:VehicleState['kind']; own:boolean; fundamental:OscillatorNode; harmonic:OscillatorNode;
  lowpass:BiquadFilterNode; mix:GainNode; harmonicGain:GainNode;
  level:GainNode; pan:PannerNode; speed:number; at:number; lastBrake:number;
};

/** Original synthetic engines. Two audio-rate layers per vehicle preserve
 * the voice budget: low engine body plus a clearly audible exhaust harmonic
 * for small laptop speakers (not dependent on sub-bass reproduction).
 * Estimated gear/load and lift-off shape the spectrum without recordings. */
export function engineTone(kind:VehicleState['kind'],speed:number,acceleration:number){
  const motor=kind==='motor';
  const v=clamp(Number.isFinite(speed)?Math.abs(speed):0,0,32);
  const load=clamp((Number.isFinite(acceleration)?acceleration:0)/4,0,1);
  const release=clamp((Number.isFinite(acceleration)?-acceleration:0)/6,0,1);
  // Gentle, continuous RPM dips approaching gearbox shift speeds, not a
  // pitch click or discontinuous sawtooth reset.
  const shift=motor?2.8*Math.tanh(Math.max(0,v-7)):
    9*Math.tanh(Math.max(0,v-4.8))+9*Math.tanh(Math.max(0,v-9));
  const pitch=(motor?86:61)+v*(motor?8.2:6.2)-shift+load*(motor?26:20);
  return {
    pitch,
    harmonic:pitch*(motor?2.50:3),
    cutoff:(motor?910:740)+v*(motor?58:42)+load*380,
    harmonicGain:(motor?.43:.40)+load*.17,
    level:(.86+.14*load)*(1-.14*release),
  };
}
export function createVehicleAudio(c:AudioContext,out:AudioNode,playerOut?:AudioNode){
  const voices=new Map<string,Voice>();
  const retiring=new Set<Voice>();
  const fx=createFxAudio(c,out);
  let dead=false;
  // A shaped pulse train sounds like repeated combustion, not a pair of
  // pure beeps. Browser PeriodicWave uses band-limited harmonics and both
  // models share a cached timbre. The standard waves provide a fallback.
  const pulse=(amplitudes:number[])=>{
    if(typeof c.createPeriodicWave!=='function')return undefined;
    const real=new Float32Array(amplitudes.length+1),imag=new Float32Array(amplitudes.length+1);
    amplitudes.forEach((amp,i)=>{const phase=(i+1)*.16;real[i+1]=amp*Math.cos(phase);imag[i+1]=amp*Math.sin(phase);});
    return c.createPeriodicWave(real,imag);
  };
  const combustion={
    car:pulse([1,.49,.30,.15,.08,.045,.03]),
    motor:pulse([1,.72,.52,.37,.25,.17,.11,.07,.04]),
  };
  function glide(param:AudioParam,value:number,time=.075){
    param.setTargetAtTime(value,c.currentTime,time);
  }
  function make(v:VehicleState,own:boolean):Voice{
    const fundamental=c.createOscillator(),harmonic=c.createOscillator();
    const lowpass=c.createBiquadFilter(),mix=c.createGain(),harmonicGain=c.createGain();
    const level=c.createGain(),pan=c.createPanner();
    const motor=v.kind==='motor',tone=engineTone(v.kind,v.speed,0);
    fundamental.type=motor?'sawtooth':'triangle';
    harmonic.type=motor?'triangle':'sawtooth';
    const timbre=combustion[v.kind];
    if(timbre)fundamental.setPeriodicWave(timbre);
    fundamental.frequency.value=tone.pitch;
    harmonic.frequency.value=tone.harmonic;
    harmonicGain.gain.value=tone.harmonicGain;
    lowpass.type='lowpass';lowpass.frequency.value=tone.cutoff;
    lowpass.Q.value=.6;
    mix.gain.value=.65;level.gain.value=0;
    pan.panningModel='equalpower';pan.distanceModel='inverse';
    pan.refDistance=3.2;pan.maxDistance=RANGE;pan.rolloffFactor=1.02;
    pan.positionX.value=v.position[0];pan.positionY.value=v.position[1]+.6;
    pan.positionZ.value=v.position[2];
    fundamental.connect(mix);harmonic.connect(harmonicGain);harmonicGain.connect(mix);
    mix.connect(lowpass);lowpass.connect(level);level.connect(pan);pan.connect(own&&playerOut?playerOut:out);
    fundamental.start();harmonic.start();
    return {kind:v.kind,own,fundamental,harmonic,lowpass,mix,harmonicGain,level,pan,
      speed:Math.abs(v.speed),at:c.currentTime,lastBrake:-Infinity};
  }
  function disconnect(v:Voice){
    retiring.delete(v);
    for(const node of [v.fundamental,v.harmonic,v.harmonicGain,v.mix,v.lowpass,v.level,v.pan])node.disconnect();
  }
  function stop(v:Voice,immediate=false){
    const t=c.currentTime;
    if(immediate){
      v.harmonic.onended=null;
      v.fundamental.stop();v.harmonic.stop();disconnect(v);
      return;
    }
    v.level.gain.cancelScheduledValues(t);v.level.gain.setTargetAtTime(0,t,.026);
    // Bounded retirement and no JS timers; even a suspended context retains
    // at most four short fading voices, all disconnected on disposal.
    if(retiring.size>=MAX_VOICES)stop(retiring.values().next().value!,true);
    retiring.add(v);
    v.harmonic.onended=()=>disconnect(v);
    v.fundamental.stop(t+.14);v.harmonic.stop(t+.14);
  }
  function update(s:SoundScene){
    if(dead)return;
    const audible=!s.settings.muted&&s.settings.master>0&&s.settings.sfx>0;
    const active=audible?(s.vehicles??[]).filter(v=>
        (v.engineOn??(v.occupied||v.driver==='ai'||v.id===s.playerVehicle))&&Number.isFinite(v.speed)&&v.position.every(Number.isFinite))
      .map(v=>({v,d:Math.hypot(v.position[0]-s.position[0],v.position[1]-s.position[1],v.position[2]-s.position[2])}))
      .filter(({v,d})=>d<RANGE||v.id===s.playerVehicle)
      .sort((a,b)=>Number(b.v.id===s.playerVehicle)-Number(a.v.id===s.playerVehicle)||a.d-b.d)
      .slice(0,MAX_VOICES):[];
    const keep=new Set(active.map(({v})=>v.id));
    for(const [id,voice] of voices)if(!keep.has(id)){stop(voice);voices.delete(id);}
    for(const {v,d} of active){
      const own=v.id===s.playerVehicle;
      let voice=voices.get(v.id);
      if(voice&&voice.kind!==v.kind){stop(voice);voices.delete(v.id);voice=undefined;}
      if(!voice){voice=make(v,own);voices.set(v.id,voice);}
      else if(voice.own!==own){voice.own=own;if(playerOut){voice.pan.disconnect();voice.pan.connect(own?playerOut:out);}}
      const speed=clamp(Math.abs(v.speed),0,32),dt=Math.max(.04,c.currentTime-voice.at);
      const previous=voice.speed,acceleration=(speed-previous)/dt;
      voice.speed=speed;voice.at=c.currentTime;
      const tone=engineTone(v.kind,speed,acceleration);
      const flutter=1+.009*Math.sin(c.currentTime*13.3+v.id.length)+.004*Math.sin(c.currentTime*7.1);
      glide(voice.fundamental.frequency,tone.pitch*flutter,.055);
      glide(voice.harmonic.frequency,tone.harmonic*flutter,.055);
      glide(voice.lowpass.frequency,tone.cutoff);
      glide(voice.harmonicGain.gain,tone.harmonicGain);
      const tail=clamp((RANGE-d)/8,0,1);
      // Listener sits in the occupied cabin; other running engines remain spatial
      // with inverse attenuation. Parked unoccupied engines stay off unless explicitly started.
      glide(voice.level.gain,(own?.31:.24)*(own?1:tail)*tone.level,.045);
      const p=own?s.position:v.position;
      glide(voice.pan.positionX,p[0],.035);
      glide(voice.pan.positionY,p[1]+(own?0:.6),.035);
      glide(voice.pan.positionZ,p[2],.035);
      // Player braking is driven by the input cue. Nearby AI vehicles use
      // inferred meaningful deceleration with cooldown; ordinary coasting
      // and remote traffic do not emit tyre squeals.
      if(!own&&v.driver==='ai'&&previous>3&&acceleration<-3.3&&d<18&&c.currentTime-voice.lastBrake>.9){
        voice.lastBrake=c.currentTime;
        fx.cue(v.kind==='motor'?'brake:motor':'brake',v.position,clamp(-acceleration/9,.3,.78));
      }
    }
  }
  function clear(){
    for(const voice of [...voices.values(),...retiring])stop(voice,true);
    voices.clear();retiring.clear();fx.clear();
  }
  function dispose(){
    if(dead)return;dead=true;clear();fx.dispose();
  }
  return {update,clear,dispose};
}