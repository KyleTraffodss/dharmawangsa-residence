import type * as Rapier from '@dimforge/rapier3d-compat';
import { poolsOf, type Entity, type V3 } from '../contract.ts';
import type { ActionResult, EventSink } from './types.ts';
import { Box, along, clamp, dist, slideVector, sub, zero } from './geometry.ts';
import type { SceneIndex } from './scene.ts';
import type { Walker } from './player.ts';

type Drop={e:Entity; body?:Rapier.RigidBody; speed:V3; size:V3; time:number; impacted:boolean};
let bootstrap:Promise<typeof Rapier|null>|undefined;
function rapier(){
  if(!bootstrap)bootstrap=import('@dimforge/rapier3d-compat')
    .then(async module=>{await module.init();return module;})
    .catch(()=>null);
  return bootstrap;
}
function quaternion([x,y,z]:V3){
  const a=Math.sin(x*.5),b=Math.sin(y*.5),c=Math.sin(z*.5);
  const d=Math.cos(x*.5),e=Math.cos(y*.5),f=Math.cos(z*.5);
  return {x:a*e*f+d*b*c,y:d*b*f-a*e*c,z:d*e*c+a*b*f,w:d*e*f-a*b*c};
}
function extent(boxes:Box[],pos:V3){
  const size:V3=[.022,.012,.022];
  for(const b of boxes)for(let i=0;i<3;i++){
    size[i]=Math.min(.69,Math.max(size[i],pos[i]-b.min[i],b.max[i]-pos[i]));
  }
  return size;
}

/** Only free portable bodies wake the WASM world. Character and authored
 * hinges are deterministic; Rapier handles gravity, CCD, contact and sleep. */
