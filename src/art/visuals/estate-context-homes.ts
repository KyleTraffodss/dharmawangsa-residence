import * as T from 'three';
import type { ContextVillaStyle, ContextInteriorLayout } from '../../world/estate-context.ts';

type V=[number,number,number];
type Rect={x0:number;x1:number;z0:number;z1:number};
type Face='front'|'back'|'left'|'right';
type Opening={u0:number;u1:number;y0:number;y1:number;door?:boolean};
type Design={bottom:Rect;top:Rect;plaster:string;stone:string;wood:string;metal:string;glass:string;bay:number;mirror:boolean};
const rect=(x0:number,x1:number,z0:number,z1:number):Rect=>({x0,x1,z0,z1});
const styles:Record<ContextVillaStyle,Design>={
  modern:{bottom:rect(-.465,.465,-.45,.45),top:rect(-.45,.30,-.40,.42),plaster:'#d4d0c6',stone:'#686f71',wood:'#947355',metal:'#3b4244',glass:'#45595f',bay:0,mirror:false},
  tropical:{bottom:rect(-.45,.45,-.45,.45),top:rect(-.39,.39,-.40,.31),plaster:'#d4c4aa',stone:'#928c78',wood:'#885e42',metal:'#424943',glass:'#506468',bay:1,mirror:true},
  limestone:{bottom:rect(-.46,.46,-.44,.445),top:rect(-.40,.40,-.395,.39),plaster:'#ded7c7',stone:'#a69c87',wood:'#75563f',metal:'#626255',glass:'#526369',bay:2,mirror:false},
  urban:{bottom:rect(-.465,.465,-.45,.45),top:rect(-.29,.45,-.37,.42),plaster:'#b9bfc0',stone:'#585d60',wood:'#9c7452',metal:'#363a40',glass:'#425760',bay:0,mirror:true},
  courtyard:{bottom:rect(-.455,.455,-.45,.45),top:rect(-.37,.44,-.41,.325),plaster:'#d3d1bf',stone:'#898d80',wood:'#a07f60',metal:'#4f5550',glass:'#4c6062',bay:1,mirror:false},
  gallery:{bottom:rect(-.465,.465,-.45,.445),top:rect(-.435,.435,-.315,.405),plaster:'#c7c5b8',stone:'#7c817b',wood:'#725e49',metal:'#444949',glass:'#4d6069',bay:2,mirror:true},
};
const faces:Face[]=['front','back','left','right'];
const colorCache=new Map<string,T.Color>();
function color(hex:string){let c=colorCache.get(hex);if(!c){c=new T.Color(hex);colorCache.set(hex,c);}return c;}
/** Tiny static mesh builder. Vertex-colored natural stone/plaster, timber
 * and dark metal share one draw call per instanced template. No texture or
 * expensive transparent shader is used for the far proxy. */
class Builder{
  readonly positions:number[]=[];readonly colors:number[]=[];
  quad(a:V,b:V,c:V,d:V,hex:string){
    const t=color(hex);
    for(const p of [a,b,c,a,c,d]){this.positions.push(...p);this.colors.push(t.r,t.g,t.b);}
  }
  box(x0:number,x1:number,y0:number,y1:number,z0:number,z1:number,hex:string){
    if(x1-x0<=1e-5||y1-y0<=1e-5||z1-z0<=1e-5)return;
    const a:V=[x0,y0,z0],b:V=[x1,y0,z0],c:V=[x1,y0,z1],d:V=[x0,y0,z1];
    const e:V=[x0,y1,z0],f:V=[x1,y1,z0],g:V=[x1,y1,z1],h:V=[x0,y1,z1];
    this.quad(a,b,c,d,hex);this.quad(h,g,f,e,hex);this.quad(d,c,g,h,hex);
    this.quad(b,a,e,f,hex);this.quad(a,d,h,e,hex);this.quad(c,b,f,g,hex);
  }
  geometry(){
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return g;
  }
}
function edge(r:Rect,f:Face):[number,number,number,number]{
  if(f==='front')return[r.x0,r.x1,r.z1,1];
  if(f==='back')return[r.x0,r.x1,r.z0,-1];
  if(f==='right')return[r.z0,r.z1,r.x1,1];
  return[r.z0,r.z1,r.x0,-1];
}
function pt(f:Face,u:number,y:number,k:number):V{return f==='front'||f==='back'?[u,y,k]:[k,y,u];}
function patch(b:Builder,f:Face,k:number,u0:number,u1:number,y0:number,y1:number,hex:string){
  if(u1-u0<=1e-5||y1-y0<=1e-5)return;
  b.quad(pt(f,u0,y0,k),pt(f,u1,y0,k),pt(f,u1,y1,k),pt(f,u0,y1,k),hex);
}
/** Two flanking floor-to-ceiling bays on every elevation; entrance layouts
 * differ by design. World instance scaling supplies actual metre dimensions. */
