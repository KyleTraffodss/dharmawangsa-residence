import type { Entity, Settings, V3, Weather, Zone } from '../contract.ts';
import type { BodyPose, EventSink, InputFrame, Player } from './types.ts';
import { clamp, direction, dist, finite, transformPoint } from './geometry.ts';
import { HEIGHT, RADIUS, SceneIndex, STEP } from './scene.ts';

const EYE=1.65,CROUCH=1.18;
const wrapped=(n:number)=>Math.atan2(Math.sin(n),Math.cos(n));
const limitPitch=(n:number)=>clamp(n,-1.52,1.52);
const smoothing=(a:number,b:number,k:number,dt:number)=>a+(b-a)*(1-Math.exp(-k*dt));
const axis=(n?:number)=>clamp(finite(n),-1,1);

function surface(zone:Zone|undefined,floor:string|undefined,weather:Weather,stairs:boolean){
  const id=zone?.id??'';
  if(stairs)return 'wood';
  if(weather==='rain'&&id.startsWith('EXT_')&&id!=='EXT_CARPORT')return 'wet';
  if(floor){
    const f=floor.toLowerCase();
    if(/wood|teak|parquet|kayu/.test(f))return 'wood';
    if(/grass|lawn|rumput|soil/.test(f))return 'grass';
    if(/tile|marble|keramik/.test(f))return 'tile';
    if(/stone|batu|asphalt|paving/.test(f))return 'stone';
  }
  if(id==='EXT_GARDEN')return 'grass';
  if(id.startsWith('EXT_'))return 'stone';
  return /MASTER|LOUNGE|OFFICE|CLOSET/.test(id)?'wood':'tile';
}

