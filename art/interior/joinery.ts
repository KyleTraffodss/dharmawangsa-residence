/**
 * Original joinery kit. Furniture's local +Z faces the person using it.
 * Entity positions, seat/exit points and joints are transformed here once,
 * using the same basis as the visual meshes and solid contact surfaces.
 */
import data from './kit.json' with {type:'json'};
import type { Entity, Kind, MaterialSpec, Piece, V3, World } from '../../src/contract.ts';

export const pi=Math.PI, half=pi/2;
export const sides=[-1,1] as const;
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
export type Part=(typeof data)[keyof typeof data][number];
type Asset=keyof typeof data;
type Scale=V3|number;
type Extras=Partial<Omit<Entity,'id'|'zone'|'label'|'kind'|'position'|'pieces'>>;
const imageCache=new Map<string,{vertices:V3[],faces:number[][]}>();
function indexed(name:string,part:Part,scale:V3,low=false) {
  const m=low?{m:part.m,v:part.lv,f:part.lf}:part;
  const k=(low?'low/':'high/')+name+'/'+m.m+'/'+scale.join(',');
  const found=imageCache.get(k);if(found)return found;
  const vertices:V3[]=[], faces:number[][]=[];
  for(let i=0;i<m.v.length;i+=3) vertices.push([m.v[i]*scale[0]/1e5,m.v[i+1]*scale[1]/1e5,m.v[i+2]*scale[2]/1e5]);
  for(let i=0;i<m.f.length;i+=3) faces.push([m.f[i],m.f[i+1],m.f[i+2]]);
  if(scale[0]*scale[1]*scale[2]<0)for(const face of faces)face.reverse();
  const mesh={vertices,faces};imageCache.set(k,mesh);return mesh;
}
const wood=(color:string):MaterialSpec=>({color,roughness:.55,texture:'walnut',repeat:[1.15,2.4]});
const textile=(color:string):MaterialSpec=>({color,roughness:.91,texture:'linen',repeat:[.43,.43]});
const flat=(color:string,roughness=.68,metalness=0):MaterialSpec=>({color,roughness,metalness});
const slots:Record<string,MaterialSpec>={
  headrest:textile('#b8a48e'),ivory:textile('#eadfcf'),cord:textile('#ad9982'),mushroom:textile('#b8a48e'),
  leather:flat('#947151',.49), walnut:wood('#795136'),char:flat('#302c26',.48,.17),bark:wood('#563b29'),
  brass:flat('#c7a168',.29,.76),nickel:flat('#cfccc1',.21,.85),
  porcelain:flat('#f6f2ea',.22),celadon:flat('#98ada4',.3),glaze:flat('#aa875f',.34),
  olive:textile('#75715a'),bone:textile('#fff7e9'),terra:flat('#a5634d'),honey:wood('#c89d6f'),
  paper:flat('#e9dec9'),vellum:flat('#c8a678'),spine:flat('#41574f'),leaf:flat('#476246',.64),leafLight:flat('#79864e',.69),
  latte:wood('#ad7951'),timber:wood('#8b5f41'),wenge:wood('#442e23'),oak:wood('#a9815e'),
  slate:flat('#3d433f',.43),slateBlue:flat('#46545d'),rust:flat('#934d3a'),sepia:flat('#c4976a'),
  ink:flat('#191c1d',.3,.24),screen:flat('#10181a',.15,.21),steel:flat('#999890',.31,.68),linen:textile('#d3c5b3'),
  cushion:textile('#97775e'),green:textile('#686849'),drape:textile('#b7a793'),
  rug:{color:'#cbbca7',roughness:.95,texture:'rug',repeat:[1.24,1.24]},
  rugTrim:{color:'#98856d',roughness:.95,texture:'rug',repeat:[.62,.62]},
  stone:{color:'#e4d5ba',roughness:.57,texture:'limestone',repeat:[1.8,1.1]},
  marble:{color:'#eadfcf',roughness:.29,texture:'marble',repeat:[1.8,1.35]},
  darkMarble:{color:'#564d42',roughness:.35,texture:'marble',repeat:[1.7,1.3]},
  glass:{color:'#9dbdb5',roughness:.12,opacity:.19},
  smoke:{color:'#4a3929',roughness:.18,opacity:.22},
  mirror:flat('#a4a99e',.11,.86),
  light:{color:'#fff2d3',emissive:'#ffd196',roughness:.56},
  ambient:{color:'#f3dcba',emissive:'#d99547',roughness:.62},
  pilot:{color:'#fff0cf',emissive:'#ff9e41',roughness:.36},
  orange:flat('#cd792f',.63),apple:flat('#9a4f3a',.49),sage:flat('#8d9b57',.54)
};
export function installPalette(w:World){
  for(const [key,s] of Object.entries(slots))w.palette['int.'+key]=s;
}
function mat(k:string){return k in slots?'int.'+k:k;}
export class Frame {
  w:World; zone:string; origin:V3; yaw:number; cs:number; sn:number;
  constructor(w:World,zone:string,origin:V3=[0,zone.startsWith('L2_')?3.85:0,0],yaw=0){
    this.w=w;this.zone=zone;this.origin=origin;this.yaw=yaw;
    this.cs=Math.cos(yaw);this.sn=Math.sin(yaw);
  }
  v(x:number,y:number,z:number):V3{return [x*this.cs+z*this.sn,y,z*this.cs-x*this.sn];}
  p(x:number,y:number,z:number):V3{
    return [this.origin[0]+x*this.cs+z*this.sn,this.origin[1]+y,this.origin[2]+z*this.cs-x*this.sn];
  }
  at(x:number,z:number,yaw=0,y=0){return new Frame(this.w,this.zone,this.p(x,y,z),this.yaw+yaw);}
  part(m:string,pos:V3,size:V3,solid=false,shape:Piece['shape']='box'):Piece{
    const id=this.zone+'.int.static.'+this.w.pieces.length;
    const p:Piece={id,zone:this.zone,position:this.p(...pos),size,shape,rotation:[0,this.yaw,0],
      role:'STATIC_STRUCTURE',material:mat(m),collider:solid};
    this.w.pieces.push(p);return p;
  }
  box(m:string,x:number,y:number,z:number,w:number,h:number,d:number,solid=false){
    return this.part(m,[x,y,z],[w,h,d],solid);
  }
  soft(m:string,x:number,y:number,z:number,w:number,h:number,d:number,solid=false){
    return this.part(m,[x,y,z],[w,h,d],solid,'bevel');
  }
  cyl(m:string,x:number,y:number,z:number,w:number,h:number,d=w,solid=false){
    const p=this.part(m,[x,y,z],[w,h,d],solid,'cylinder');p.smooth=true;return p;
  }
  ball(m:string,x:number,y:number,z:number,w:number,h=w,d=w){
    const p=this.part(m,[x,y,z],[w,h,d],false,'sphere');p.smooth=true;return p;
  }
  /** Circular tube, oriented directly in world space to avoid Euler drift. */
  rod(m:string,a:V3,b:V3,diam=.014){
    const [x,y,z]=this.v(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const len=Math.hypot(x,y,z);
    const part=this.cyl(m,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,diam,len);
    part.rotation=[Math.atan2(z,y),0,-Math.asin(Math.min(1,Math.max(-1,x/len)))];return part;
  }
  /** The payload stores centimetre-subdivided integers (10 µm quantum).
   * Solids use the designated shell material's product bounds, never tiny
   * accessories. Only the authoritative seat or case is solid. */
  kit(name:Asset,x=0,y=0,z=0,scale:Scale=1,colors:Record<string,string>={},solidSlot?:string){
    const sz:V3=typeof scale==='number'?[scale,scale,scale]:scale;
    for(const part of data[name]){
      const pos=part.c.map((n,i)=>n*sz[i]/1e5) as V3;
      const dim=part.s.map((n,i)=>n*Math.abs(sz[i])/1e5) as V3;
      const p=this.part(colors[part.m]??part.m,[x+pos[0],y+pos[1],z+pos[2]],dim,solidSlot===part.m,'mesh');
      p.smooth=true;Object.assign(p,indexed(name,part,sz));p.lod=indexed(name,part,sz,true);
    }
  }
  /** Mesh of a double-sided profiled surface with an exact target bound. */
  ribbon(m:string,vertices:V3[],faces:number[][],solid=false,smooth=true){
    const lo=[0,1,2].map(i=>Math.min(...vertices.map(v=>v[i])));
    const hi=[0,1,2].map(i=>Math.max(...vertices.map(v=>v[i])));
    const c=lo.map((v,i)=>(v+hi[i])/2) as V3;
    const p=this.part(m,c,lo.map((v,i)=>Math.max(.001,hi[i]-v)) as V3,solid,'mesh');
    p.smooth=smooth;p.vertices=vertices.map(v=>[v[0]-c[0],v[1]-c[1],v[2]-c[2]]);
    p.faces=faces;return p;
  }
  bind(ref:number,key:string,kind:Kind,label:string,at:V3,draw:()=>void,extra:Extras={}){
    const id=this.zone+'.int.'+key;
    const start=this.w.pieces.length;draw();
    const pieces=this.w.pieces.slice(start);
    if(!pieces.length)throw new Error('Unbuilt joinery '+id);
    const tags=pieces.map((p,i)=>{
      if(p.parent)throw new Error('Overlapping target '+p.id);
      p.id=id+'.'+(i+1);p.parent=id;p.role=kind==='inspect'?'INSPECT':'FUNCTIONAL';return p.id;
    });
    const e:Entity={id,zone:this.zone,position:this.p(...at),kind,label,pieces:tags,...extra};
    if(ref)e.family=this.zone+'-'+String(ref).padStart(2,'0');
    this.w.entities.push(e);return e;
  }
  carry(ref:number,key:string,label:string,at:V3,draw:()=>void,effect?:string,detail?:string){
    return this.bind(ref,key,'carry',label,at,draw,{effect,detail});
  }
  seat(ref:number,key:string,label:string,at:V3,draw:()=>void,lie=false){
    return this.bind(ref,key,lie?'lie':'seat',label,at,draw,{angle:this.yaw-pi,anchor:this.p(...at)});
  }
  /** A door with its hinge line on x. Positive 'side' denotes right hinges. */
  hinge(ref:number,key:string,label:string,handle:V3,pivot:V3,side:number,draw:()=>void,effect='door',angle=1.59){
    return this.bind(ref,key,'hinge',label,handle,draw,{axis:'y',pivot:this.p(...pivot),angle:side*angle,effect});
  }
  slide(ref:number,key:string,label:string,handle:V3,travel:V3,draw:()=>void,effect='drawer'){
    return this.bind(ref,key,'slider',label,handle,draw,{travel:this.v(...travel),effect});
  }
  lamp(ref:number,key:string,label:string,at:V3,draw:()=>void,dimmer=false,on=1){
    return this.bind(ref,key,dimmer?'dimmer':'light',label,at,draw,{effect:'light',initial:on});
  }
}
