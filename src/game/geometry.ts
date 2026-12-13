import type { V3, Piece, World, Entity, ObjectState } from '../contract.ts';

export const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(x,b));
export const finite=(x:unknown,fallback=0)=>typeof x==='number'&&Number.isFinite(x)?x:fallback;
export const dist=(a:V3,b:V3)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
export const sub=(a:V3,b:V3):V3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const sum=(a:V3,b:V3):V3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const along=(p:V3,d:V3,t:number):V3=>[p[0]+d[0]*t,p[1]+d[1]*t,p[2]+d[2]*t];
export const dot=(a:V3,b:V3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const direction=(yaw:number,pitch:number):V3=>[-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)];
export const zero:V3=[0,0,0];
export function pieceOwners(world:World):Map<string,Entity>{
  const map=new Map<string,Entity>(), groups=new Map<string,Entity>();
  for(const entity of world.entities) {
    groups.set(entity.id,entity);
    for(const id of entity.pieces??[])groups.set(id,entity);
  }
  for(const piece of world.pieces){
    const owner=groups.get(piece.id)??(piece.parent?groups.get(piece.parent):undefined);
    if(owner)map.set(piece.id,owner);
  }
  return map;
}
/** Only self-contained furniture assemblies. Integrated beds, plumbing,
 * vehicles, sofa segments and structural/safety fittings never enter the editor. */
const independent=new Set([
  'GF_FOYER.int.bench','GF_FOYER.int.leaves','GF_LIVING.int.side','GF_LIVING.int.foot',
  'GF_LIVING.int.palm','GF_DINING.int.heliconia','L2_MASTER.int.window.seat',
  'L2_MASTER.int.plant','L2_MASTER.int.bench','L2_CLOSET.int.bench','L2_BATH.int.palm',
  'L2_LOUNGE.int.pouf','L2_LOUNGE.int.reading','L2_LOUNGE.int.palm',
  'L2_OFFICE.int.guest.near','L2_OFFICE.int.guest.far','L2_OFFICE.int.foliage',
  'L2_HALL_BALCONY.int.balcony.1','L2_HALL_BALCONY.int.balcony.2',
  'L2_HALL_BALCONY.int.balcony.plant','garden.bench','garden.chair.barat','garden.chair.timur',
  'pool.chaise.pagi','pool.chaise.sore'
]);
export const editableFurniture=(e:Entity)=>e.kind==='seat'&&e.effect==='chair'||
  e.kind==='slider'&&e.effect==='table'||independent.has(e.id)&&(e.kind==='seat'||e.kind==='inspect');
export const motion=(e:Entity)=>e.kind==='hinge'||e.kind==='slider'||e.kind==='curtain'||e.kind==='carry'||!!e.travel||editableFurniture(e);
export const finishes=['Asli','Giok','Terakota','Nila'] as const;
const swatches=[undefined,'#477d70','#b86143','#435b87'] as const;
const fabric=new Set(['int.ivory','int.mushroom','int.leather','int.cord','garden.canvas','linen']);
/** Per-instance, not a palette mutation: the primary finish may change while
 * the wood frame, hardware, veins of the leaves and surrounding set stay put. */
