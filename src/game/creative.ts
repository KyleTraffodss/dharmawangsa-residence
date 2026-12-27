import { poolsOf, type Entity, type V3 } from '../contract.ts';
import { Box, clamp, dist, editableFurniture, finishes, sub, transformPoint, zero } from './geometry.ts';
import { HEIGHT, RADIUS, SceneIndex } from './scene.ts';
import { initialState } from './household.ts';
import type { Residence } from './index.ts';
import type { ActionResult, InputFrame, LiveState, SaveData } from './types.ts';

type Placement={position:V3;angle:number;tint:number;slide:number};
type Edit={item:Entity;before:Placement;after:Placement};
type Bundle=Map<Entity,LiveState>;
type Check={player?:V3;eye?:V3;importing?:boolean};
const yaw=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
const step=Math.PI/12;
const rejected=(verb:string,message:string):ActionResult=>({ok:false,verb,message,sound:'blocked'});
const accepted=(verb:string,message='',id?:string):ActionResult=>({ok:true,verb,message,id,sound:verb==='place'?'drop':'ui'});
const same=(a:Placement,b:Placement)=>dist(a.position,b.position)<.0001&&Math.abs(yaw(a.angle-b.angle))<.0001&&a.slide===b.slide;
const original=(e:Entity):Placement=>({position:[...e.position],angle:0,tint:0,slide:0});
const placement=(e:Entity,s:LiveState):Placement=>({position:[...(s.position??e.position)],angle:s.rotation?.[1]??0,tint:s.tint??0,slide:s.current});
const floorOf=(scene:SceneIndex,e:Entity)=>scene.zoneAt(e.position)?.floor??0;
const zoneAt=(scene:SceneIndex,p:V3,h:number)=>scene.zoneAt([p[0],h,p[2]])?.id;

function asState(e:Entity,s:LiveState,p:Placement):LiveState{
  const next={...s,current:p.slide,value:p.slide};
  if(same(p,original(e))&&!p.tint){
    delete next.position;delete next.rotation;
  }else{
    next.position=[...p.position];next.rotation=[0,p.angle,0];
  }
  if(p.tint)next.tint=p.tint;else delete next.tint;
  return next;
}

/** A rigid transform about the furniture's *current* anchor. Child state
 * (read progress, water, food, etc.) is never rewound by history. */
function bundle(scene:SceneIndex,e:Entity,next:LiveState):Bundle{
  const work:Bundle=new Map([[e,next]]);
  const previous=scene.states[e.id], from=scene.point(e),to=transformPoint(e.position,e,next);
  const angle=(next.rotation?.[1]??0)-(previous.rotation?.[1]??0);
  const c=Math.cos(angle),s=Math.sin(angle);
  const support=scene.boxes.get(e.id)!;
  for(const item of scene.world.entities){
    if(item.kind!=='carry')continue;
    const src=scene.states[item.id],p=src.position;
    if(!p||src.velocity||src.attachedTo&&src.attachedTo!==e.id)continue;
    if(src.attachedTo!==e.id){
      if(dist(from,p)>2.25)continue;
      // Also move a rested towel or recently placed accessory. It need not
      // acquire a new persistent ownership link to follow this one edit.
      const bottom=Math.min(...scene.boxes.get(item.id)!.map(b=>b.min[1]));
      if(!support.some(b=>Math.abs(b.max[1]-bottom)<.021&&b.distance2(p[0],p[2])<.0001))continue;
    }
    const [x,y,z]=sub(p,from),r=src.rotation??zero;
    work.set(item,{...src,position:[to[0]+x*c+z*s,to[1]+y,to[2]+z*c-x*s],rotation:[r[0],yaw(r[1]+angle),r[2]]});
  }
  return work;
}

/** Build lazily, once per creative session. Reserve the entire travel of
 * doors, not just today's open/closed pose, to keep every room escapable. */