export class Handling {
  scene:SceneIndex; walker:Walker; emit:EventSink;
  ready:Promise<void>; held:Entity|null=null; distance=.85;
  private api?:typeof Rapier; private simulation?:Rapier.World;
  private colliders=new Map<string,Rapier.Collider>();
  drops=new Map<string,Drop>();
  private disposed=false;
  private naturalSupports=new Map<string,string>();
  constructor(scene:SceneIndex,walker:Walker,emit:EventSink){
    this.scene=scene;this.walker=walker;this.emit=emit;
    this.ready=rapier().then(api=>{if(api&&!this.disposed)this.api=api;});
    for(const e of scene.world.entities){
      if(e.effect!=='table'||!e.travel)continue;
      const shelves=scene.boxes.get(e.id)!.filter(b=>b.piece.collider&&b.upright&&b.half[1]<.12);
      for(const item of scene.world.entities){
        if(item.kind!=='carry'||dist(item.position,e.position)>2.6)continue;
        const y=Math.min(...scene.boxes.get(item.id)!.map(b=>b.min[1]));
        const top=shelves.some(b=>Math.abs(y-b.max[1])<.05&&b.distance2(item.position[0],item.position[2])<.001);
        if(top)this.naturalSupports.set(item.id,e.id);
      }
    }
    this.resetSupports();
  }
  resetSupports(){
    for(const [item,parent] of this.naturalSupports)this.scene.states[item].attachedTo=parent;
  }
  /** Ignore initial contact while a shelf is moving away. A panel cannot
   * newly overlap a carried, settled or still-falling object. */
  obstructed(e:Entity,next:Box[]):boolean{
    const previous=this.scene.boxes.get(e.id)!;
    for(let i=0;i<next.length;i++){
      const panel=next[i];if(!panel.piece.collider)continue;
      const [x,,z]=panel.center;
      const range=Math.max(panel.max[0]-x,panel.max[2]-z)+.08;
      for(const b of this.scene.around(x,z,range)){
        if(b.entity?.kind!=='carry'||this.scene.states[b.entity.id].attachedTo===e.id)continue;
        if(panel.overlaps(b)&&!previous[i].overlaps(b))return true;
      }
    }
    return false;
  }
  get engine(){return this.api?'rapier':'kinematic';}
  private syncBox(b:Box){
    if(!this.simulation||!this.api||!b.piece.collider||b.entity?.kind==='carry')return;
    let collider=this.colliders.get(b.piece.id);
    if(!collider){
      collider=this.simulation.createCollider(this.api.ColliderDesc.cuboid(...b.half).setFriction(.75));
      this.colliders.set(b.piece.id,collider);
    }
    collider.setTranslation({x:b.center[0],y:b.center[1],z:b.center[2]});
    collider.setRotation(quaternion(b.angles));
  }
  private ensure(){
    if(!this.api||this.simulation)return;
    this.simulation=new this.api.World({x:0,y:-9.81,z:0});
    this.simulation.timestep=1/60;
    this.simulation.integrationParameters.maxCcdSubsteps=3;
    const pools=poolsOf(this.scene.world);
    const exterior=this.scene.world.zones.filter(z=>z.id.startsWith('EXT_'));
    const x0=Math.min(-80,...exterior.map(z=>z.min[0])),x1=Math.max(80,...exterior.map(z=>z.max[0]));
    const z0=Math.min(-80,...exterior.map(z=>z.min[2])),z1=Math.max(80,...exterior.map(z=>z.max[2]));
    const floor=(x0:number,x1:number,z0:number,z1:number,y=0)=>{
      this.simulation!.createCollider(this.api!.ColliderDesc.cuboid((x1-x0)/2,.05,(z1-z0)/2)
        .setTranslation((x0+x1)/2,y-.05,(z0+z1)/2));
    };
    // Partition the ground at every basin edge; each cell has exactly one support height.
    const xs=[...new Set([x0,x1,...pools.flatMap(p=>[p.min[0],p.max[0]])])].sort((a,b)=>a-b);
    const zs=[...new Set([z0,z1,...pools.flatMap(p=>[p.min[2],p.max[2]])])].sort((a,b)=>a-b);
    for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
      const pool=this.scene.poolAt((xs[i-1]+xs[i])/2,(zs[j-1]+zs[j])/2);
      if(xs[i]>xs[i-1]&&zs[j]>zs[j-1])floor(xs[i-1],xs[i],zs[j-1],zs[j],pool?.min[1]??0);
    }
    for(const b of this.scene.around((x0+x1)/2,(z0+z1)/2,Math.max(x1-x0,z1-z0)/2))this.syncBox(b);
  }
  changed(e:Entity,delta:number){
    if(this.simulation)for(const b of this.scene.boxes.get(e.id)!)this.syncBox(b);
    if(e.travel&&delta){
      for(const [id,s] of Object.entries(this.scene.states)){
        if(s.attachedTo!==e.id||!s.position)continue;
        s.position=along(s.position,slideVector(e,this.scene.states[e.id]),delta);
        this.scene.update(this.scene.byId.get(id)!);
      }
    }
  }
  private remove(id:string){
    const d=this.drops.get(id);
    if(d?.body)this.simulation?.removeRigidBody(d.body);
    this.drops.delete(id);
  }
  private size(e:Entity){
    const s=this.scene.states[e.id];
    return extent(this.scene.boxes.get(e.id)!,s.position??e.position);
  }
  grab(e:Entity):ActionResult{
    if(this.held||e.kind!=='carry'||(e.volume??0)>25)return {verb:'grab',ok:false,message:'Tidak bisa diangkat.',sound:'blocked'};
    this.remove(e.id);
    const s=this.scene.states[e.id];
    s.position??=[...e.position];s.rotation??=[0,0,0];delete s.attachedTo;
    this.held=e;this.distance=clamp(.74+Math.max(...this.size(e)),.8,1.32);
    this.hold(1);
    return {id:e.id,verb:'grab',ok:true,message:e.label+' di tangan.',sound:'carry',position:[...s.position]};
  }
  rotate():ActionResult{
    if(!this.held)return {ok:false,message:'',verb:'rotate'};
    const e=this.held,s=this.scene.states[e.id],r=s.rotation??zero;
    s.rotation=[r[0],(r[1]+Math.PI/4)%(2*Math.PI),r[2]];
    this.scene.update(e);
    return {ok:true,id:e.id,message:'Diputar 45°',verb:'rotate',sound:'carry'};
  }
  private hold(dt:number){
    const e=this.held;if(!e)return;
    const s=this.scene.states[e.id],eye=this.walker.eye,dir=this.walker.direction;
    const aim=along(eye,dir,this.distance);
    aim[1]-=.20; // carried just below centre, preserving the line of sight
    const len=dist(eye,aim),v=sub(aim,eye).map(x=>x/Math.max(.001,len)) as V3;
    const half=this.size(e),pad=clamp(Math.max(...half),.032,.46);
    const reach=Math.max(.12,Math.min(len,this.scene.barrier(eye,v,len,pad,e)-.025));
    const goal=along(eye,v,reach);
    const start=s.position??e.position;
    let next=along(start,sub(goal,start),1-Math.exp(-24*dt));
    // During fast turns a chord between two legal positions can cut a wall.
    const step=dist(eye,next),ray=sub(next,eye).map(x=>x/Math.max(.001,step)) as V3;
    if(this.scene.barrier(eye,ray,step,pad,e)<step-.01)next=goal;
    s.position=this.scene.keepInside(next);this.scene.update(e);
  }
  release(verb:'drop'|'throw'|'place',target?:Entity|null,requireSurface=false):ActionResult{
    const e=this.held;
    if(!e)return {ok:false,message:'',verb};
    const s=this.scene.states[e.id],pos=s.position??[...e.position],half=this.size(e);
    const result:ActionResult={ok:true,id:e.id,verb,message:e.label+(verb==='throw'?' dilempar perlahan.':' diletakkan.'),position:[...pos],sound:'drop'};
    if(verb==='place'&&target&&target!==e){
      const boxes=this.scene.boxes.get(target.id)!,eye=this.walker.eye;
      const drawer=target.effect==='drawer'&&target.travel;
      const refusal=(message:string):ActionResult=>({id:e.id,verb,ok:false,message,sound:'blocked'});
      if(drawer&&this.scene.states[target.id].current<.6)return refusal('Buka lacinya dulu.');
      const horizontal=boxes.filter(b=>b.upright&&b.max[0]-b.min[0]>=2*half[0]&&b.max[2]-b.min[2]>=2*half[2]&&b.max[1]<eye[1]+.2);
      const top=drawer?horizontal.filter(b=>b.piece.collider).sort((a,b)=>a.center[1]-b.center[1])[0]
        :horizontal.sort((a,b)=>b.max[1]-a.max[1])[0];
      if(drawer&&!top)return refusal('Benda ini tidak muat di laci.');
      if(top){
        const source=this.scene.boxes.get(e.id)!;
        const foot=pos[1]-Math.min(...source.map(b=>b.min[1]));
        const head=Math.max(...source.map(b=>b.max[1]))-pos[1];
        if(drawer&&top.max[1]+foot+head>Math.max(...boxes.map(b=>b.max[1]))-.012)return refusal('Benda ini terlalu tinggi untuk laci.');
        const pad=drawer?.03:.003;
        const lowX=top.min[0]+half[0]+pad,highX=top.max[0]-half[0]-pad;
        const lowZ=top.min[2]+half[2]+pad,highZ=top.max[2]-half[2]-pad;
        const spots:V3[]=[];
        const y=top.max[1]+foot+.002;
        for(let i=0;i<7;i++)for(let j=0;j<7;j++)spots.push([lowX+(highX-lowX)*i/6,y,lowZ+(highZ-lowZ)*j/6]);
        spots.sort((a,b)=>dist(a,pos)-dist(b,pos));
        for(const spot of spots){
          if(dist(eye,spot)>2.85||!this.scene.visible(eye,spot,target))continue;
          const next=this.scene.nextBoxes(e,{...s,position:spot});
          let clear=true;
          for(const b of this.scene.around(spot[0],spot[2],Math.max(...half)+.05)){
            if(b.entity===e||b===top||(!b.piece.collider&&b.entity?.kind!=='carry'&&!(drawer&&b.entity===target)))continue;
            if(next.some(part=>part.overlaps(b))){clear=false;break;}
          }
          if(!clear)continue;
          s.position=spot;
          if(drawer||target.effect==='table')s.attachedTo=target.id;
          this.held=null;this.scene.update(e,next);result.position=spot;return result;
        }
        if(drawer||target.effect==='table'||requireSurface)return refusal('Belum ada ruang kosong yang terjangkau.');
      }
      if(requireSurface)return refusal('Permukaan tidak cukup luas atau aman.');
    }
    this.held=null;
    const v:V3=verb==='throw'?this.walker.direction.map(n=>n*3.35) as V3:[0,0,0];
    if(verb==='throw')v[1]+=.88;
    this.resume(e,v);
    return result;
  }
  resume(e:Entity,v:V3){
    const pos=this.scene.states[e.id].position??e.position,half=this.size(e);
    const drop:Drop={e,impacted:false,speed:[...v],size:half,time:0};
    this.ensure();
    if(this.api&&this.simulation){
      const d=this.api.RigidBodyDesc.dynamic().setTranslation(...pos).setLinvel(...v).setCcdEnabled(true)
        .setLinearDamping(.12).setAngularDamping(.8).lockRotations();
      const body=this.simulation.createRigidBody(d);
      this.simulation.createCollider(this.api.ColliderDesc.cuboid(...half).setMass(clamp(e.volume??.34,.04,12))
        .setFriction(.68).setRestitution(.12),body);
      drop.body=body;
    }
    this.drops.set(e.id,drop);
  }
  tick(dt:number){
    if(this.held)this.hold(dt);
    if(!this.drops.size)return;
    this.simulation?.step();
    for(const [id,d] of this.drops){
      const s=this.scene.states[id],from=s.position??d.e.position,vy=d.speed[1];
      let next:V3,settled=false;
      d.time+=dt;
      if(d.body){
        const p=d.body.translation(),v=d.body.linvel();
        d.speed=[v.x,v.y,v.z];next=[p.x,p.y,p.z];
        settled=d.body.isSleeping()||d.time>5;
      }else{
        d.speed[1]-=dt*9.81;const length=Math.hypot(...d.speed);
        const dir=d.speed.map(n=>n/Math.max(length,.001)) as V3;
        const floor=this.scene.support(from,.04).y+d.size[1];
        const hit=this.scene.barrier(from,dir,length*dt,Math.min(...d.size),d.e);
        next=along(from,dir,Math.max(0,Math.min(length*dt,hit-.001)));
        if(next[1]<=floor||Number.isFinite(hit)){
          next[1]=Math.max(next[1],floor);d.speed=[0,0,0];settled=true;
        }
      }
      const pool=this.scene.poolAt(next[0],next[2]);
      if(pool&&next[1]<(pool.surface+d.size[1]*.32)){
        next[1]=pool.surface+d.size[1]*.32;settled=true;
        this.emit({verb:'splash',id,ok:true,sound:'splash',message:'',position:next});
      }
      if(!next.every(Number.isFinite)||!this.scene.portableSafe(next)){
        next=[...d.e.position];settled=true;
      }
      if(!d.impacted&&vy<-.68&&d.speed[1]>-.25){
        d.impacted=true;
        this.emit({verb:'impact',id,ok:true,sound:d.e.effect==='drink'?'glass':'drop',message:'',position:next});
      }
      s.position=next;this.scene.update(d.e);if(settled)this.remove(id);
    }
  }
  reset(){
    this.held=null;this.drops.clear();this.colliders.clear();
    this.simulation?.free();this.simulation=undefined;this.distance=.85;
  }
  dispose(){this.reset();this.disposed=true;}
}
