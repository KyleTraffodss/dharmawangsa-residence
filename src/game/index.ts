import { defaults, type Entity, type Settings, type Environment, type V3, type World } from '../contract.ts';
import { CreativeEditor } from './creative.ts';
import { SceneIndex } from './scene.ts';
import { Walker } from './player.ts';
import { Handling } from './carry.ts';
import { Household, initialState } from './household.ts';
import { clamp, dist, editableFurniture, finite, motion } from './geometry.ts';
import { parseSave, sanitizeSettings } from './save.ts';
import type { ActionResult, BodyPose, InputFrame, LiveState, SaveData, VehicleState } from './types.ts';
import { stepVehicle } from './vehicles.ts';
import { createTraffic } from './traffic-paths.ts';
import { stepTraffic } from './traffic.ts';

export type * from './types.ts';
export { piecePose, pieceOwners, transformPoint, motion } from './geometry.ts';
export { SaveStore, parseSave, sanitizeSettings } from './save.ts';

const sky=():Environment=>({hour:15.8,weather:'clear',running:false});
const FIXED=1/60;
const aliases:Record<string,string>={
  'change-channel':'channel','adjust-volume':'volume','adjust-temperature':'adjust',
  'change-mode':'mode','adjust-level':'adjust','set-temperature':'adjust','adjust-speed':'adjust',
  'set-timer':'duration','lift-seat':'lift','dim':'adjust','brew':'start','get-up':'stand'
};