function openings(r:Rect,f:Face,y0:number,y1:number,d:Design,upper:boolean):Opening[]{
  const [u0,u1]=edge(r,f),w=u1-u0,h=y1-y0,start=u0+w*.085,end=u1-w*.085;
  const center=u0+w*(d.bay===0?.48:d.bay===1?.57:.50);
  const bottom=y0+h*(upper?.17:.14),top=y0+h*(upper?.84:.83);
  if(!upper&&f==='front'){
    const doorLeft=d.mirror?u0+w*.25:u0+w*.54,doorRight=doorLeft+w*.15;
    const candidates:Opening[]=[
      {u0:start,u1:doorLeft-w*.045,y0:bottom,y1:top},
      {u0:doorLeft,u1:doorRight,y0:y0+.025,y1:y0+h*.88,door:true},
      {u0:doorRight+w*.045,u1:end,y0:bottom,y1:top}
    ];
    return candidates.filter(o=>o.u1-o.u0>.045);
  }
  return [{u0:start,u1:center-w*.045,y0:bottom,y1:top},{u0:center+w*.045,u1:end,y0:bottom,y1:top}];
}
function farFloor(b:Builder,r:Rect,y0:number,y1:number,d:Design,upper:boolean){
  b.box(r.x0,r.x1,upper?y0:Math.max(y0,.025),y1,r.z0,r.z1,upper?d.plaster:d.stone);
  for(const f of faces){
    const [u0,u1,k,n]=edge(r,f),p=k+n*.0015,items=openings(r,f,y0,y1,d,upper);
    for(const o of items)patch(b,f,p,o.u0,o.u1,o.y0,o.y1,o.door?d.wood:d.glass);
    // Thin stone lintel and matte timber accent on all faces. This is an
    // opaque impostor layer only; close view replaces it with real openings.
    patch(b,f,p+n*.0007,u0+.018,u1-.018,y1-.044,y1-.017,upper?d.metal:d.plaster);
  }
}
function terrace(b:Builder,d:Design,detail:boolean){
  const lo=d.bottom,up=d.top;
  if(detail){
    b.box(lo.x0-.01,up.x0+.018,.48,.515,lo.z0-.009,lo.z1+.009,d.plaster);
    b.box(up.x1-.018,lo.x1+.01,.48,.515,lo.z0-.009,lo.z1+.009,d.plaster);
    b.box(up.x0+.018,up.x1-.018,.48,.515,lo.z0-.009,up.z0+.018,d.plaster);
    b.box(up.x0+.018,up.x1-.018,.48,.515,up.z1-.018,lo.z1+.009,d.plaster);
  }else b.box(lo.x0-.01,lo.x1+.01,.48,.515,lo.z0-.009,lo.z1+.009,d.plaster);
  // All rail components remain inside the maximum roof footprint; asymmetry
  // gives the modern/gallery styles visible step-backs rather than slab towers.
  const candidates:[Face,number][]=[['front',lo.z1-up.z1],['back',up.z0-lo.z0],['left',up.x0-lo.x0],['right',lo.x1-up.x1]];
  const [f,gap]=candidates.sort((a,b)=>b[1]-a[1])[0];
  if(gap<.045)return;
  const [u0,u1,k,n]=edge(lo,f),kk=k-n*.025;
  if(detail){
    patch(b,f,kk,u0+.025,u1-.025,.515,.605,'#bac7ca');
    patch(b,f,kk+n*.003,u0+.018,u1-.018,.606,.615,d.metal);
    for(let i=0;i<4;i++){const u=u0+.03+(u1-u0-.06)*i/3;patch(b,f,kk+n*.004,u-.007,u+.007,.513,.612,d.metal);}
  }else patch(b,f,kk,u0+.022,u1-.022,.515,.574,d.metal);
}
// Eaves start where the upper wall ends; overlapping the outer wall here
// caused exposed coplanar triangles along the entire roofline.
function upperCeiling(b:Builder,r:Rect,hex:string){b.box(r.x0,r.x1,.99,1,r.z0,r.z1,hex);}
function detailFloor(b:Builder,g:Builder,r:Rect,y0:number,y1:number,d:Design,upper:boolean){
  const floorColor=upper?d.plaster:d.stone,inside='#d8cbb6';
  for(const f of faces){
    const [u0,u1,k,n]=edge(r,f),inner=k-n*.028,items=openings(r,f,y0,y1,d,upper);
    let cursor=u0;
    const wall=(a:number,c:number,lo:number,hi:number)=>{
      patch(b,f,k,a,c,lo,hi,floorColor);patch(b,f,inner,a,c,lo,hi,inside);
    };
    for(const o of items){
      wall(cursor,o.u0,y0,y1);wall(o.u0,o.u1,y0,o.y0);wall(o.u0,o.u1,o.y1,y1);
      b.quad(pt(f,o.u0,o.y0,k),pt(f,o.u0,o.y0,inner),pt(f,o.u0,o.y1,inner),pt(f,o.u0,o.y1,k),d.metal);
      b.quad(pt(f,o.u1,o.y0,inner),pt(f,o.u1,o.y0,k),pt(f,o.u1,o.y1,k),pt(f,o.u1,o.y1,inner),d.metal);
      b.quad(pt(f,o.u0,o.y0,k),pt(f,o.u1,o.y0,k),pt(f,o.u1,o.y0,inner),pt(f,o.u0,o.y0,inner),d.plaster);
      b.quad(pt(f,o.u0,o.y1,inner),pt(f,o.u1,o.y1,inner),pt(f,o.u1,o.y1,k),pt(f,o.u0,o.y1,k),d.metal);
      if(o.door){
        patch(b,f,inner+n*.006,o.u0,o.u1,o.y0,o.y1,d.wood);
        patch(b,f,inner+n*.010,o.u1-.027,o.u1-.016,o.y0+.16,o.y0+.184,'#ded9cb');
      }else{
        const mid=(o.u0+o.u1)*.5;
        patch(g,f,inner+n*.009,o.u0+.003,o.u1-.003,o.y0+.004,o.y1-.004,'#8eacb6');
        patch(b,f,inner+n*.012,mid-.004,mid+.004,o.y0+.008,o.y1,d.metal);
        patch(b,f,inner+n*.012,o.u0,o.u1,o.y0,o.y0+.008,d.metal);
      }
      cursor=o.u1;
    }
    wall(cursor,u1,y0,y1);
    patch(b,f,k+n*.001,u0+.017,u1-.017,y1-.038,y1-.016,upper?d.metal:d.plaster);
  }
}
function slab(b:Builder,r:Rect,y:number,hex:string,hole=false){
  const x0=r.x0+.018,x1=r.x1-.018,z0=r.z0+.018,z1=r.z1-.018;
  if(!hole){b.box(x0,x1,y-.022,y,z0,z1,hex);return;}
  const a=-.067,c=.067,e=-.29,f=.13;
  b.box(x0,a,y-.022,y,z0,z1,hex);b.box(c,x1,y-.022,y,z0,z1,hex);
  b.box(a,c,y-.022,y,z0,e,hex);b.box(a,c,y-.022,y,f,z1,hex);
}
function furnishings(b:Builder,d:Design,layout:ContextInteriorLayout){
  // All furniture is world-volume blockout: feet under tables, cushions on
  // bases, beds/headboards/wardrobes, kitchen surfaces, bathroom fixtures,
  // a real two-floor stair and solid room partitions with circulation gaps.
  const mirror=(layout===1?-1:1),wood=d.wood,seat=layout===2?'#d0bd9a':'#9b9487';
  function item(x:number,z:number,w:number,depth:number,base:number,h:number,hex:string){
    x*=mirror;
    if(base>=.515){x=T.MathUtils.clamp(x,d.top.x0+w/2+.024,d.top.x1-w/2-.024);z=T.MathUtils.clamp(z,d.top.z0+depth/2+.024,d.top.z1-depth/2-.024);}
    b.box(x-w/2,x+w/2,base,base+h,z-depth/2,z+depth/2,hex);
  }
  const ground=.026,upper=.515;
  slab(b,d.bottom,ground,'#817365');slab(b,d.top,upper,'#b7a389',true);
  // Lower living and kitchen separated from back workspace by a wall with
  // generous central opening. Stair core opening connects upstairs.
  item(-.30,.22,.24,.10,ground,.055,seat);item(-.30,.26,.24,.036,ground+.055,.062,seat);
  item(-.405,.22,.025,.11,ground+.032,.05,seat);item(-.194,.22,.025,.11,ground+.032,.05,seat);
  item(-.295,.08,.17,.07,ground+.048,.016,wood);
  for(const dx of [-.053,.053])item(-.295+dx,.08,.023,.043,ground,.048,'#3d3b35');
  item(-.26,.005,.24,.021,ground,.09,wood);item(-.26,-.01,.19,.013,ground+.115,.085,'#273335');
  // kitchen work line, island and fridge + dining setting
  item(.34,-.23,.13,.24,ground,.11,'#a59d8d');item(.34,-.23,.142,.25,ground+.11,.013,'#ddd7c8');
  item(.31,-.36,.115,.06,ground,.29,'#bbc1be');
  item(.21,-.065,.17,.076,ground,.105,wood);item(.21,-.065,.18,.086,ground+.105,.012,'#d4cfbe');
  item(.26,.19,.15,.09,ground+.093,.015,wood);
  for(const dx of [-.053,.053])for(const dz of [-.03,.03])item(.26+dx,.19+dz,.012,.012,ground,.093,'#5e564b');
  for(const dz of [-.076,.076]){item(.26,.19+dz,.052,.05,ground,.052,seat);item(.26,.19+dz*1.20,.052,.014,ground+.052,.062,seat);}
  // Back lower office, storage partition and access gap.
  item(-.32,-.275,.20,.05,ground+.10,.012,wood);item(-.32,-.275,.018,.04,ground,.10,d.metal);
  item(-.31,-.21,.055,.05,ground,.052,seat);item(-.31,-.19,.055,.013,ground+.05,.06,seat);
  item(-.28,-.095,.28,.022,ground,.43,'#d8cbb6');
  // Stair spans physical vertical rise and leaves a real floor opening.
  for(let i=0;i<16;i++){
    const z=.13-i*.026,top=ground+(upper-ground)*(i+1)/16;
    b.box(-.057,.057,top-.024,top,z-.026,z+.005,'#b5ab96');
  }
  // Upper two bedrooms with different orientation and furniture. Back hall
  // and bathroom share a partition rather than empty uninterrupted volume.
  const bed=(x:number,z:number,wide:number)=>{
    item(x,z,wide,.19,upper,.044,wood);item(x,z,wide*.96,.18,upper+.044,.027,'#d8cec1');
    item(x,z-.085,wide*.97,.022,upper+.071,.067,seat);
    item(x-wide*.23,z-.055,wide*.38,.037,upper+.071,.014,'#e9e1cf');
    item(x+wide*.23,z-.055,wide*.38,.037,upper+.071,.014,'#e9e1cf');
  };
  bed(-.23,.05,.17);bed(.23,.06,layout===2?.12:.16);
  item(-.26,-.18,.16,.04,upper,.117,wood);
  item(.27,-.13,.135,.063,upper,.19,wood);
  item(-.16,.23,.055,.045,upper,.075,wood);item(.17,.22,.054,.042,upper,.074,wood);
  item(-.11,.09,.020,.28,upper,.425,'#d8cbb6');item(.015,-.075,.020,.08,upper,.425,'#d8cbb6');
  item(.25,-.22,.23,.022,upper,.425,'#d8cbb6');
  item(.31,-.30,.07,.095,upper,.05,'#e3dfd6');item(.31,-.335,.07,.022,upper+.05,.14,'#e3dfd6');
  item(.16,-.31,.085,.045,upper,.12,'#a69a86');item(.16,-.31,.09,.05,upper+.12,.012,'#ece6db');
}
export function contextVillaGeometry(style:ContextVillaStyle,layout?:ContextInteriorLayout){
  const d=styles[style],b=new Builder(),g=new Builder();
  if(layout===undefined){
    farFloor(b,d.bottom,0,.48,d,false);farFloor(b,d.top,.515,.99,d,true);
  }else{
    detailFloor(b,g,d.bottom,0,.48,d,false);detailFloor(b,g,d.top,.515,.99,d,true);furnishings(b,d,layout);
  }
  terrace(b,d,layout!==undefined);upperCeiling(b,d.top,d.plaster);
  // Narrow limestone base and front entry canopy have actual depth and
  // shadowed opening. These are bounded within the lot envelope.
  b.box(d.bottom.x0-.006,d.bottom.x1+.006,0,.025,d.bottom.z0-.007,d.bottom.z1+.007,d.metal);
  const body=b.geometry();
  return {body,glass:layout===undefined?undefined:g.geometry()};
}