export function furnitureTint(piece:Piece,e:Entity|undefined,state:ObjectState|undefined):string|undefined{
  const n=(state as {tint?:number}|undefined)?.tint;
  if(!n||!Number.isInteger(n)||!e||!editableFurniture(e))return;
  const mat=piece.material;
  if(e.kind==='inspect'?mat==='int.porcelain':e.effect==='table'?['int.marble','int.timber','teak'].includes(mat):
    e.id==='garden.bench'?mat==='walnut':fabric.has(mat))return swatches[n];
}
type Mat3=[V3,V3,V3];
/** Three.js default Euler order XYZ. Rows are world-space linear forms. */
function basis([rx,ry,rz]:V3):Mat3{
  const a=Math.cos(rx),b=Math.sin(rx),c=Math.cos(ry),d=Math.sin(ry),e=Math.cos(rz),f=Math.sin(rz);
  return [[c*e,-c*f,d],[b*d*e+a*f,-b*d*f+a*e,-b*c],[-a*d*e+b*f,a*d*f+b*e,a*c]];
}
function rotate(m:Mat3,v:V3):V3 {return [dot(m[0],v),dot(m[1],v),dot(m[2],v)];}
function inverse(m:Mat3,[x,y,z]:V3):V3 {
  return [x*m[0][0]+y*m[1][0]+z*m[2][0],x*m[0][1]+y*m[1][1]+z*m[2][1],x*m[0][2]+y*m[1][2]+z*m[2][2]];
}
function rotateEuler(a:V3,b:V3):V3{
  if(a[0]===0&&a[2]===0&&b[0]===0&&b[2]===0)return [0,a[1]+b[1],0];
  const ma=basis(a),mb=basis(b);
  const [x,y,z]=ma.map(r=>inverse(mb,r));
  const u=Math.asin(clamp(x[2],-1,1));
  if(Math.abs(x[2])>0.9999999)return [Math.atan2(z[1],y[1]),u,0];
  return [Math.atan2(-y[2],z[2]),u,Math.atan2(-x[1],x[0])];
}
function angleAt(e:Entity,s:ObjectState):V3 {
  if(e.kind==='carry'||s.rotation)return s.rotation??zero;
  if(e.kind!=='hinge')return zero;
  const r=(e.angle??Math.PI/2)*s.current;
  return e.axis==='x'?[r,0,0]:e.axis==='z'?[0,0,r]:[0,r,0];
}
function isZero(v:V3|undefined){
  return !v||v[0]===0&&v[1]===0&&v[2]===0;
}
/** Travel is in authored coordinates; it must turn with the edited assembly. */
export function slideVector(e:Entity,s:ObjectState):V3{
  const d=e.travel??zero;
  return isZero(s.rotation)?d:rotate(basis(s.rotation!),d);
}
export function transformPoint(point:V3,e:Entity,s:ObjectState):V3{
  if(!motion(e))return point;
  if(e.kind==='carry'||s.position||s.rotation){
    let anchor=s.position??e.position;
    if(e.travel&&s.current)anchor=along(anchor,slideVector(e,s),s.current);
    if(isZero(s.rotation)){
      const dx=anchor[0]-e.position[0],dy=anchor[1]-e.position[1],dz=anchor[2]-e.position[2];
      if(!dx&&!dy&&!dz)return point;
      return [point[0]+dx,point[1]+dy,point[2]+dz];
    }
    return sum(rotate(basis(s.rotation!),sub(point,e.position)),anchor);
  }
  if(s.current===0)return point;
  if(e.kind!=='hinge')return e.travel?along(point,e.travel,s.current):point;
  const pivot=e.pivot??e.position;
  const anchor=e.travel?along(pivot,e.travel,s.current):pivot;
  return sum(rotate(basis(angleAt(e,s)),sub(point,pivot)),anchor);
}
/** Shared by the software + GPU renderers, interaction rays and moving colliders. */
export function piecePose(piece:Piece,e?:Entity,s?:ObjectState):{position:V3;rotation:V3}{
  const rotation=piece.rotation??zero;
  if(!e||!s||!motion(e))return {position:piece.position,rotation};
  // Most of the authored 1,800+ movable pieces are resting. Preserve their
  // source transforms without constructing trigonometric matrices each frame.
  if(e.kind!=='carry'&&!s.position&&!s.rotation&&s.current===0)return {position:piece.position,rotation};
  const position=transformPoint(piece.position,e,s);
  const rotates=e.kind==='hinge'||!isZero(s.rotation);
  return {position,rotation:rotates?rotateEuler(angleAt(e,s),rotation):rotation};
}