export type GameOptions={creative?:boolean};
export class Residence {
  readonly creative:CreativeEditor|null;
  world:World; settings:Settings; environment=sky();
  objects:Record<string,LiveState>=Object.create(null);
  scene:SceneIndex; walker:Walker; handling:Handling; household:Household;
  ready:Promise<void>; target:Entity|null=null;
  vehicles:VehicleState[]=[];
  private activeVehicleId?:string;
  private vehicleReturn?:BodyPose;
  private events:ActionResult[]=[];
  private remainder=0; private stopped=false; private jumpQueued=false;
  private aimedAt={x:0,y:0,z:0,yaw:0,pitch:0,revision:-1};
  constructor(world:World,settings:Settings=defaults,options:GameOptions={}){
    this.world=world;this.settings=sanitizeSettings(settings);
    for(const e of world.entities)this.objects[e.id]=initialState(e);
    const emit=(ev:ActionResult)=>{if(this.events.length<128)this.events.push(ev);};
    this.scene=new SceneIndex(world,this.objects);
    this.walker=new Walker(this.scene,emit);
    this.handling=new Handling(this.scene,this.walker,emit);
    this.household=new Household(this.scene,this.walker,this.handling,emit);
    this.ready=this.handling.ready;
    this.resetVehicles();
    this.creative=options.creative?new CreativeEditor(this):null;
    this.refresh();
  }
  get player(){return this.walker.player;}
  get vehicle(){return this.vehicles.find(v=>v.id===this.activeVehicleId);}
  get nearVehicle(){
    if(this.vehicle||this.creative||this.walker.seat||this.held||!this.player.grounded)return undefined;
    return this.vehicles.filter(v=>{
      if(v.driver==='ai')return false;
      const dx=v.position[0]-this.player.position[0],dz=v.position[2]-this.player.position[2];
      const d=Math.hypot(dx,dz),dy=Math.abs(v.position[1]-this.player.position[1]);
      if(dy>.25||d>2.65||d<.001)return false;
      const eye=this.walker.eye,point:V3=[v.position[0],v.position[1]+.9,v.position[2]];
      const length=dist(eye,point),dir=point.map((p,i)=>(p-eye[i])/length) as V3;
      return this.scene.barrier(eye,dir,length)>=length-.1;
    }).sort((a,b)=>dist(a.position,this.player.position)-dist(b.position,this.player.position))[0];
  }
  get cameraYaw(){return this.vehicle?.yaw??this.player.yaw;}
  get cameraPitch(){return this.vehicle?-.23:this.player.pitch;}
  get eye():V3{
    const v=this.vehicle;if(!v)return this.walker.eye;
    const s=Math.sin(v.yaw),c=Math.cos(v.yaw),length=v.kind==='car'?5.8:4.1;
    const origin:V3=[v.position[0],v.position[1]+1.45,v.position[2]];
    const delta:V3=[s*length,1.7,c*length],d=Math.hypot(...delta),dir=delta.map(n=>n/d) as V3;
    const distance=Math.min(d,Math.max(.2,this.scene.barrier(origin,dir,d,.12)-.16));
    return origin.map((n,i)=>n+dir[i]*distance) as V3;
  }
  private resetVehicles(){
    this.activeVehicleId=undefined;this.vehicleReturn=undefined;
    this.vehicles=this.world.zones.some(z=>z.id==='EXT_FACILITY_PARKING')?[
      {id:'estate.car',kind:'car',position:[58.35,0,19.775],yaw:Math.PI/2,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:false},
      {id:'estate.motor',kind:'motor',position:[59.35,0,23.075],yaw:Math.PI/2,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:false}
      ,...createTraffic()
    ]:[];
  }
  private overlapsVehicle(pos:V3,v:VehicleState,pad=.285){
    const dx=pos[0]-v.position[0],dz=pos[2]-v.position[2],c=Math.cos(v.yaw),s=Math.sin(v.yaw);
    const x=dx*c-dz*s,z=dx*s+dz*c;
    return Math.abs(pos[1]-v.position[1])<1.7&&Math.abs(x)<(v.kind==='car'?.91:.34)+pad&&Math.abs(z)<(v.kind==='car'?2.075:.95)+pad;
  }
  private exitPose(v:VehicleState):BodyPose|undefined{
    const c=Math.cos(v.yaw),s=Math.sin(v.yaw),width=v.kind==='car'?1.42:.87,length=v.kind==='car'?2.62:1.5;
    for(const [right,back] of [[width,0],[-width,0],[0,length],[0,-length]]){
      const point:V3=[v.position[0]+right*c+back*s,v.position[1],v.position[2]-right*s+back*c];
      if(this.scene.inPool(point[0],point[2])||!this.scene.portableSafe(point))continue;
      const safe=this.walker.safe(point,0);
      if(safe&&!this.vehicles.some(other=>this.overlapsVehicle(safe,other)))return {position:safe,yaw:v.yaw,pitch:0};
    }
  }
  private enterVehicle():ActionResult{
    const v=this.nearVehicle;if(!v)return {ok:false,verb:'enter-vehicle',message:'Dekati kendaraan dahulu.'};
    this.vehicleReturn=this.walker.pose;
    this.activeVehicleId=v.id;v.occupied=true;v.speed=0;this.walker.stop();
    this.syncVehicle(v);
    return {ok:true,verb:'enter-vehicle',id:v.id,message:v.kind==='car'?'Mengemudi mobil.':'Mengendarai motor.',sound:'vehicle'};
  }
  private syncVehicle(v:VehicleState){
    Object.assign(this.player,{position:[...v.position],yaw:v.yaw,pitch:0,mode:'seated',grounded:true,underwater:false});
    this.walker.eye=[v.position[0],v.position[1]+1.45,v.position[2]];
    this.target=null;
  }
  private exitVehicle():ActionResult{
    const v=this.vehicle;if(!v)return {ok:false,verb:'exit-vehicle',message:''};
    if(Math.abs(v.speed)>.4)return {ok:false,verb:'exit-vehicle',message:'Hentikan kendaraan dahulu.'};
    const pose=this.exitPose(v);
    if(!pose||!this.walker.warp(pose.position,pose.yaw,pose.pitch,0))return {ok:false,verb:'exit-vehicle',message:'Ruang turun terhalang.',sound:'blocked'};
    v.occupied=false;v.speed=0;this.activeVehicleId=undefined;this.vehicleReturn=undefined;this.refresh();
    return {ok:true,verb:'exit-vehicle',id:v.id,message:'Turun kendaraan.',sound:'vehicle'};
  }
  get zone(){return this.scene.zoneAt(this.player.position);}
  get held(){return this.handling.held;}
  get renderObjects(){return this.creative?.renderObjects??this.objects;}
  get actions(){
    if(this.vehicle)return [{id:'exit-vehicle',label:'Turun kendaraan'}];
    if(this.nearVehicle)return [{id:'enter-vehicle',label:this.nearVehicle.kind==='car'?'Masuk mobil':'Naik motor'}];
    if(this.creative?.selected)return [
      {id:'place',label:'Taruh'},{id:'recolor',label:'Warna'},{id:'rotate',label:'Putar'},
      {id:'cancel',label:'Batal'},{id:'reset-placement',label:'Asal'}
    ];
    const out=this.household.actions(this.target);
    if(this.creative?.canBegin)out.unshift({id:'edit',label:'Tata'});
    return out;
  }
  get physics(){return this.handling.engine;}
  setSettings(s:Settings){
    const clean=sanitizeSettings(s);
    if(clean.muted===undefined)delete this.settings.muted;
    if(clean.music===undefined)delete this.settings.music;
    if(clean.graphics===undefined)delete this.settings.graphics;
    Object.assign(this.settings,clean);
  }
  look(dx:number,dy:number){if(!this.stopped&&!this.vehicle)this.walker.look(dx,dy,this.settings);}
  refresh(){
    if(this.vehicle){this.target=null;return null;}
    const [x,y,z]=this.eye;
    this.aimedAt={x,y,z,yaw:this.player.yaw,pitch:this.player.pitch,revision:this.scene.revision};
    const seat=this.walker.seat;
    const aim=this.scene.target(this.eye,this.walker.direction,seat??this.held);
    this.target=seat&&(!aim||['seat','lie','carry','pool','inspect'].includes(aim.kind))?seat:aim;
    return this.target;
  }
  step(dt:number,input:InputFrame={}){
    if(this.stopped)return;
    if(input.lookX||input.lookY)this.look(input.lookX??0,input.lookY??0);
    if(this.creative?.selected){
      this.creative.step(clamp(finite(dt),0,.14),input);
      return;
    }
    this.remainder=Math.min(FIXED*8,this.remainder+clamp(finite(dt),0,.14));
    this.jumpQueued||=!!input.jump;
    while(this.remainder>=FIXED-1e-9){
      const v=this.vehicle;
      if(v){stepVehicle(v,input,FIXED,this.scene,this.vehicles.filter(other=>other!==v));this.syncVehicle(v);}
      else{
        const prior=this.walker.pose;
        this.walker.tick(this.jumpQueued&&!input.jump?{...input,jump:true}:input,FIXED,this.settings,this.environment.weather);
        if(!this.walker.seat&&this.vehicles.some(other=>this.overlapsVehicle(this.player.position,other)))this.walker.warp(prior.position,prior.yaw,prior.pitch,0);
      }
      for(const traffic of this.vehicles)if(traffic.driver==='ai'){
        stepTraffic(traffic,FIXED,this.scene,this.vehicles.filter(other=>other!==traffic),v?undefined:this.player.position);
      }
      this.jumpQueued=false;
      this.household.tick(FIXED,this.environment);
      this.handling.tick(FIXED);
      this.remainder-=FIXED;
    }
    const a=this.aimedAt;
    if(this.scene.revision!==a.revision||this.eye[0]!==a.x||this.eye[1]!==a.y||this.eye[2]!==a.z||
      this.player.yaw!==a.yaw||this.player.pitch!==a.pitch)this.refresh();
  }
  drainEvents(){
    const out=this.events;this.events=[];return out;
  }
  stop(){this.walker.stop();if(this.vehicle)this.vehicle.speed=0;this.jumpQueued=false;this.remainder=0;}
  adjustCarry(delta:number){
    this.handling.distance=clamp(this.handling.distance+finite(delta),.52,1.65);
  }
  act(verb='use'):ActionResult{
    if(this.stopped)return {ok:false,verb,message:''};
    if(this.vehicle&&(verb==='use'||verb==='interact'||verb==='exit'||verb==='exit-vehicle'))return this.exitVehicle();
    if(!this.vehicle&&(verb==='enter-vehicle'||((verb==='use'||verb==='interact')&&this.nearVehicle)))return this.enterVehicle();
    const target=this.refresh();
    const actions=this.actions;
    let chosen=Object.hasOwn(aliases,verb)?aliases[verb]:verb;
    if(chosen==='use'||chosen==='interact')chosen=actions[0]?.id??'use';
    if(chosen==='alternate')chosen=actions[1]?.id??actions[0]?.id??'inspect';
    if(chosen==='toggle'&&['open','close'].includes(actions[0]?.id))chosen=actions[0].id;
    const editor=this.creative;
    if(editor){
      if(chosen==='undo')return editor.undo();
      if(chosen==='redo')return editor.redo();
      if(chosen==='edit')return editor.begin();
      if(editor.selected){
        switch(chosen){
          case 'place':return editor.place();
          case 'recolor':return editor.recolor();
          case 'rotate':return editor.rotate();
          case 'reset-placement':return editor.resetItem();
          case 'drop':case 'cancel':return editor.cancel();
          default:return {ok:false,verb:chosen,message:'Taruh atau batalkan dulu.'};
        }
      }
      if(chosen==='move'&&target&&actions.some(a=>a.id==='move')){
        const reason=editor.travelReason(target);
        if(reason)return {ok:false,verb:chosen,message:reason,sound:'blocked'};
      }
    }
    let result:ActionResult;
    if(this.walker.seat&&['stand','exit'].includes(chosen)){
      const ok=this.walker.stand();result={ok,verb:'stand',id:target?.id,message:ok?'Berdiri.':'Ruang gerak terhalang.',sound:ok?'seat':'blocked'};
    }else if(this.held&&['drop','throw','place'].includes(chosen)){
      result=this.handling.release(chosen as 'drop'|'throw'|'place',target);
    }else if(this.held&&chosen==='rotate')result=this.handling.rotate();
    else if(this.held&&chosen==='inspect'&&!target)result=this.household.act(this.held,chosen,this.environment);
    else if(!target)return {ok:false,verb:chosen,message:''};
    else if(!actions.some(a=>a.id===chosen))return {ok:false,id:target.id,verb:chosen,message:'Aksi tidak tersedia.',sound:'blocked'};
    else result=this.household.act(target,chosen,this.environment);
    this.refresh();return result;
  }
  teleport(position:V3,yaw=this.player.yaw){
    if(this.stopped||this.creative?.selected)return false;
    const ok=this.walker.warp(position,yaw);
    if(ok){if(this.vehicle){this.vehicle.occupied=false;this.vehicle.speed=0;this.activeVehicleId=undefined;this.vehicleReturn=undefined;}this.stop();if(this.held)this.handling.tick(1);this.refresh();}
    return ok;
  }
  snapshot():SaveData{
    const data:SaveData={version:1,savedAt:Date.now(),player:this.vehicle?(this.exitPose(this.vehicle)??this.vehicleReturn??this.walker.pose):this.walker.pose,
      settings:{...this.settings,...(this.settings.graphics?{graphics:{...this.settings.graphics}}:{})},environment:{...this.environment},objects:structuredClone(this.objects)};
    if(this.creative)data.mode='creative';
    if(this.held){data.held=this.held.id;data.carryDistance=this.handling.distance;}
    if(this.walker.seat){
      data.resting=this.walker.seat.id;data.returnTo=structuredClone(this.walker.returnTo);
      data.posture=this.player.mode==='lying'?'lying':'seated';
    }
    for(const [id,d] of this.handling.drops)data.objects[id].velocity=[...d.speed];
    return data;
  }
  private loadObjects(data?:SaveData){
    this.creative?.resetHistory();this.resetVehicles();
    this.handling.reset();
    for(const e of this.world.entities){
      const state=Object.assign(initialState(e),data?.objects[e.id]);
      this.objects[e.id]=state;
      if(motion(e))this.scene.update(e);
    }
    if(!data)this.handling.resetSupports();
    this.household.resync();this.stop();this.events=[];
  }
  restore(value:unknown):boolean{
    const data=parseSave(value);if(!data||this.stopped||!!this.creative!==(data.mode==='creative'))return false;
    const carry=data.held?this.scene.byId.get(data.held):undefined;
    const seat=data.resting?this.scene.byId.get(data.resting):undefined;
    if(data.held&&carry?.kind!=='carry')return false;
    if(data.resting&&seat?.kind!=='seat'&&seat?.kind!=='lie')return false;
    if(carry&&seat)return false;
    if(this.world.entities.length&&!Object.keys(data.objects).some(k=>this.scene.byId.has(k)))return false;
    for(const [id,s] of Object.entries(data.objects)){
      const e=this.scene.byId.get(id);if(!e)continue;
      const furniture=!!this.creative&&editableFurniture(e);
      if(s.tint!==undefined&&!furniture)return false;
      if(e.kind!=='carry'&&(s.position||s.rotation||s.velocity)&&(!furniture||!s.position||!s.rotation||s.velocity))return false;
      if(s.position&&!this.scene.portableSafe(s.position))return false;
      if(s.velocity&&(id===data.held||s.attachedTo||!s.position))return false;
      if(s.attachedTo){
        const container=this.scene.byId.get(s.attachedTo);
        if(e.kind!=='carry'||!container||!['bin','drawer','table'].includes(container.effect??'')||!s.position||dist(s.position,data.objects[container.id]?.position??container.position)>2.6)return false;
      }
    }
    const pose=data.returnTo&&seat?data.returnTo:data.player;
    if(!this.scene.portableSafe(pose.position))return false;
    if(seat&&dist(pose.position,data.objects[seat.id]?.position??seat.position)>5.75)return false;
    if(this.creative&&!this.creative.accepts(data))return false;
    this.loadObjects(data);
    Object.assign(this.environment,data.environment);this.setSettings(data.settings);
    const ok=this.walker.warp(pose.position,pose.yaw,pose.pitch);
    if(!ok)this.walker.warp(this.world.spawn,this.world.spawnYaw);
    if(ok&&seat){
      this.walker.sit(seat,data.posture?data.posture==='lying':seat.kind==='lie');
      this.player.yaw=data.player.yaw;this.player.pitch=data.player.pitch;
    }
    for(const e of this.world.entities){
      const s=this.objects[e.id];
      if(s.velocity){this.handling.resume(e,s.velocity);delete s.velocity;}
    }
    if(carry){this.handling.grab(carry);this.handling.distance=data.carryDistance??.85;this.handling.tick(1);}
    this.refresh();return true;
  }
  reset(){
    this.loadObjects();Object.assign(this.environment,sky());
    this.walker.warp(this.world.spawn,this.world.spawnYaw);this.refresh();
  }
  dispose(){this.creative?.resetHistory();this.stopped=true;this.handling.dispose();this.events=[];}
}

export function makeGame(world:World,settings:Settings=defaults,options:GameOptions={}){return new Residence(world,settings,options);}
