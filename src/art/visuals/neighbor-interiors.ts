import type { MaterialSpec } from '../../contract.ts';

export const NEIGHBOR_INTERIOR_MATERIALS:Record<string,MaterialSpec>={
  'neighbor.int.plaster':{color:'#e5dfd4',roughness:.78},
  'neighbor.int.wood':{color:'#876347',texture:'walnut',repeat:[1.3,1.8],roughness:.57},
  'neighbor.int.tile':{color:'#c8c3b7',texture:'travertine',repeat:[2,2],roughness:.64},
  'neighbor.int.fabric':{color:'#9b9c8a',roughness:.91},
  'neighbor.int.linen':{color:'#ddd4bf',roughness:.88},
  'neighbor.int.metal':{color:'#414745',metalness:.47,roughness:.39},
  'neighbor.int.ceramic':{color:'#eeeae1',roughness:.23},
  'neighbor.int.accent':{color:'#55766b',roughness:.74},
  'neighbor.int.light':{color:'#fff0d6',emissive:'#ffe3ae',roughness:.52},
};
export type RoomRect={u1:number;u2:number;v1:number;v2:number;floor:number;ceiling:number};
export type NeighborInteriorBox=(material:string,key:string,u1:number,u2:number,y1:number,y2:number,v1:number,v2:number,solid?:boolean)=>void;
type Room=(r:RoomRect,emit:NeighborInteriorBox,variant:number)=>void;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));

