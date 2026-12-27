import type {V3} from '../contract.ts';

/** Original, short procedural foley. Sources are created only on demand; no
 * recordings, fetches or persistent oscillator loops. */
export function createFxAudio(c:AudioContext,out:AudioNode){
  const voices=new Set<{stop:()=>void}>();
  let noise:AudioBuffer|undefined, dead=false, sequence=0;
  const bounded=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,Number.isFinite(n)?n:min));
  function buffer(){
    if(noise)return noise;
    noise=c.createBuffer(1,Math.ceil(c.sampleRate*.55),c.sampleRate);
    const d=noise.getChannelData(0);let seed=0x93fd1827;
    for(let i=0;i<d.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;d[i]=seed/2147483648-1;}
    return noise;
  }
  function cue(id:string,position?:V3,level=1){
    if(dead||c.state!=='running')return;
    const amount=bounded(level,0,1);if(amount<=0)return;
    const key=id.toLowerCase().trim();
    if(voices.size>=10){const oldest=voices.values().next().value;oldest?.stop();}
    const t=c.currentTime, variation=1+((sequence++%7)-3)*.018;
    const bus=c.createGain();bus.gain.value=amount;
    const all:AudioNode[]=[bus],sources:AudioScheduledSourceNode[]=[];
    let spatial:PannerNode|undefined;
    if(position&&position.every(Number.isFinite)){
      spatial=c.createPanner();spatial.panningModel='equalpower';spatial.distanceModel='inverse';
      spatial.refDistance=1.4;spatial.rolloffFactor=1.15;spatial.maxDistance=35;
      spatial.positionX.value=position[0];spatial.positionY.value=position[1];spatial.positionZ.value=position[2];
      bus.connect(spatial);spatial.connect(out);all.push(spatial);
    }else bus.connect(out);
    function envelope(to:AudioNode,start:number,len:number,peak:number,attack=.007){
      const g=c.createGain(),a=t+start;
      g.gain.setValueAtTime(.0001,a);
      g.gain.exponentialRampToValueAtTime(Math.max(.00011,peak),a+Math.min(attack,len*.34));
      g.gain.exponentialRampToValueAtTime(.0001,a+len);
      g.connect(to);all.push(g);return g;
    }
    function tone(f:number,end:number,len:number,peak:number,delay=0,type:OscillatorType='sine'){
      const o=c.createOscillator();o.type=type;const a=t+delay;
      o.frequency.setValueAtTime(f*variation,a);o.frequency.exponentialRampToValueAtTime(Math.max(25,end*variation),a+len);
      o.connect(envelope(bus,delay,len,peak));sources.push(o);all.push(o);o.start(a);o.stop(a+len+.006);
    }
    function texture(f:number,len:number,peak:number,delay=0,mode:BiquadFilterType='bandpass',q=.65){
      const s=c.createBufferSource();s.buffer=buffer();s.playbackRate.value=variation;
      const filter=c.createBiquadFilter();filter.type=mode;filter.frequency.value=f;filter.Q.value=q;
      s.connect(filter);filter.connect(envelope(bus,delay,len,peak,.012));sources.push(s);all.push(s,filter);
      const a=t+delay;s.start(a,(sequence%11)*.003);s.stop(a+len+.006);
    }
    if(/^(?:foot)?step(?:[:_-]|$)/.test(key)){
      const surface=key.replace(/^(?:foot)?step[:_-]?/,'');
      if(surface==='grass'){texture(1650,.145,.077);texture(780,.09,.052,.016);tone(93,58,.068,.053);}
      else if(surface==='wet'||surface==='water'){texture(1120,.155,.10);tone(210,89,.09,.043,.018);}
      else if(surface==='wood'){tone(151,68,.105,.115);texture(630,.065,.056);}
      else if(surface==='tile'){tone(224,113,.078,.085);texture(2900,.045,.075);}
      else if(surface==='asphalt'){tone(125,62,.085,.085);texture(1200,.11,.084);}
      else {tone(148,68,.085,.10);texture(2100,.075,.065);}
    }else if(key==='horn'||key==='horn:motor'){
      const motor=key.endsWith(':motor');
      tone(motor?530:376,motor?525:373,motor?.18:.27,motor?.22:.20,0,'triangle');
      tone(motor?680:472,motor?675:469,motor?.18:.25,motor?.13:.14,0,'triangle');
    }else if(key==='brake'||key==='brake:motor'){
      const motor=key.endsWith(':motor');
      texture(motor?2850:2300,motor?.17:.24,.142,0,'bandpass',1.35);
      tone(motor?370:310,motor?205:165,.12,.053);
    }else if(['impact','block','blocked','drop','wood','close'].includes(key)){
      tone(88,39,.135,.16);texture(740,.12,.12);texture(1780,.055,.045,.009);
    }else if(['door','hinge','open','vehicle','slide','slider'].includes(key)){
      texture(key==='slide'||key==='slider'?870:1200,.16,.072);
      tone(205,98,.09,.052);texture(2300,.042,.075,.14);tone(490,320,.04,.055,.14);
    }else if(['pool','water','splash','tap'].includes(key)){
      texture(1450,.22,.10);tone(240,104,.10,.035,.026);
    }else if(['cloth','fabric','curtain','seat','lie','carry','pick','throw','garden'].includes(key)){
      texture(1100,.11,.07,0,'lowpass');tone(150,79,.052,.035);
    }else if(key==='bell'){
      tone(690,680,.20,.085);tone(1030,1010,.15,.041,.02);
    }else {
      // Switches, UI confirmations and unknown interaction cues: restrained tick.
      tone(820,580,.036,.046);texture(2500,.027,.037);
    }
    let remaining=sources.length, finished=false;
    function cleanup(){
      if(finished)return;finished=true;voices.delete(voice);
      for(const n of all)try{n.disconnect();}catch{/* already disconnected */}
    }
    const voice={stop:()=>{for(const s of sources)try{s.stop();}catch{/* already ended */}cleanup();}};
    voices.add(voice);
    for(const s of sources)s.onended=()=>{if(--remaining===0)cleanup();};
  }
  function clear(){for(const v of [...voices])v.stop();}
  function dispose(){dead=true;clear();noise=undefined;}
  return {cue,clear,dispose};
}