function doorSweeps(scene:SceneIndex){
  const out:Box[]=[];
  for(const e of scene.world.entities){
    if(e.kind!=='hinge'&&e.kind!=='slider'||editableFurniture(e))continue;
    for(const b of scene.boxes.get(e.id)!){
      if(!b.piece.collider||b.piece.size[1]<1.36)continue;
      for(let n=0;n<=12;n++)out.push(new Box(b.piece,e,{value:n/12,current:n/12}));
    }
  }
  return out;
}
function edgeClear(scene:SceneIndex,b:Box,floor:number,near:Set<Box>){
  const [x,,z]=b.center;
  for(const p of poolsOf(scene.world)){
    if(b.max[0]>p.min[0]&&b.min[0]<p.max[0]&&b.max[2]>p.min[2]&&b.min[2]<p.max[2])return false;
  }
  for(const a of scene.world.stairs){
    if(b.max[0]>a.min[0]-.08&&b.min[0]<a.max[0]+.08&&b.max[2]>a.min[2]-.08&&b.min[2]<a.max[2]+.08)return false;
  }
  for(const u of [-1,1])for(const v of [-1,1]){
    const px=x+u*b.half[0]*b.matrix[0][0]+v*b.half[2]*b.matrix[0][2];
    const pz=z+u*b.half[0]*b.matrix[2][0]+v*b.half[2]*b.matrix[2][2];
    if(!scene.portableSafe([px,floor,pz]))return false;
    // Ground is continuous except for the pool. Upstairs, require actual
    // slab under all four support corners (not just a nominal room volume).
    if(floor>.3&&![...near].some(o=>o.piece.collider&&!o.entity&&Math.abs(o.max[1]-floor)<.04&&o.distance2(px,pz)<.0001))return false;
  }
  return true;
}

/** Preview is an overlay consumed by the two renderers, never by collision,
 * targeting, physics or save. All operations are revalidated at commit time. */