/** Oriented box with a cached broad-phase bound and yaw-precise capsule contacts. */
export class Box {
  piece:Piece; entity?:Entity; center:V3; half:V3; angles:V3;
  min:V3=[0,0,0]; max:V3=[0,0,0];
  matrix:Mat3; upright:boolean; aligned:boolean;
  constructor(p:Piece,e?:Entity,state?:ObjectState){
    this.piece=p; this.entity=e;
    const {position,rotation}=piecePose(p,e,state);
    this.center=position; this.angles=rotation; this.matrix=basis(rotation);
    this.upright=Math.abs(rotation[0])+Math.abs(rotation[2])<1e-6;
    this.aligned=this.upright&&Math.abs(rotation[1])<1e-6;
    this.half=p.size.map(n=>Math.max(.002,Math.abs(n)*.5)) as V3;
    for(let i=0;i<3;i++){
      const r=this.matrix[i];
      const h=Math.abs(r[0])*this.half[0]+Math.abs(r[1])*this.half[1]+Math.abs(r[2])*this.half[2];
      this.min[i]=position[i]-h; this.max[i]=position[i]+h;
    }
  }
  /** Ray versus oriented box, normalized direction. Also works inside an object. */
  hit(origin:V3,dir:V3,reach:number,pad=0):number {
    let near=0,far=reach;
    const p=this.aligned?sub(origin,this.center):inverse(this.matrix,sub(origin,this.center));
    const d=this.aligned?dir:inverse(this.matrix,dir);
    for(let i=0;i<3;i++){
      const w=this.half[i]+pad;
      if(Math.abs(d[i])<1e-8){if(Math.abs(p[i])>w)return Infinity;continue;}
      const a=(-w-p[i])/d[i],b=(w-p[i])/d[i];
      near=Math.max(near,Math.min(a,b)); far=Math.min(far,Math.max(a,b));
      if(near>far)return Infinity;
    }
    return near;
  }
  /** Squared horizontal distance to the closest rectangle point. */
  distance2(x:number,z:number):number{
    let a=0,b=0;
    if(this.aligned||!this.upright){
      a=Math.max(this.min[0]-x,0,x-this.max[0]); b=Math.max(this.min[2]-z,0,z-this.max[2]);
    }else{
      const u=x-this.center[0],v=z-this.center[2],m=this.matrix;
      a=Math.max(0,Math.abs(u*m[0][0]+v*m[2][0])-this.half[0]);
      b=Math.max(0,Math.abs(u*m[0][2]+v*m[2][2])-this.half[2]);
    }
    return a*a+b*b;
  }
  intersects(pos:V3,height:number,radius:number):boolean{
    if(pos[1]+height<=this.min[1]+.001||pos[1]>=this.max[1]-.001)return false;
    return this.distance2(pos[0],pos[2])<radius*radius;
  }
  /** Separating-axis test for moving-panel/portable contacts. The cheap
   * broad-phase pass precedes 3 + 3 face normals and 9 edge cross products. */
  overlaps(other:Box,tol=.0002):boolean{
    for(let i=0;i<3;i++)if(this.max[i]<=other.min[i]+tol||other.max[i]<=this.min[i]+tol)return false;
    if(this.aligned&&other.aligned)return true;
    const columns=(m:Mat3):Mat3=>[[m[0][0],m[1][0],m[2][0]],[m[0][1],m[1][1],m[2][1]],[m[0][2],m[1][2],m[2][2]]];
    const axes=columns(this.matrix),others=columns(other.matrix),delta=sub(other.center,this.center);
    const separated=(axis:V3)=>{
      const norm=Math.hypot(...axis);
      if(norm<1e-7)return false;
      let reach=0;
      for(let k=0;k<3;k++)reach+=Math.abs(dot(axes[k],axis))*this.half[k]+Math.abs(dot(others[k],axis))*other.half[k];
      return Math.abs(dot(delta,axis))>=reach-tol*norm;
    };
    for(const a of axes)if(separated(a))return false;
    for(const b of others)if(separated(b))return false;
    for(const a of axes)for(const b of others)if(separated([a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]))return false;
    return true;
  }
  nearest(p:V3):V3 {
    const v=inverse(this.matrix,sub(p,this.center));
    for(let i=0;i<3;i++)v[i]=clamp(v[i],-this.half[i],this.half[i]);
    return sum(this.center,rotate(this.matrix,v));
  }
}
