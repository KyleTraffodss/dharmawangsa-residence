import type { SoundScene } from './types';

type Vec = readonly [number, number, number];
type PoolSound = { position: Vec; pump: boolean };
type SpatialLoop = { source: AudioBufferSourceNode; filter: BiquadFilterNode; level: GainNode; pan: PannerNode };
const distance = (a: Vec, b: Vec) => Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);
const cap = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi,n));

/** Original algorithmic outdoor detail. One noise buffer, bounded voices,
 * no recordings, downloads, microphone, timers, or external music assets. */
export function createAmbienceAudio(c: AudioContext, out: AudioNode) {
  let seed = 0x97a1b133, dead = false, nextBird = c.currentTime + 3;
  const random = () => {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  const buffer = c.createBuffer(1,Math.round(c.sampleRate*2.3),c.sampleRate);
  const data = buffer.getChannelData(0);
  for(let i=0;i<data.length;i++) data[i]=random()*2-1;
  // Crossfade the loop's two ends to remove discontinuities.
  const edge=Math.min(Math.floor(c.sampleRate*.04),Math.floor(data.length/2));
  for(let i=0;i<edge;i++){
    const weight=i/edge;
    data[i]=data[i]*weight;
    data[data.length-1-i]*=weight;
  }
  const glide = (p: AudioParam,value:number,t=.16) => p.setTargetAtTime(value,c.currentTime,t);
  const gain = (to:AudioNode) => { const g=c.createGain();g.gain.value=0;g.connect(to);return g; };
  const spatial = (to:AudioNode) => {
    const p=c.createPanner();
    p.panningModel='equalpower'; p.distanceModel='inverse';
    p.refDistance=2.6;p.rolloffFactor=1.1;p.maxDistance=34;
    p.connect(to);return p;
  };
  const place = (p:PannerNode,v:Vec) => {
    glide(p.positionX,v[0],.08);glide(p.positionY,v[1],.08);glide(p.positionZ,v[2],.08);
  };
  const noise = (to: AudioNode, hz: number) => {
    const source=c.createBufferSource(),filter=c.createBiquadFilter();
    source.buffer=buffer;source.loop=true;
    filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=.52;
    source.connect(filter);filter.connect(to);
    source.start(0,random()*buffer.duration);
    return {source,filter};
  };
  const windLevel=gain(out),wind=noise(windLevel,470);
  const water: SpatialLoop[] = Array.from({length:2},()=>{
    const pan=spatial(out),level=gain(pan),voice=noise(level,1250);
    return {...voice,level,pan};
  });
  let chirp: { oscillator:OscillatorNode; filter:BiquadFilterNode; level:GainNode; pan:PannerNode } | undefined;
  function bird(p: Vec, outside:number){
    if(chirp)return;
    const now=c.currentTime,pan=spatial(out),level=gain(pan);
    place(pan,p);
    const oscillator=c.createOscillator(),filter=c.createBiquadFilter();
    oscillator.type='sine';filter.type='bandpass';filter.frequency.value=2600;filter.Q.value=.8;
    oscillator.connect(filter);filter.connect(level);
    const pitch=1800+random()*920,duration=.23+random()*.09;
    oscillator.frequency.setValueAtTime(pitch*.81,now);
    oscillator.frequency.exponentialRampToValueAtTime(pitch*1.19,now+.055);
    oscillator.frequency.exponentialRampToValueAtTime(pitch*.92,now+.12);
    oscillator.frequency.exponentialRampToValueAtTime(pitch*1.09,now+duration*.78);
    oscillator.frequency.exponentialRampToValueAtTime(pitch*.83,now+duration);
    const amp=.13*outside;
    level.gain.setValueAtTime(0,now);
    level.gain.linearRampToValueAtTime(amp,now+.018);
    level.gain.linearRampToValueAtTime(.02*outside,now+.085);
    level.gain.linearRampToValueAtTime(amp*.72,now+.122);
    level.gain.linearRampToValueAtTime(0,now+duration);
    const voice={oscillator,filter,level,pan};chirp=voice;
    oscillator.onended=()=>{
      oscillator.disconnect();filter.disconnect();level.disconnect();pan.disconnect();
      if(chirp===voice)chirp=undefined;
    };
    oscillator.start(now);oscillator.stop(now+duration+.025);
  }
  function update(s:SoundScene){
    if(dead)return;
    const p=s.position,zone=s.zone,day=s.environment.hour>5.5&&s.environment.hour<18.4,rain=s.environment.weather==='rain';
    const enclosed=(!zone.startsWith('EXT_')&&!zone.includes('BALCONY')) ||
      /(?:_LOUNGE|_MULTIPURPOSE|_BATH|_BED|_LIVING|_KITCHEN|_DINING|_FOYER)(?:_|$)/.test(zone);
    const outside=enclosed?.10+cap(s.openings??0,0,1)*.40:1;
    const active=s.environment.running&&!s.underwater;
    const greenery=zone.includes('PARK')||zone.includes('GARDEN');
    glide(windLevel.gain,active?outside*(rain?.08:greenery?.18:.10):0);
    glide(wind.filter.frequency, rain?640:greenery?540:370,.7);
    const poolData=(s as SoundScene & {pools?: readonly PoolSound[]}).pools;
    const sources=poolData??(s.emitters??[]).filter(e=>e.sound==='pump').map(e=>({position:e.position,pump:(e.level??1)>0}));
    const nearby=sources.map(pool=>({pool,d:distance(p,pool.position)})).filter(e=>e.d<30).sort((a,b)=>a.d-b.d).slice(0,water.length);
    water.forEach((voice,i)=>{
      const item=nearby[i];
      if(!item||!s.environment.running){glide(voice.level.gain,0);return;}
      place(voice.pan,item.pool.position);
      glide(voice.filter.frequency,s.underwater?365:item.pool.pump?1460:930,.35);
      glide(voice.level.gain,(s.underwater?.09:outside*(item.pool.pump?.25:.12))*cap((30-item.d)/12,0,1));
    });
    if(c.currentTime>=nextBird){
      nextBird=c.currentTime+10+random()*21;
      if(active&&day&&!rain&&outside>.25){
        const angle=random()*Math.PI*2,r=6+random()*5;
        bird([p[0]+Math.cos(angle)*r,p[1]+2.7,p[2]+Math.sin(angle)*r],outside*(greenery?1:.65));
      }
    }
  }
  function dispose(){
    if(dead)return;dead=true;
    wind.source.stop();wind.source.disconnect();wind.filter.disconnect();windLevel.disconnect();
    for(const voice of water){voice.source.stop();voice.source.disconnect();voice.filter.disconnect();voice.level.disconnect();voice.pan.disconnect();}
    if(chirp){
      const v=chirp;chirp=undefined;v.oscillator.onended=null;
      try{v.oscillator.stop();}catch{/* Already ended. */}
      v.oscillator.disconnect();v.filter.disconnect();v.level.disconnect();v.pan.disconnect();
    }
  }
  return {update,dispose};
}