function builder(r:RoomRect,emit:NeighborInteriorBox,prefix:string){
  return (material:string,key:string,u:number,v:number,width:number,depth:number,y:number,h:number,solid=false)=>{
    const a=Math.max(r.u1+.035,u-width/2),b=Math.min(r.u2-.035,u+width/2);
    const c=Math.max(r.v1+.035,v-depth/2),d=Math.min(r.v2-.035,v+depth/2);
    if(b-a<.008||d-c<.008||h<.008)return;
    emit('neighbor.int.'+material,prefix+'.'+key,a,b,r.floor+y,r.floor+y+h,c,d,solid);
  };
}
const lamp:Room=(r,emit,variant)=>{
  const b=builder(r,emit,'ceiling'),u=(r.u1+r.u2)/2,v=(r.v1+r.v2)/2,y=r.ceiling-r.floor-.065;
  b('metal','mount',u,v,.59,.30,y,.05);
  b('light','diffuser',u,v,.52,.24,y-.012,.02);
  if(variant%2===0&&r.u2-r.u1>2.6)b('light','second',u-.69,v,.14,.14,y,.035);
};
const living:Room=(r,emit,variant)=>{
  const b=builder(r,emit,'living'),w=r.u2-r.u1,d=r.v2-r.v1;
  const u=r.u1+.61,v=(r.v1+r.v2)/2,sofa=Math.min(2.20,d*.76);
  b('wood','base',u,v,.86,sofa,.02,.22,true);
  b('fabric','seat',u,v,.80,sofa-.14,.24,.18);
  b('fabric','back',u-.31,v,.16,sofa,.42,.49);
  for(const side of [-1,1])b('fabric','arm.'+side,u,v+side*(sofa/2-.075),.80,.15,.40,.20);
  b('linen','cushion',u+.02,v-.33,.29,.36,.44,.19);
  b('accent','cushion',u+.01,v+.35,.31,.33,.44,.18);
  const coffeeU=Math.min(r.u2-.54,u+1.18);
  if(w>2.45){b('wood','coffee.top',coffeeU,v,.68,.92,.35,.06,true);
    for(const x of [-.22,.22])for(const z of [-.34,.34])b('metal','coffee.leg.'+x+'.'+z,coffeeU+x,v+z,.055,.055,.03,.32);
    b('ceramic','tray',coffeeU,v,.22,.28,.41,.04);}
  const tvU=r.u2-.25;
  b('wood','console',tvU,v,.38,Math.min(1.46,d-.18),.0,.39,true);
  b('metal','display',tvU-.08,v,.07,Math.min(1.20,d-.22),.52,.71);
  b('accent','rug',u+.63,v,Math.min(w-.30,1.83),Math.min(d-.22,2.27),.012,.012);
  lamp(r,emit,variant);
};
const kitchen:Room=(r,emit,variant)=>{
  const b=builder(r,emit,'kitchen'),w=r.u2-r.u1,d=r.v2-r.v1;
  const u=r.u1+.38,v0=r.v1+.40;
  const run=Math.max(1.1,d-.35);
  b('wood','base',u,(r.v1+r.v2)/2,.58,run,.02,.82,true);
  // Cut the cabinet worktop around a real open sink, not a solid painted
  // rectangle. Water is rendered in the basin above its floor/below its rim.
  const runStart=(r.v1+r.v2-run)/2,runEnd=runStart+run;
  for(const [a,c,key] of [[runStart,v0-.24,'before'],[v0+.24,runEnd,'after']] as const)
    if(c>a)b('tile','worktop.'+key,u,(a+c)/2,.63,c-a,.84,.055);
  for(const side of [-1,1])b('tile','worktop.side.'+side,u+side*.2575,v0,.115,.48,.84,.055);
  b('ceramic','sink.bottom',u,v0,.40,.48,.84,.022);
  for(const side of [-1,1]){
    b('ceramic','sink.side.'+side,u+side*.1825,v0,.035,.48,.862,.115);
    b('ceramic','sink.end.'+side,u,v0+side*.2225,.33,.035,.862,.115);
  }
  b('metal','faucet.stem',u+.24,v0,.045,.045,.895,.22);
  b('metal','faucet.spout',u+.14,v0,.21,.04,1.085,.045);
  b('metal','hob',u,r.v2-.47,.45,.62,.895,.025);
  for(let i=0;i<3;i++)b('metal','hob.ring.'+i,u-.12+i*.11,r.v2-.49,.075,.09,.92,.015);
  b('wood','upper',u-.08,(r.v1+r.v2)/2,.39,Math.min(run,1.75),1.45,.62);
  b('metal','fridge',r.u2-.42,r.v1+.40,.64,.70,0,1.85,true);
  b('metal','fridge.handle',r.u2-.42,r.v1+.79,.055,.035,1.0,.40);
  if(w>2.9&&d>2.5){
    const cu=r.u1+w*.57,cv=r.v1+d*.60;
    b('wood','dining.table',cu,cv,.87,1.22,.73,.065,true);
    for(const side of [-1,1]){
      b('wood','table.foot.'+side,cu,cv+side*.41,.52,.055,.03,.70);
      b('fabric','chair.'+side,cu,cv+side*.91,.46,.43,.39,.08,true);
      b('wood','chair.back.'+side,cu,cv+side*1.08,.46,.07,.46,.44);
      b('ceramic','plate.'+side,cu,cv+side*.38,.23,.23,.795,.025);
      b('ceramic','cup.'+side,cu+.23,cv+side*.34,.09,.09,.795,.10);
    }
  }
  lamp(r,emit,variant);
};
const bedroom:Room=(r,emit,variant)=>{
  const b=builder(r,emit,'bedroom'),w=r.u2-r.u1,d=r.v2-r.v1;
  const u=r.u1+Math.min(w*.47,1.23),v=r.v1+Math.min(d*.52,1.18),bw=clamp(w-.77,.80,1.70),bd=Math.min(d-.35,2.08);
  b('wood','bed.frame',u,v,bw,bd,.025,.31,true);
  b('linen','mattress',u,v,bw-.07,bd-.07,.335,.19);
  b('fabric','cover',u,v+.28,bw-.09,Math.max(.60,bd-.59),.525,.055);
  b('wood','headboard',u,v-bd*.47,bw+.06,.08,.34,.84);
  for(const side of [-1,1])b('linen','pillow.'+side,u+side*bw*.22,v-bd*.34,bw*.36,.42,.525,.105);
  if(w>2.25){
    const nightU=r.u2-.25;
    b('wood','nightstand',nightU,v-bd*.31,.42,.45,0,.45,true);
    b('metal','lamp.stem',nightU,v-bd*.31,.035,.035,.45,.26);
    b('light','lamp.shade',nightU,v-bd*.31,.24,.24,.71,.18);
  }
  b('wood','wardrobe',r.u2-.30,r.v2-.52,.49,Math.min(.93,d*.33),0,Math.min(2.04,r.ceiling-r.floor-.12),true);
  b('metal','wardrobe.handle',r.u2-.56,r.v2-.52,.045,.045,.94,.14);
  lamp(r,emit,variant);
};
const bath:Room=(r,emit,variant)=>{
  const b=builder(r,emit,'bath'),w=r.u2-r.u1,d=r.v2-r.v1;
  b('tile','floor',r.u1+w*.5,r.v1+d*.5,w-.08,d-.08,.008,.012);
  const u=r.u1+.37,v=r.v1+.46;
  b('ceramic','toilet.plinth',u,v,.43,.49,0,.40,true);
  b('ceramic','toilet.bowl',u,v+.16,.38,.44,.39,.105);
  b('ceramic','cistern',u,v-.21,.40,.17,.39,.47);
  const vu=r.u2-.34,vv=r.v1+.43;
  b('wood','vanity',vu,vv,.54,.69,.06,.72,true);
  b('ceramic','basin.bottom',vu,vv,.59,.50,.78,.025);
  for(const side of [-1,1]){
    b('ceramic','basin.side.'+side,vu+side*.2775,vv,.035,.50,.805,.13);
    b('ceramic','basin.end.'+side,vu,vv+side*.2325,.52,.035,.805,.13);
  }
  b('metal','tap.stem',vu+.20,vv,.035,.035,.87,.22);
  b('metal','tap.spout',vu+.10,vv,.22,.04,1.065,.045);
  b('metal','mirror',vu+.23,vv,.03,.60,1.12,.65);
  const su=r.u1+w*.53,sv=r.v2-.45;
  b('tile','shower.tray',su,sv,Math.min(w-.12,.83),.80,.015,.055);
  b('metal','shower.rail',su,sv+.30,.035,.035,.90,.86);
  b('metal','shower.head',su,sv+.20,.24,.22,1.76,.045);
  if(d>1.60)b('fabric','towel',r.u2-.08,r.v1+d*.55,.045,.35,1.02,.49);
  lamp(r,emit,variant);
};
const study:Room=(r,emit,variant)=>{
  const b=builder(r,emit,'study'),w=r.u2-r.u1,d=r.v2-r.v1;
  const u=r.u1+.42,v=(r.v1+r.v2)/2;
  b('wood','desk.top',u,v,.72,Math.min(d-.14,1.24),.73,.06,true);
  for(const side of [-1,1])b('wood','desk.leg.'+side,u,v+side*Math.min(.46,d*.37),.55,.06,0,.73);
  b('metal','monitor',u-.20,v,.07,.48,.79,.31);
  b('metal','keyboard',u+.16,v,.18,.42,.79,.02);
  b('wood','chair',Math.min(r.u2-.30,u+.67),v,.45,.43,.40,.08,true);
  b('fabric','chairback',Math.min(r.u2-.12,u+.87),v,.08,.43,.46,.37);
  b('wood','shelf',r.u2-.17,r.v2-.43,.26,.77,0,Math.min(1.92,r.ceiling-r.floor-.1),true);
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)b(j%2?'linen':'accent','book.'+i+'.'+j,r.u2-.19,r.v2-.66+j*.16,.17,.12,.32+i*.42,.28);
  lamp(r,emit,variant);
};
export type NeighborRoomType='living'|'kitchen'|'bedroom'|'bath'|'study';
const rooms:Record<NeighborRoomType,Room>={living,kitchen,bedroom,bath,study};
export function furnishNeighborRoom(kind:NeighborRoomType,r:RoomRect,emit:NeighborInteriorBox,variant:number){
  if(r.u2-r.u1<1.15||r.v2-r.v1<1.15||r.ceiling-r.floor<1.95)throw Error('Invalid furnished neighbor room '+kind);
  rooms[kind](r,emit,variant);
}
