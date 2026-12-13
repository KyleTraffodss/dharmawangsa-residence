import type { Entity, Kind, Piece, V3, World } from '../../contract.ts';
export const pi=Math.PI,both=[-1,1] as const;
type Args=Omit<Partial<Entity>,'position'|'label'|'pieces'|'kind'|'id'|'family'|'zone'>;
export class Shop {
  world:World;
  zone:string;
  origin:V3;
  constructor(world:World,zone:string,origin:V3=[0,0,0]){
    this.world=world;this.zone=zone;this.origin=origin;
  }
  abs(p:V3):V3{return [p[0]+this.origin[0],p[1]+this.origin[1],p[2]+this.origin[2]];}
  part(material:string,at:V3,size:V3,solid=false,shape:Piece['shape']='box',rotation?:V3){
    const id='ext.shell.'+this.world.pieces.length;
    const piece:Piece={id,position:this.abs(at),zone:this.zone,material,size,shape,collider:solid,role:'STATIC_STRUCTURE'};
    if(rotation)piece.rotation=rotation;
    if(shape==='cylinder'||shape==='sphere')piece.smooth=true;
    this.world.pieces.push(piece);
    return piece;
  }
  box(m:string,at:V3,size:V3,solid=false){return this.part(m,at,size,solid);}
  pad(m:string,at:V3,size:V3,solid=false,rotation?:V3){return this.part(m,at,size,solid,'bevel',rotation);}
  post(m:string,at:V3,d:number,h:number,solid=false){return this.part(m,at,[d,h,d],solid,'cylinder');}
  rod(m:string,a:V3,b:V3,d=.02){
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],h=Math.hypot(x,y,z);
    return this.part(m,[a[0]+x/2,a[1]+y/2,a[2]+z/2],[d,h,d],false,'cylinder',[Math.atan2(z,y),0,-Math.asin(Math.min(1,Math.max(-1,x/h)))]);
  }
  mesh(m:string,vertices:V3[],faces:number[][],smooth=false,collider=false){
    const min=[0,1,2].map(i=>Math.min(...vertices.map(v=>v[i])));
    const max=[0,1,2].map(i=>Math.max(...vertices.map(v=>v[i])));
    const center=min.map((x,i)=>(x+max[i])*.5) as V3;
    const size=min.map((x,i)=>Math.max(.002,max[i]-x)) as V3;
    const p=this.part(m,center,size,collider,'mesh');
    p.vertices=vertices.map(v=>v.map((x,i)=>x-center[i]) as V3);
    p.faces=faces;p.smooth=smooth;return p;
  }
  ring(m:string,at:V3,r:number,tube:number,rot:V3=[0,0,0],steps=20,ribs=6){
    const vs:V3[]=[],fs:number[][]=[];
    for(let i=0;i<steps;i++){
      const a=i*2*pi/steps;
      for(let j=0;j<ribs;j++){
        const b=j*2*pi/ribs,s=r+Math.cos(b)*tube;
        vs.push([s*Math.cos(a),tube*Math.sin(b),s*Math.sin(a)]);
        const k=i*ribs+j,l=i*ribs+(j+1)%ribs;
        fs.push([k,l,(l+ribs)%(steps*ribs),(k+ribs)%(steps*ribs)]);
      }
    }
    const p=this.part(m,at,[2*(r+tube),2*tube,2*(r+tube)],false,'mesh',rot);
    p.vertices=vs;p.faces=fs;p.smooth=true;return p;
  }
  bind(family:number,id:string,kind:Kind,label:string,position:V3,build:()=>void,extra:Args={}){
    const start=this.world.pieces.length;build();
    const pieces=this.world.pieces.slice(start);
    if(!pieces.length)throw Error('No target for '+id);
    const keys=pieces.map((p,i)=>{
      if(p.parent)throw Error('Duplicate target: '+p.id);
      p.role=kind==='inspect'?'INSPECT':'FUNCTIONAL';p.id=id+'.part.'+i;p.parent=id;return p.id;
    });
    const entity:Entity={id,zone:this.zone,label,position:this.abs(position),kind,pieces:keys,...extra};
    if(family)entity.family=this.zone+'-'+String(family).padStart(2,'0');
    for(const name of ['anchor','exit','pivot'] as const)if(extra[name])entity[name]=this.abs(extra[name]);
    this.world.entities.push(entity);
  }
}
