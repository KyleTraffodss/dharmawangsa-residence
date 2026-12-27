import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaults} from '../src/contract.ts';
import {createVehicleAudio} from '../src/ui/audio-vehicle.ts';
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
 createOscillator(){return this.source('oscillator');}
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
 for(const cue of ['step_grass','step_tile','step_asphalt','door','horn','brake','impact','ui']){const before=c.sources.length;a.cue(cue,[2,0,0]);assert.ok(c.sources.length>before,cue);}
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