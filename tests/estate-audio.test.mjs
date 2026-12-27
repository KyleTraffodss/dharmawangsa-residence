import {test} from 'node:test';
import assert from 'node:assert/strict';
import {moduleFor} from './mobile-viewport.fixture.mjs';
import {defaults} from '../src/contract.ts';
import {createVehicleAudio,engineTone} from '../src/ui/audio-vehicle.ts';
import {createAmbienceAudio} from '../src/ui/audio-ambience.ts';
import {createFxAudio} from '../src/ui/audio-fx.ts';
import {createMusicAudio} from '../src/ui/audio-music.ts';
// Structural test double; no sound is rendered or heard.
class Param {
 value=0;
 setTargetAtTime(v,t,k){assert.ok(Number.isFinite(v)&&Number.isFinite(t)&&k>0);this.value=v;}
 setValueAtTime(v,t){assert.ok(Number.isFinite(v)&&Number.isFinite(t));this.value=v;}
 exponentialRampToValueAtTime(v,t){assert.ok(v>0&&Number.isFinite(t));this.value=v;}
 linearRampToValueAtTime(v,t){this.setValueAtTime(v,t);}
 cancelScheduledValues(t){assert.ok(Number.isFinite(t));}
}
class Context {
 currentTime=0;sampleRate=8000;state='running';nodes=[];sources=[];
 node(kind){const n={kind,links:new Set(),connect(to){this.links.add(to);return to;},disconnect(){this.links.clear();},gain:new Param(),frequency:new Param(),Q:new Param(),positionX:new Param(),positionY:new Param(),positionZ:new Param(),playbackRate:new Param()};this.nodes.push(n);return n;}
 source(kind){const c=this,n=this.node(kind);n.started=false;n.ended=false;n.stopAt=Infinity;n.start=function(t=0){assert.ok(!this.started&&Number.isFinite(t));this.started=true;};n.stop=function(t=c.currentTime){this.stopAt=t;};this.sources.push(n);return n;}
 createGain(){return this.node('gain');}
 createBiquadFilter(){return this.node('filter');}
 createPanner(){return this.node('panner');}
 createOscillator(){const n=this.source('oscillator');n.setPeriodicWave=w=>{n.wave=w;};return n;}
 createPeriodicWave(real,imag){assert.ok(real.length===imag.length&&real.length>4);assert.ok([...real,...imag].every(Number.isFinite));return {real,imag};}
 createBufferSource(){return this.source('buffer');}
 createBuffer(ch,len,rate){const a=Array.from({length:ch},()=>new Float32Array(len));return {duration:len/rate,getChannelData:i=>a[i]};}
 advance(dt){this.currentTime+=dt;for(const n of this.sources)if(n.started&&!n.ended&&n.stopAt<=this.currentTime){n.ended=true;n.onended?.();}}
 active(){return this.sources.filter(n=>n.started&&!n.ended);}
}
const scene=(patch={})=>({settings:{...defaults,music:false,muted:false},environment:{hour:12,weather:'clear',running:true},position:[0,0,0],yaw:0,zone:'EXT_PARK',emitters:[],...patch});
const vehicle=(id,x=1,occupied=true,kind='car')=>({id,kind,position:[x,0,0],yaw:0,speed:0,steering:0,wheelRotation:0,suspension:0,occupied});
function drained(c,out){c.advance(1);assert.equal(c.active().length,0);assert.ok(c.nodes.filter(n=>n!==out).every(n=>n.links.size===0),'owned graph released');}
test('vehicle audio bounds voices by occupancy, distance and count',()=>{
 const c=new Context(),out=c.node('out'),a=createVehicleAudio(c,out);
 const cars=Array.from({length:8},(_,i)=>vehicle('car'+i,i+1));
 a.update(scene({vehicles:[...cars,vehicle('parked',0,false),vehicle('far',60)]}));assert.equal(c.active().length,8);
 const voices=c.active().slice(),old=voices.map(n=>n.frequency.value);
 for(const v of cars)v.speed=8;
 c.advance(.1);a.update(scene({vehicles:cars}));assert.deepEqual(c.active(),voices);assert.ok(voices.some((n,i)=>n.frequency.value>old[i]));
 a.update(scene({vehicles:[]}));c.advance(.2);assert.equal(c.active().length,0);
 a.update(scene({vehicles:[vehicle('motor',60,true,'motor')],playerVehicle:'motor'}));assert.equal(c.active().length,2);
 a.dispose();drained(c,out);
});
test('wind, nearest pools and birds use bounded sources and release graph',()=>{
 const c=new Context(),out=c.node('out'),a=createAmbienceAudio(c,out);
 assert.equal(c.active().length,3);
 const pools=[{position:[0,0,1],pump:true},{position:[3,0,1],pump:false},{position:[4,0,1],pump:true}];
 a.update(scene({pools}));c.advance(4);a.update(scene({pools}));assert.equal(c.active().length,4);
 a.update(scene({pools,underwater:true}));assert.ok(c.active().length<=4);
 c.advance(1);a.update(scene({zone:'VILLA_01_LIVING',pools,environment:{hour:12,weather:'clear',running:false}}));assert.equal(c.active().length,3);
 a.dispose();a.dispose();drained(c,out);
});
test('foley maps steps, door, horn, brake, impact and UI with voice cap',()=>{
 const c=new Context(),out=c.node('out'),a=createFxAudio(c,out);
 c.state='suspended';a.cue('horn');assert.equal(c.active().length,0);c.state='running';
 for(const cue of ['step_grass','step_tile','step_asphalt','door','horn','horn:motor','brake','brake:motor','impact','ui']){const before=c.sources.length;a.cue(cue,[2,0,0]);assert.ok(c.sources.length>before,cue);}
 const before=c.sources.length;a.cue('horn',undefined,0);assert.equal(c.sources.length,before);
 for(let i=0;i<30;i++)a.cue('horn');c.advance(.01);assert.ok(c.active().length<=40,'at most ten active cue groups');
 a.dispose();a.dispose();drained(c,out);const end=c.sources.length;a.cue('horn');assert.equal(c.sources.length,end);
});
test('original music is opt-in, muted and reuses the same three voices',()=>{
 const c=new Context(),out=c.node('out'),a=createMusicAudio(c,out);
 a.update(scene());assert.equal(c.sources.length,0);
 a.update(scene({settings:{...defaults,music:true,muted:true}}));assert.equal(c.sources.length,0);
 a.update(scene({settings:{...defaults,music:true,muted:false}}));assert.equal(c.active().length,3);
 const bus=c.nodes.find(n=>n.kind==='gain'&&n.links.has(out));assert.equal(bus.gain.value,.32);
 const old=c.active().map(n=>n.frequency.value);c.advance(12);a.update(scene({settings:{...defaults,music:true}}));assert.notDeepEqual(c.active().map(n=>n.frequency.value),old);
 a.update(scene({settings:{...defaults,music:true,muted:true}}));assert.equal(bus.gain.value,0);
 a.update(scene({settings:{...defaults,music:false}}));assert.equal(bus.gain.value,0);
 a.update(scene({settings:{...defaults,music:true,muted:false}}));assert.equal(bus.gain.value,.32);assert.equal(c.sources.length,3);
 a.dispose();a.dispose();drained(c,out);
});
test('engine spectrum puts both distinct idle tones in laptop speaker range, revs and remains finite',()=>{
 const car=engineTone('car',0,0),motor=engineTone('motor',0,0);
 assert.ok(car.harmonic>=170&&motor.harmonic>=200);
 assert.ok(car.pitch<motor.pitch&&car.cutoff<motor.cutoff);
 for(const kind of ['car','motor']){
  const idle=engineTone(kind,0,0),loaded=engineTone(kind,8,4);
  assert.ok(loaded.pitch>idle.pitch&&loaded.harmonic>idle.harmonic&&loaded.cutoff>idle.cutoff);
  assert.ok(engineTone(kind,8,-6).level<engineTone(kind,8,0).level);
  assert.ok(Object.values(engineTone(kind,NaN,NaN)).every(Number.isFinite));
 }
});
test('player cabin engine remains audible and centered; moving AI attenuates spatially, mute releases voices',()=>{
 const c=new Context(),out=c.node('out'),a=createVehicleAudio(c,out);
 const own=vehicle('hero-suv',0,true),ai=vehicle('scooter',5,true,'motor');
 ai.driver='ai';
 a.update(scene({vehicles:[own,ai,vehicle('parked',2,false)],playerVehicle:own.id}));
 const panners=c.nodes.filter(n=>n.kind==='panner');
 assert.equal(c.active().length,4);assert.equal(panners.length,2);
 const timbres=c.active().filter(n=>n.wave).map(n=>n.wave.real.length);
 assert.deepEqual(timbres,[8,10],'distinct band-limited combustion timbres');
 assert.deepEqual(panners.map(p=>[p.positionX.value,p.positionY.value,p.positionZ.value]),[[0,0,0],[5,.6,0]]);
 const gain=panners.map(p=>c.nodes.find(n=>n.kind==='gain'&&n.links.has(p)).gain.value);
 assert.ok(gain[0]>.25&&gain[1]>.18&&gain[0]>gain[1]);
 a.update(scene({vehicles:[own,ai],playerVehicle:own.id,settings:{...defaults,sfx:0}}));
 c.advance(.2);assert.equal(c.active().length,0);
 a.dispose();drained(c,out);
});
test('AI abrupt deceleration cues brakes once; rapid spatial churn retains bounded fading voices',()=>{
 const c=new Context(),out=c.node('out'),a=createVehicleAudio(c,out);
 const ai=vehicle('ai-bike',3,true,'motor');ai.driver='ai';ai.speed=8;
 a.update(scene({vehicles:[ai]}));const before=c.sources.length;
 c.advance(.15);ai.speed=6;a.update(scene({vehicles:[ai]}));
 assert.ok(c.sources.length>before,'AI brake adds transient foley');
 const braked=c.sources.length;c.advance(.15);ai.speed=4;a.update(scene({vehicles:[ai]}));
 assert.equal(c.sources.length,braked,'brake cooldown prevents repeating every frame');
 c.advance(1);
 for(let i=0;i<30;i++)a.update(scene({vehicles:Array.from({length:4},(_,j)=>vehicle('v'+i+'-'+j,j+1))}));
 assert.ok(c.active().filter(n=>n.stopAt>c.currentTime).length<=16,'four live and four fading engines max');
 a.dispose();a.dispose();drained(c,out);const end=c.sources.length;
 a.update(scene({vehicles:[vehicle('postdispose')]}));
 assert.equal(c.sources.length,end);
});
test('explicit parked engine start/stop and scene reset avoid stale engines on re-entry',()=>{
 const c=new Context(),out=c.node('out'),a=createVehicleAudio(c,out);
 const hero=vehicle('estate.hero-car',2,false);hero.engineOn=false;
 a.update(scene({vehicles:[hero]}));assert.equal(c.active().length,0);
 hero.engineOn=true;a.update(scene({vehicles:[hero]}));assert.equal(c.active().length,2);
 hero.occupied=true;hero.engineOn=false;
 a.update(scene({vehicles:[hero],playerVehicle:hero.id}));c.advance(.2);assert.equal(c.active().length,0);
 hero.engineOn=true;a.update(scene({vehicles:[hero],playerVehicle:hero.id}));assert.equal(c.active().length,2);
 a.clear();drained(c,out);
 a.update(scene({vehicles:[vehicle('estate.motor',1,true,'motor')],playerVehicle:'estate.motor'}));
 assert.equal(c.active().length,2);a.dispose();drained(c,out);
});
test('optional QA own and AI buses remain exclusive, ownership changes reroute without duplicate output',()=>{
 const c=new Context(),traffic=c.node('traffic'),own=c.node('own'),a=createVehicleAudio(c,traffic,own);
 const car=vehicle('hero',1),bike=vehicle('ai',5,true,'motor');bike.driver='ai';
 a.update(scene({vehicles:[car,bike],playerVehicle:'hero'}));
 const panners=c.nodes.filter(n=>n.kind==='panner');
 assert.equal(panners.length,2);
 assert.deepEqual([...panners[0].links],[own]);assert.deepEqual([...panners[1].links],[traffic]);
 a.update(scene({vehicles:[car,bike],playerVehicle:undefined}));
 assert.deepEqual([...panners[0].links],[traffic]);assert.deepEqual([...panners[1].links],[traffic]);
 assert.equal(c.active().length,4);a.dispose();c.advance(1);
 assert.equal(c.active().length,0);assert.ok(c.nodes.every(n=>n.links.size===0));
});
test('QA scalar audio meter computes RMS/peak and audible dominant frequency without returning samples',()=>{
 const {readAudioMeter}=moduleFor('src/ui/audio.ts');
 const sampleRate=48000,fftSize=4096,bin=16;
 const node={fftSize,frequencyBinCount:fftSize/2,
   getFloatTimeDomainData:array=>{for(let i=0;i<array.length;i++)array[i]=.2*Math.sin(2*Math.PI*bin*i/fftSize);},
   getFloatFrequencyData:array=>{array.fill(-Infinity);array[2]=-3;array[bin]=-14;array[37]=-30;}
 };
 const result=readAudioMeter(node,sampleRate);
 assert.ok(Math.abs(result.rms-.2/Math.sqrt(2))<1e-6);assert.ok(Math.abs(result.peak-.2)<1e-6);
 assert.equal(result.dominantHz,187.5);assert.equal(result.dominantDb,-14);
 assert.deepEqual(Object.keys(result).sort(),['dominantDb','dominantHz','peak','rms']);
 const silence=readAudioMeter({...node,getFloatTimeDomainData:a=>a.fill(0),getFloatFrequencyData:a=>a.fill(-Infinity)},sampleRate);
 assert.equal(silence.rms,0);assert.equal(silence.peak,0);assert.equal(silence.dominantHz,0);assert.equal(silence.dominantDb,null);
});