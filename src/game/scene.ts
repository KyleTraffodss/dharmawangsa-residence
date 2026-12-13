import type { Entity, V3, World, Zone, Piece } from '../contract.ts';
import type { LiveState } from './types.ts';
import { Box, along, dist, dot, pieceOwners, sub, transformPoint, clamp } from './geometry.ts';

const GRID=2.5;
const coordinate=(v:number)=>Math.floor(v/GRID);
const key=(ix:number,iz:number)=>ix*65536+iz+32768;
const byArea=(a:Zone,b:Zone)=>(a.max[0]-a.min[0])*(a.max[2]-a.min[2])-(b.max[0]-b.min[0])*(b.max[2]-b.min[2]);
const occupies=(x:number,z:number,s:{min:V3;max:V3},margin=0)=>x>=s.min[0]+margin&&z>=s.min[2]+margin&&x<=s.max[0]-margin&&z<=s.max[2]-margin;
export type Support={ y:number; piece?:Piece; stair?:boolean; pool?:boolean };
export const REACH=2.75;
export const STEP=.24;
export const RADIUS=.285;
export const HEIGHT=1.77;
const validReach=(entity:Entity)=>clamp(entity.range??REACH,.3,5);

function visit(box:Box,handler:(k:number)=>void){
  const x1=coordinate(box.min[0]),z1=coordinate(box.min[2]),x2=coordinate(box.max[0]),z2=coordinate(box.max[2]);
  for(let i=x1;i<=x2;i++)for(let j=z1;j<=z2;j++)handler(key(i,j));
}

