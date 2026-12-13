import { defaults, type Entity, type Settings, type Environment, type V3, type World } from '../contract.ts';
import { CreativeEditor } from './creative.ts';
import { SceneIndex } from './scene.ts';
import { Walker } from './player.ts';
import { Handling } from './carry.ts';
import { Household, initialState } from './household.ts';
import { clamp, dist, editableFurniture, finite, motion } from './geometry.ts';
import { parseSave, sanitizeSettings } from './save.ts';
import type { ActionResult, InputFrame, LiveState, SaveData } from './types.ts';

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
    this.creative=options.creative?new CreativeEditor(this):null;
    this.refresh();
  }
  get player(){return this.walker.player;}
  get eye(){return this.walker.eye;}
  get zone(){return this.scene.zoneAt(this.player.position);}
  get held(){return this.handling.held;}
  get renderObjects(){return this.creative?.renderObjects??this.objects;}
  get actions(){
    if(this.creative?.selected)return [
      {id:'place',label:'Taruh'},{id:'recolor',label:'Warna'},{id:'rotate',label:'Putar'},
      {id:'cancel',label:'Batal'},{id:'reset-placement',label:'Asal'}
    ];
    const out=this.household.actions(this.target);
    if(this.creative?.canBegin)out.unshift({id:'edit',label:'Tata'});
    return out;
  }
  get physics(){return this.handling.engine;}
  setSettings(s:Settings){Object.assign(this.settings,sanitizeSettings(s));}
  look(dx:number,dy:number){if(!this.stopped)this.walker.look(dx,dy,this.settings);}
  refresh(){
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
      this.walker.tick(this.jumpQueued&&!input.jump?{...input,jump:true}:input,FIXED,this.settings,this.environment.weather);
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
  stop(){this.walker.stop();this.jumpQueued=false;this.remainder=0;}
  adjustCarry(delta:number){
    this.handling.distance=clamp(this.handling.distance+finite(delta),.52,1.65);
  }
  act(verb='use'):ActionResult{
    if(this.stopped)return {ok:false,verb,message:''};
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
    if(ok){this.stop();if(this.held)this.handling.tick(1);this.refresh();}
    return ok;
  }
  snapshot():SaveData{
    const data:SaveData={version:1,savedAt:Date.now(),player:this.walker.pose,
      settings:{...this.settings},environment:{...this.environment},objects:structuredClone(this.objects)};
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
    this.creative?.resetHistory();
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
