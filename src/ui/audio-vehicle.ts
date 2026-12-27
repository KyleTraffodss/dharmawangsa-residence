import type {SoundScene} from './types';
import type {VehicleState} from '../game/types';

const MAX_VOICES=4;
const RANGE=28;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
type Voice={
  kind:VehicleState['kind']; fundamental:OscillatorNode; harmonic:OscillatorNode;
  lowpass:BiquadFilterNode; mix:GainNode; harmonicGain:GainNode;
  level:GainNode; pan:PannerNode; speed:number; at:number;
};

/** Original synthetic engines, emitted from the occupied vehicle rather than
 * the camera. The multiplier/lowpass varies with speed and inferred load.
 * No recorded engine or external assets; the caller owns the audio context. */
export function createVehicleAudio(c:AudioContext,out:AudioNode){
  const voices=new Map<string,Voice>();
  function glide(param:AudioParam,value:number,time=.075){
    param.setTargetAtTime(value,c.currentTime,time);
  }
  function make(v:VehicleState):Voice{
    const fundamental=c.createOscillator(),harmonic=c.createOscillator();
    const lowpass=c.createBiquadFilter(),mix=c.createGain(),harmonicGain=c.createGain();
    const level=c.createGain(),pan=c.createPanner();
    const motor=v.kind==='motor';
    fundamental.type=motor?'sawtooth':'triangle';
    harmonic.type=motor?'triangle':'sawtooth';
    fundamental.frequency.value=motor?53:34;
    harmonic.frequency.value=motor?106:68;
    harmonicGain.gain.value=motor?.16:.25;
    lowpass.type='lowpass';lowpass.frequency.value=motor?440:260;
    lowpass.Q.value=.55;
    mix.gain.value=.5;level.gain.value=0;
    pan.panningModel='equalpower';pan.distanceModel='inverse';
    pan.refDistance=2.4;pan.maxDistance=RANGE;pan.rolloffFactor=1.15;
    pan.positionX.value=v.position[0];pan.positionY.value=v.position[1]+.6;
    pan.positionZ.value=v.position[2];
    fundamental.connect(mix);harmonic.connect(harmonicGain);harmonicGain.connect(mix);
    mix.connect(lowpass);lowpass.connect(level);level.connect(pan);pan.connect(out);
    fundamental.start();harmonic.start();
    return {kind:v.kind,fundamental,harmonic,lowpass,mix,harmonicGain,level,pan,
      speed:Math.abs(v.speed),at:c.currentTime};
  }
  function stop(v:Voice,immediate=false){
    const t=c.currentTime;
    if(immediate){
      v.fundamental.stop();v.harmonic.stop();
      for(const node of [v.fundamental,v.harmonic,v.harmonicGain,v.mix,v.lowpass,v.level,v.pan])node.disconnect();
      return;
    }
    v.level.gain.cancelScheduledValues(t);v.level.gain.setTargetAtTime(0,t,.026);
    // Disconnect downstream after the oscillators finish fading; no timers
    // survive a suspended context and no active oscillator is recycled.
    v.harmonic.onended=()=>{
      for(const node of [v.fundamental,v.harmonic,v.harmonicGain,v.mix,v.lowpass,v.level,v.pan])node.disconnect();
    };
    v.fundamental.stop(t+.14);v.harmonic.stop(t+.14);
  }
  function update(s:SoundScene){
    const active=(s.vehicles??[]).filter(v=>v.occupied&&Number.isFinite(v.speed))
      .map(v=>({v,d:Math.hypot(v.position[0]-s.position[0],v.position[1]-s.position[1],v.position[2]-s.position[2])}))
      .filter(({v,d})=>d<RANGE||v.id===s.playerVehicle)
      .sort((a,b)=>(a.v.id===s.playerVehicle?-1:b.v.id===s.playerVehicle?1:a.d-b.d))
      .slice(0,MAX_VOICES);
    const keep=new Set(active.map(({v})=>v.id));
    for(const [id,voice] of voices)if(!keep.has(id)){stop(voice);voices.delete(id);}
    for(const {v,d} of active){
      let voice=voices.get(v.id);
      if(voice&&voice.kind!==v.kind){stop(voice);voices.delete(v.id);voice=undefined;}
      if(!voice){voice=make(v);voices.set(v.id,voice);}
      const speed=clamp(Math.abs(v.speed),0,32),dt=Math.max(.04,c.currentTime-voice.at);
      const load=clamp((speed-voice.speed)/dt/4,0,1);voice.speed=speed;voice.at=c.currentTime;
      const motor=v.kind==='motor';
      // Smoothly changing engine pitch with gentle gear/load character.
      const pitch=(motor?53:34)+speed*(motor?4.2:2.35)+load*(motor?15:9);
      glide(voice.fundamental.frequency,pitch);
      glide(voice.harmonic.frequency,pitch*(motor?2:1.5));
      glide(voice.lowpass.frequency,(motor?410:250)+speed*(motor?29:18)+load*260);
      glide(voice.harmonicGain.gain,(motor?.16:.25)+load*.1);
      const tail=clamp((RANGE-d)/5,0,1);
      const own=v.id===s.playerVehicle;
      glide(voice.level.gain,(own?.11:.085)*(own?1:tail)*(.7+.3*load),.045);
      glide(voice.pan.positionX,v.position[0],.035);
      glide(voice.pan.positionY,v.position[1]+.6,.035);
      glide(voice.pan.positionZ,v.position[2],.035);
    }
  }
  function dispose(){for(const voice of voices.values())stop(voice,true);voices.clear();}
  return {update,dispose};
}