export class SceneIndex {
  world:World; states:Record<string,LiveState>; zones:Zone[];
  owners:Map<string,Entity>; byId=new Map<string,Entity>();
  boxes=new Map<string,Box[]>();
  private cells=new Map<number,Set<Box>>();
  revision=0;
  private reach=REACH;
  private siteMin:V3=[-64,-2,-64];private siteMax:V3=[64,8,64];
  private poolSteps:Box[]=[];
  private stairSkins:Box[]=[];
  private seatAccess=new Map<string,string>();
  constructor(world:World,states:Record<string,LiveState>){
    this.world=world;this.states=states;
    this.zones=world.zones.slice().sort(byArea);
    this.owners=pieceOwners(world);
    this.stairSkins=world.stairs.map((stair,i)=>new Box({
      id:'stair-surface.'+i,zone:'GF_FOYER',size:sub(stair.max,stair.min),
      position:along(stair.min,sub(stair.max,stair.min),.5),material:'oak',surface:'wood',collider:true
    }));
    const exterior=world.zones.filter(z=>z.id.startsWith('EXT_'));
    if(exterior.length){
      this.siteMin=[Math.min(...exterior.map(z=>z.min[0])),world.pool?.min[1]??-.1,Math.min(...exterior.map(z=>z.min[2]))];
      this.siteMax=[Math.max(...exterior.map(z=>z.max[0])),Math.max(...this.zones.map(z=>z.floor))+4.1,Math.max(...exterior.map(z=>z.max[2]))];
    }
    for(const e of world.entities){
      if(this.byId.has(e.id)) throw new Error('Duplicate entity: '+e.id);
      this.byId.set(e.id,e); this.boxes.set(e.id,[]);
      this.reach=Math.max(this.reach,validReach(e));
    }
    for(const seat of world.entities){
      if(seat.effect!=='car'||seat.kind!=='seat')continue;
      const door=world.entities.filter(e=>e.effect==='car-door'&&e.zone===seat.zone)
        .sort((a,b)=>dist(seat.position,a.position)-dist(seat.position,b.position))[0];
      if(door)this.seatAccess.set(seat.id,door.id);
    }
    for(const p of world.pieces){
      if(p.id.includes('submerged-step'))this.poolSteps.push(new Box(p));
      const e=this.owners.get(p.id);
      if(!e&&!p.collider)continue;
      const b=new Box(p,e,e?states[e.id]:undefined);
      this.add(b);if(e)this.boxes.get(e.id)!.push(b);
    }
    for(const e of world.entities){
      if(this.boxes.get(e.id)!.length)continue;
      const p:Piece={id:e.id,zone:e.zone,position:e.position,size:[.2,.2,.2],material:'',collider:false};
      const b=new Box(p,e,states[e.id]);this.add(b);this.boxes.get(e.id)!.push(b);
    }
  }
  private add(b:Box){
    visit(b,k=>{let bin=this.cells.get(k);if(!bin){bin=new Set();this.cells.set(k,bin);}bin.add(b);});
  }
  nextBoxes(e:Entity,s:LiveState):Box[]{
    return this.boxes.get(e.id)!.map(b=>new Box(b.piece,e,s));
  }
  update(e:Entity,next?:Box[]){
    const boxes=next??this.nextBoxes(e,this.states[e.id]);
    this.revision++;
    for(const b of this.boxes.get(e.id)!)visit(b,k=>this.cells.get(k)?.delete(b));
    for(const b of boxes)this.add(b);this.boxes.set(e.id,boxes);
  }
  around(x:number,z:number,r:number):Set<Box>{
    return this.collect(x-r,z-r,x+r,z+r);
  }
  private collect(minX:number,minZ:number,maxX:number,maxZ:number):Set<Box>{
    const result=new Set<Box>();
    const x1=coordinate(minX),x2=coordinate(maxX),z1=coordinate(minZ),z2=coordinate(maxZ);
    for(let ix=x1;ix<=x2;ix++)for(let iz=z1;iz<=z2;iz++){
      const bin=this.cells.get(key(ix,iz)); if(bin)for(const b of bin)result.add(b);
    }
    return result;
  }
  zoneAt([x,y,z]:V3):Zone|undefined{
    // Nested zones win over enclosing site bounds, independent of authoring order.
    let nearest:Zone|undefined;
    for(const a of this.zones){
      if(!occupies(x,z,a)||y<a.min[1]-.15||y>a.max[1]+.12)continue;
      if(!nearest||a.floor>nearest.floor)nearest=a;
    }
    return nearest;
  }
  portableSafe([x,y,z]:V3):boolean{
    const floor=this.inPool(x,z)?this.siteMin[1]:-.12;
    return x>=this.siteMin[0]&&x<=this.siteMax[0]&&z>=this.siteMin[2]&&z<=this.siteMax[2]&&y>=floor&&y<=this.siteMax[1];
  }
  keepInside(pos:V3):V3{
    return pos.map((n,i)=>clamp(n,this.siteMin[i]+.02,this.siteMax[i]-.02)) as V3;
  }
  waterFloor(x:number,z:number){
    let y=this.world.pool?.min[1]??0;
    for(const b of this.poolSteps)if(b.distance2(x,z)<.024)y=Math.max(y,b.max[1]);
    return y;
  }
  inPool(x:number,z:number,margin=0){
    return this.world.pool!=null&&occupies(x,z,this.world.pool,margin);
  }
  stairAt(x:number,z:number):number|undefined{
    for(const s of this.world.stairs){
      if(!occupies(x,z,s))continue;
      const i=s.direction[0]==='x'?0:2,u=i===0?x:z;
      const t=(u-s.min[i])/Math.max(.001,s.max[i]-s.min[i]);
      return s.from+(s.to-s.from)*(s.direction[1]==='+'?t:1-t);
    }
    return undefined;
  }
  /** Highest legal support no more than a single step above the feet. */
  support([x,y,z]:V3,r=RADIUS,near=this.around(x,z,r+.05),maxStep=STEP):Support{
    const water=this.inPool(x,z);
    const stair=this.stairAt(x,z);
    let support:Support={y:water?this.world.pool!.min[1]:0,pool:water};
    if(stair!=null&&stair<=y+maxStep+.002)support={y:stair,stair:true};
    for(const box of near){
      if(!box.piece.collider||box.entity?.kind==='carry')continue;
      const h=box.max[1];
      if(h<support.y-.001||h>y+maxStep+.002)continue;
      if(box.distance2(x,z)>(r-.004)**2)continue;
      // A stair surface and the last 20cm of the upper slab can overlap the
      // foot radius. Keep the continuous slope until the player is off it.
      if(support.stair&&h<=support.y+STEP)continue;
      if(water&&h>=this.world.pool!.surface-.04)continue;
      support={y:h,piece:box.piece,pool:water};
    }
    return support;
  }
  blocked(pos:V3,height=HEIGHT,r=RADIUS,near=this.around(pos[0],pos[2],r+.02),ignore?:string):Box|undefined{
    const [x,y,z]=pos,stair=this.stairAt(x,z),wet=this.inPool(x,z);
    // A ramp presents an underside to the ground floor too. A side approach
    // cannot enter the enclosed part of a higher step and walk through it.
    if(stair!=null&&stair>y+STEP+.005&&stair-.20<y+height){
      return this.stairSkins[this.world.stairs.findIndex(s=>occupies(x,z,s))];
    }
    for(const b of near){
      if(!b.piece.collider||b.entity?.kind==='carry'||(ignore&&b.entity?.id===ignore))continue;
      if(stair!=null&&Math.abs(y-stair)<STEP+.001&&b.max[1]<=stair+STEP+.005)continue;
      if(wet&&b.max[1]<=.055&&b.min[1]<-.04)continue;
      if(b.intersects(pos,height,r))return b;
    }
  }
  /** Shortest solid barrier or Infinity, for carried objects and aim assist. */
  barrier(origin:V3,dir:V3,range:number,pad=0,ignore?:Entity,near=this.around(origin[0],origin[2],range+pad)):number{
    let t=Infinity;
    for(const b of near){
      if(!b.piece.collider||b.entity?.kind==='carry'||(ignore&&b.entity===ignore))continue;
      if(b.max[1]<Math.min(origin[1],origin[1]+dir[1]*range)-pad||
         b.min[1]>Math.max(origin[1],origin[1]+dir[1]*range)+pad)continue;
      t=Math.min(t,b.hit(origin,dir,range,pad));
    }
    return t;
  }
  visible(origin:V3,point:V3,e:Entity,near?:Set<Box>){
    const d=sub(point,origin),len=dist(point,origin);
    if(len<.001)return true;
    const dir=d.map(n=>n/len) as V3;
    return this.barrier(origin,dir,len,0,e,near)>=len-.024;
  }
  point(e:Entity):V3{return transformPoint(e.position,e,this.states[e.id]);}
  /** Exact ray first. A small ergonomic halo can catch tiny handles, but the
   * final line always goes to an actual, unobscured surface of that object. */
  target(origin:V3,dir:V3,ignore?:Entity|null):Entity|null{
    // The 19 cm assist halo bounds all secondary LOS rays. Visit its swept
    // rectangle, not an entire diameter of scenery behind the player's back.
    const end=along(origin,dir,this.reach);
    const nearby=this.collect(Math.min(origin[0],end[0])-.20,Math.min(origin[2],end[2])-.20,
      Math.max(origin[0],end[0])+.20,Math.max(origin[2],end[2])+.20);
    const wall=this.barrier(origin,dir,this.reach,0,undefined,nearby);
    let best=Infinity,selected:Entity|null=null;
    for(const b of nearby){
      const e=b.entity;
      if(!e||e===ignore)continue;
      const door=this.seatAccess.get(e.id);
      if(door&&this.states[door].current<.65)continue;
      const contained=this.states[e.id].attachedTo;
      if(contained&&this.byId.get(contained)?.effect!=='table'&&this.states[contained]?.current<.45)continue;
      const reach=validReach(e);
      if(b.distance2(origin[0],origin[2])>reach*reach)continue;
      if(origin[1]>b.max[1]+reach||origin[1]<b.min[1]-reach)continue;
      const t=b.hit(origin,dir,reach);
      const penalty=e.kind==='inspect'?.085:e.kind==='pool'?.25:0;
      if(Number.isFinite(t)&&t<=wall+.025&&t+penalty<best){
        selected=e;best=t+penalty;continue;
      }
      if(best<.3||e.kind==='pool')continue;
      const projection=clamp(dot(sub(b.center,origin),dir),.05,reach);
      const aim=along(origin,dir,projection);
      const point=b.nearest(aim);
      const r=dist(point,origin),gap=dist(point,aim);
      const tolerance=Math.min(.19,.055+r*.055);
      if(r>reach||gap>tolerance||dot(sub(point,origin),dir)<.06)continue;
      const score=r+gap/tolerance*.5+.11+penalty;
      if(score>=best||!this.visible(origin,point,e,nearby))continue;
      best=score;selected=e;
    }
    return selected;
  }
}