export class CreativeEditor {
  private game:Residence;
  private doors:Box[];
  private draft?:Placement;
  private overlay:Record<string,LiveState>|null=null;
  private past:Edit[]=[];
  private future:Edit[]=[];
  readonly available:Entity[];
  selected:Entity|null=null;
  reason='';
  constructor(game:Residence){
    this.game=game;this.available=game.world.entities.filter(editableFurniture);
    this.doors=doorSweeps(game.scene);
  }
  get valid(){return !!this.selected&&!this.reason;}
  get preview():V3|null{return this.draft?[...this.draft.position]:null;}
  get angle(){return this.draft?.angle??0;}
  get tint(){return this.draft?.tint??0;}
  get finish(){return finishes[this.tint];}
  get canUndo(){return !!this.past.length&&!this.selected;}
  get canRedo(){return !!this.future.length&&!this.selected;}
  get renderObjects(){return this.overlay??this.game.objects;}
  get canBegin(){
    const g=this.game;
    return !this.selected&&!g.held&&!g.walker.seat&&g.player.grounded&&g.player.mode!=='swim'&&!!g.target&&editableFurniture(g.target);
  }
  private check(scene:SceneIndex,e:Entity,work:Bundle,options:Check):string{
    const item=work.get(e)!,target=transformPoint(e.position,e,item);
    const floor=floorOf(scene,e);
    if(!target.every(Number.isFinite)||!scene.portableSafe(target)||Math.abs(target[1]-e.position[1])>.0001||
      zoneAt(scene,target,floor)!==zoneAt(scene,e.position,floor))return 'Tetap di ruangan dan lantai asal.';
    const boxes:Box[]=[],ours=scene.nextBoxes(e,item);
    for(const [member,state] of work)boxes.push(...(member===e?ours:scene.nextBoxes(member,state)));
    if(options.eye){
      const eye=options.eye;
      if(Math.hypot(target[0]-eye[0],target[2]-eye[2])>3.35)return 'Terlalu jauh. Geser lebih dekat.';
      if(!ours.some(b=>scene.visible(eye,b.nearest(eye),e)))return 'Posisi tertutup dinding atau perabot.';
    }
    // The original pouf is tucked against the rounded sofa. Preserve only
    // that authored contact, never a newly overlapping moved assembly.
    const tucked=e.id==='L2_LOUNGE.int.pouf'&&same(placement(e,item),original(e));
    const near=scene.around(target[0],target[2],2.7);
    for(const b of boxes){
      if(options.player&&(!options.importing||b.piece.collider)&&b.intersects(options.player,HEIGHT,options.importing?RADIUS-.001:RADIUS+.008))return 'Kamu berdiri di sini.';
      if(b.entity===e&&b.piece.collider&&!edgeClear(scene,b,floor,near))return 'Jauhkan dari tepi, tangga, dan kolam.';
      if(this.doors.some(o=>o.overlaps(b,.008)))return 'Sisakan ruang untuk membuka pintu.';
      for(const o of near){
        if(o.entity&&work.has(o.entity)||o.max[1]<floor+.038)continue;
        if(!o.piece.collider&&!(o.entity&&editableFurniture(o.entity))&&(o.entity?.kind!=='carry'||options.importing))continue;
        if(tucked&&o.entity?.id==='L2_LOUNGE.int.sofa.seat1')continue;
        if(o.overlaps(b,.007))return 'Berimpit dengan '+(o.entity?.label.toLowerCase()??'bangunan')+'.';
      }
    }
    return '';
  }
  /** Validate all imported assemblies in a disposable index, before changing
   * the live scene. Legacy exploration records cannot enter this path. */
  accepts(data:SaveData){
    const changed=this.available.filter(e=>data.objects[e.id]?.position||data.objects[e.id]?.tint);
    if(!changed.length)return true;
    const objects:Record<string,LiveState>=Object.create(null);
    for(const e of this.game.world.entities)objects[e.id]=Object.assign(initialState(e),data.objects[e.id]);
    const scene=new SceneIndex(this.game.world,objects);
    for(const e of changed){
      const s=objects[e.id] as LiveState;
      if(!s.position||!s.rotation||s.rotation[0]||s.rotation[2]||!e.travel&&(s.current||s.value))return false;
      const player=data.resting===e.id?data.returnTo?.position:data.player.position;
      if(this.check(scene,e,new Map([[e,s]]),{player,importing:true}))return false;
    }
    return true;
  }
  private readyToEdit(){
    const g=this.game;
    return !g.held&&!g.walker.seat&&g.player.grounded&&g.player.mode!=='swim';
  }
  private propose(){
    const e=this.selected!,g=this.game,scene=g.scene;
    const work=bundle(scene,e,asState(e,g.objects[e.id],this.draft!));
    const objects=this.overlay??{...g.objects};
    for(const [item,s] of work)objects[item.id]=s;
    this.overlay=objects;
    this.reason=this.check(scene,e,work,{player:g.player.position,eye:g.eye});
  }
  private clear(){this.selected=null;this.draft=undefined;this.overlay=null;this.reason='';}
  resetHistory(){this.clear();this.past=[];this.future=[];}
  begin(){
    const g=this.game,t=g.refresh();
    if(!this.canBegin||!t)return rejected('edit','Arahkan ke kursi, bangku, meja kopi, atau pot.');
    const s=g.objects[t.id];
    if(s.current!==s.value||g.handling.drops.size)return rejected('edit','Tunggu sampai benda berhenti.');
    g.stop();this.selected=t;
    this.draft=placement(t,s);this.draft.position=[...g.scene.point(t)];this.draft.slide=0;
    this.propose();return accepted('edit','',t.id);
  }
  nudge(dx:number,dz:number){
    if(!this.draft||!Number.isFinite(dx)||!Number.isFinite(dz))return rejected('nudge','Pilih perabot dulu.');
    const p=this.draft.position;
    p[0]=clamp(p[0]+dx,-64,64);p[2]=clamp(p[2]+dz,-64,64);
    this.propose();return accepted('nudge');
  }
  step(dt:number,input:InputFrame){
    if(!this.draft)return;
    const f=clamp(input.forward||0,-1,1),r=clamp(input.right||0,-1,1);
    if(!(r||f))return;
    const angle=this.game.player.yaw;
    const c=Math.cos(angle),s=Math.sin(angle),d=dt*(input.run?1.65:.85)/Math.max(1,Math.hypot(f,r));
    const p=this.draft.position,[x,,z]=this.game.eye;
    const dx=(r*c-f*s)*d,dz=(-r*s-f*c)*d;
    // Keep the handle within reach; a long thumb press must not lose a
    // furnishing offscreen behind a wall or on the other side of the lot.
    if(Math.hypot(p[0]+dx-x,p[2]+dz-z)>3.45&&Math.hypot(p[0]+dx-x,p[2]+dz-z)>=Math.hypot(p[0]-x,p[2]-z))return;
    this.nudge(dx,dz);
  }
  rotate(radians=step){
    if(!this.draft||!Number.isFinite(radians))return rejected('rotate','Pilih perabot dulu.');
    this.draft.angle=yaw(this.draft.angle+radians);this.propose();return accepted('rotate');
  }
  recolor(index=(this.tint+1)%finishes.length){
    if(!this.draft||!Number.isInteger(index)||index<0||index>=finishes.length)return rejected('recolor','Warna tidak tersedia.');
    this.draft.tint=index;this.propose();return accepted('recolor');
  }
  cancel(){
    if(!this.selected)return rejected('cancel','Tidak ada perubahan.');
    this.clear();this.game.refresh();return accepted('cancel','Penataan dibatalkan.');
  }
  private apply(e:Entity,after:Placement,operation:string){
    const g=this.game,scene=g.scene,s=g.objects[e.id],before=placement(e,s);
    if(!this.readyToEdit()||s.current!==s.value||g.handling.drops.size)return rejected(operation,'Berhenti dan kosongkan tangan dulu.');
    const work=bundle(scene,e,asState(e,s,after));
    const reason=this.check(scene,e,work,{player:g.player.position,eye:operation==='place'?g.eye:undefined});
    if(reason){if(this.selected&&operation==='place')this.reason=reason;return rejected(operation,reason);}
    this.clear();
    if(same(before,after)&&before.tint===after.tint)return accepted(operation,'Tidak ada perubahan.',e.id);
    for(const [member,state] of work){
      g.objects[member.id]=state;scene.update(member);g.handling.changed(member,0);
    }
    if(operation==='place'||operation==='reset-placement'){
      this.past.push({item:e,before,after});if(this.past.length>40)this.past.shift();
      this.future=[];
    }
    g.refresh();
    return accepted(operation,operation==='reset-placement'?'Perabot kembali seperti semula.':operation==='undo'?'Perubahan diurungkan.':operation==='redo'?'Perubahan diulangi.':e.label+' ditata.',e.id);
  }
  place(){
    if(!this.selected||!this.draft)return rejected('place','Pilih perabot dulu.');
    return this.apply(this.selected,this.draft,'place');
  }
  resetItem(){
    const e=this.selected;
    if(!e)return rejected('reset-placement','Pilih perabot dulu.');
    return this.apply(e,original(e),'reset-placement');
  }
  private history(back:boolean){
    const source=back?this.past:this.future,destination=back?this.future:this.past;
    const command=source.at(-1),op=back?'undo':'redo';
    if(!command||this.selected)return rejected(op,this.selected?'Taruh atau batalkan dulu.':'Belum ada perubahan.');
    const result=this.apply(command.item,back?command.before:command.after,op);
    if(result.ok){source.pop();destination.push(command);}
    return result;
  }
  undo(){return this.history(true);}
  redo(){return this.history(false);}
  /** The original push/pull action remains usable relative to the new yaw. */
  travelReason(e:Entity){
    if(!editableFurniture(e)||!e.travel)return '';
    const g=this.game,s=g.objects[e.id],to=s.value?0:1;
    for(let i=1;i<=4;i++){
      const next={...s,current:s.current+(to-s.current)*i/4};
      const reason=this.check(g.scene,e,bundle(g.scene,e,next),{player:g.player.position});
      if(reason)return reason;
    }
    return '';
  }
}