/** Upright kinematic player. All physics values are metres and seconds. */
export class Walker {
  player:Player; scene:SceneIndex; emit:EventSink; velocity:V3=[0,0,0]; eye:V3;
  seat:Entity|null=null; returnTo?:BodyPose; height=HEIGHT;
  private jumpHeld=false; private driven=0; private dive=0;
  private minX=-Infinity;private maxX=Infinity;private minZ=-Infinity;private maxZ=Infinity;
  constructor(scene:SceneIndex,emit:EventSink){
    this.scene=scene;this.emit=emit;
    const {spawn,spawnYaw,zones}=scene.world;
    this.player={position:[...spawn],yaw:spawnYaw,pitch:0,mode:'walk',grounded:true,underwater:false};
    this.eye=[spawn[0],spawn[1]+EYE,spawn[2]];
    const ext=zones.filter(z=>z.id.startsWith('EXT_'));
    if(ext.length){
      this.minX=Math.min(...ext.map(z=>z.min[0]))+RADIUS;this.maxX=Math.max(...ext.map(z=>z.max[0]))-RADIUS;
      this.minZ=Math.min(...ext.map(z=>z.min[2]))+RADIUS;this.maxZ=Math.max(...ext.map(z=>z.max[2]))-RADIUS;
    }
  }
  get direction():V3{return direction(this.player.yaw,this.player.pitch);}
  get pose():BodyPose{return {position:[...this.player.position],yaw:this.player.yaw,pitch:this.player.pitch};}
  look(x:number,y:number,s:Settings){
    const scale=.0021*clamp(finite(s.sensitivity,1),.05,5);
    this.player.yaw=wrapped(this.player.yaw-finite(x)*scale);
    this.player.pitch=limitPitch(this.player.pitch+finite(y)*scale*(s.invertY?1:-1));
  }
  stop(){
    this.velocity=[0,0,0];this.jumpHeld=false;this.driven=0;this.dive=0;
  }
  private within(x:number,z:number){
    return x>=this.minX&&x<=this.maxX&&z>=this.minZ&&z<=this.maxZ;
  }
  safe(pos:V3,nearby=0):V3|undefined{
    if(!Array.isArray(pos)||pos.length!==3||!pos.every(Number.isFinite))return;
    if(!this.within(pos[0],pos[2]))return;
    for(let ring=0;ring<=nearby+.0001;ring+=.16){
      const total=ring===0?1:Math.ceil(2*Math.PI*ring/.22);
      for(let i=0;i<total;i++){
        const a=2*Math.PI*i/total;
        const p:V3=[pos[0]+ring*Math.sin(a),pos[1],pos[2]+ring*Math.cos(a)];
        if(!this.within(p[0],p[2]))continue;
        const wet=this.scene.inPool(p[0],p[2]);
        const ground=this.scene.support(p,RADIUS,undefined,STEP,true);
        if(!wet&&Math.abs(ground.y-p[1])>1.1)continue;
        p[1]=wet?this.scene.waterFloor(p[0],p[2]):ground.y;
        if(!this.scene.blocked(p,wet?1.35:HEIGHT))return p;
      }
    }
  }
  warp(position:V3,yaw=this.player.yaw,pitch=0,radius=1.45):boolean{
    const foot=this.safe(position,radius); if(!foot)return false;
    const pool=this.scene.poolAt(foot[0],foot[2]),wet=pool!==undefined;
    this.stop();this.seat=null;this.returnTo=undefined;
    this.height=wet?1.35:HEIGHT;
    Object.assign(this.player,{position:foot,yaw:wrapped(finite(yaw)),pitch:limitPitch(finite(pitch)),mode:wet?'swim':'walk',underwater:false,grounded:!wet});
    this.eye=[foot[0],wet?Math.max(foot[1]+EYE,pool!.surface+.23):foot[1]+EYE,foot[2]];
    return true;
  }
  sit(e:Entity,lie=false){
    const pos=transformPoint(e.anchor??e.position,e,this.scene.states[e.id]);
    this.returnTo=this.pose; this.stop(); this.seat=e;
    const y=pos[1]+(lie?.36:.74);
    this.height=lie?.49:.86;
    Object.assign(this.player,{position:[...pos],yaw:(e.angle??this.player.yaw)+(this.scene.states[e.id].rotation?.[1]??0),pitch:lie?.14:0,mode:lie?'lying':'seated',grounded:true,underwater:false});
    this.eye=[pos[0],y,pos[2]];
  }
  stand():boolean{
    const base=this.returnTo,seat=this.seat;
    if(!seat||!base)return false;
    if(seat.exit){
      const exit=transformPoint(seat.exit,seat,this.scene.states[seat.id]);
      if(!this.scene.inPool(exit[0],exit[2])&&this.warp(exit,this.player.yaw,0,.16))return true;
    }
    if(this.warp(base.position,base.yaw,base.pitch))return true;
    const zone=this.scene.zoneAt(this.scene.point(seat));
    return !!(zone&&this.warp(zone.anchor))||this.warp(this.scene.world.spawn,this.scene.world.spawnYaw);
  }
  tick(input:InputFrame,dt:number,settings:Settings,weather:Weather){
    if(this.seat)return;
    const p=this.player,pos=p.position;
    const wasWet=p.mode==='swim',wasGrounded=p.grounded;
    const f=axis(input.forward),r=axis(input.right);
    const len=Math.max(1,Math.hypot(f,r));
    const crouch=!!input.crouch||(!wasWet&&this.height<HEIGHT&&!!this.scene.blocked(pos,HEIGHT));
    this.height=wasWet?1.35:crouch?CROUCH:HEIGHT;
    const speed=wasWet?(input.run?2.4:1.45):crouch?.92:input.run?3.95:1.78;
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    const vx=(r*c-f*s)*speed/len,vz=(-r*s-f*c)*speed/len;
    const ease=wasWet?10:wasGrounded?25:8;
    let dx=smoothing(this.velocity[0],vx,ease,dt);
    let dz=smoothing(this.velocity[2],vz,ease,dt);
    if(Math.abs(dx)<.004)dx=0;
    if(Math.abs(dz)<.004)dz=0;
    this.velocity[0]=dx;this.velocity[2]=dz;
    const oldX=pos[0],oldZ=pos[2],originalFoot=pos[1],startingPool=this.scene.poolAt(pos[0],pos[2]);
    const near=this.scene.around(oldX,oldZ,RADIUS+.16);
    if(!wasWet&&input.jump&&!this.jumpHeld&&p.grounded&&!crouch){
      this.velocity[1]=3.95;p.grounded=false;
    }
    this.jumpHeld=!!input.jump;
    for(const ax of [0,2] as const){
      const displacement=this.velocity[ax]*dt;
      if(!displacement)continue;
      const trial:V3=[...pos];trial[ax]+=displacement;
      if(!this.within(trial[0],trial[2]))continue;
      const pool=this.scene.poolAt(trial[0],trial[2]),wet=pool!==undefined;
      const previousPool=this.scene.poolAt(pos[0],pos[2]);
      const entered=pool!==undefined&&!wasWet&&pos[1]<pool.exit[1]+.1;
      const climb=!wet&&wasWet;
      const y=this.scene.support(trial,RADIUS,near,p.grounded?STEP:.004,true).y;
      if(wet&&(entered||wasWet))trial[1]=this.scene.waterFloor(trial[0],trial[2]);
      else if(climb)trial[1]=(previousPool??startingPool)?.exit[1]??0;
      else if(p.grounded&&Math.abs(y-pos[1])<=STEP+.005)trial[1]=y;
      const h=wet?1.35:climb?HEIGHT:this.height;
      if(this.scene.blocked(trial,h,RADIUS,near)){
        this.velocity[ax]=0;continue;
      }
      pos[ax]=trial[ax];pos[1]=trial[1];
    }
    const currentPool=this.scene.poolAt(pos[0],pos[2]);
    const wet=currentPool!==undefined&&(wasWet||pos[1]<currentPool.exit[1]+.09);
    // An uphill sprint can lift the floor ~43 mm per tick, faster than a
    // jumper near the apex. Include this horizontal sweep when reacquiring
    // support even while vertical velocity remains slightly positive.
    const ramp=this.scene.stairAt(pos[0],pos[2]);
    const contactRise=ramp!==undefined?.075:.003;
    const support=this.scene.support(pos,RADIUS,near,p.grounded?STEP:contactRise,true);
    const walked=Math.hypot(pos[0]-oldX,pos[2]-oldZ);
    let cameraY:number;
    if(wet){
      const pool=currentPool!;
      this.velocity[1]=0;this.height=1.35;
      pos[1]=this.scene.waterFloor(pos[0],pos[2]);p.mode='swim';p.grounded=false;
      this.dive=smoothing(this.dive,input.crouch?1:0,input.jump?10:5,dt);
      cameraY=Math.max(pos[1]+.28,Math.max(pos[1]+EYE,pool.surface+.23)-this.dive*.98);
    }else{
      this.dive=0;
      if(wasWet)this.height=crouch?CROUCH:HEIGHT;
      this.velocity[1]=Math.max(-13,this.velocity[1]-10.4*dt);
      const nextY=pos[1]+this.velocity[1]*dt;
      if(nextY<=support.y+.001&&(this.velocity[1]<=0||support.stair)){
        pos[1]=support.y;p.grounded=true;this.velocity[1]=0;
      }else if(this.velocity[1]>0&&this.scene.blocked([pos[0],nextY,pos[2]],this.height,RADIUS,near)){
        this.velocity[1]=0;
      }else{pos[1]=nextY;p.grounded=false;}
      p.mode=!p.grounded?(this.velocity[1]>0?'jump':'fall'):crouch?'crouch':input.run&&walked>.001?'sprint':'walk';
      cameraY=pos[1]+this.height-.12;
    }
    if(wet!==wasWet){
      this.emit({ok:true,verb:wet?'swim':'exit',message:wet?'Berenang · tahan C untuk menyelam':'Kembali ke tepi kolam',sound:'splash',position:[...pos]});
      this.driven=0;
    }
    this.eye[0]=pos[0];this.eye[2]=pos[2];
    const jump=!wet&&(!p.grounded||!wasGrounded)&&Math.abs(originalFoot-pos[1])<.38;
    this.eye[1]=settings.reducedMotion||jump?cameraY:smoothing(this.eye[1],cameraY,16,dt);
    this.eye[1]=Math.min(this.eye[1],pos[1]+this.height+.30);
    p.underwater=!!(wet&&this.eye[1]<currentPool!.surface-.015);
    if(wet||p.grounded){
      this.driven+=walked;
      const stride=wet?.94:crouch?.49:input.run?.96:.72;
      if(this.driven>=stride){
        this.driven%=stride;
        const zone=this.scene.zoneAt(pos);
        const sound=wet?'water':surface(zone,support.piece?.surface,weather,!!support.stair);
        this.emit({ok:true,verb:'step',message:'',sound:'step:'+sound,position:[...pos]});
      }
    }
    if(!pos.every(Number.isFinite)||pos[1]<-8||dist(pos,this.eye)>5)this.warp(this.scene.world.spawn,this.scene.world.spawnYaw);
  }
}
