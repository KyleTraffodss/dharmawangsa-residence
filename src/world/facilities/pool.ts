import type { Pool, V3, World } from '../../contract.ts';

/** A second, genuinely open swimming basin. Estate common and ground slabs
 * are cut around the same aperture; only the ring deck supports dry walking. */
export function buildCommunalPool(world:World):void {
  const id='facility.pool', zone='EXT_FACILITY_POOL';
  const x1=87.1,x2=94.4,z1=15.1,z2=27.4,bottom=-1.5,surface=-.12,deck=.035;
  const exit:V3=[86.35,deck,17.1];
  const pool:Pool={id,zone,min:[x1,bottom,z1],max:[x2,surface,z2],surface,exit,
    lampId:id+'.lamp',pumpId:id+'.pump'};
  (world.pools??=(world.pool?[world.pool]:[])).push(pool);
  world.zones.push({id:zone,label:'Kolam renang komunal',min:[85.5,-1.6,13],
    max:[96,8,30],anchor:[86.35,deck,17.1],floor:0});
  function box(name:string,p:V3,s:V3,material:string,collider=false,surfaceName?:string,parent?:string):string {
    const key=id+'.'+name;
    world.pieces.push({id:key,zone,position:p,size:s,material,collider,surface:surfaceName,
      parent,role:parent?'FUNCTIONAL':'STATIC_STRUCTURE'});
    return key;
  }
  function slab(name:string,a:number,b:number,c:number,d:number,top:number,depth:number,material:string,
    collider=false,surfaceName?:string,parent?:string):string {
    return box(name,[(a+b)/2,top-depth/2,(c+d)/2],[b-a,depth,d-c],material,collider,surfaceName,parent);
  }

  // Ring deck: uninterrupted dry routes north, south, east and west, with
  // no supporting surface across the swimming volume itself.
  for(const [name,a,b,c,d] of [
    ['north',85.5,96,13,z1],['south',85.5,96,z2,30],
    ['west',85.5,x1,z1,z2],['east',x2,96,z1,z2],
  ] as const) slab('deck.'+name,a,b,c,d,deck,.12,'aDeck',true,'wood');
  // Distinct stone coping above the deck; the inner faces form the pool walls.
  for(const [name,a,b,c,d] of [
    ['north',x1-.22,x2+.22,z1-.22,z1],['south',x1-.22,x2+.22,z2,z2+.22],
    ['west',x1-.22,x1,z1,z2],['east',x2,x2+.22,z1,z2],
  ] as const){
    slab('coping.'+name,a,b,c,d,.055,.055,'aLime');
    slab('wall.'+name,a,b,c,d,0,1.5,'tile',false,'tile');
  }
  slab('bed',x1,x2,z1,z2,bottom,.16,'tile',false,'tile');

  // The seven submerged treads are intentionally noncolliding: the native
  // waterFloor resolver uses "submerged-step" IDs to support swimming below
  // the surface. Every tread slopes down eastward from the west-side entry.
  const steps:string[]=[];
  for(let i=0;i<7;i++){
    const a=x1+i*.265,b=a+.265,top=-.193-i*.186;
    steps.push(slab('submerged-step.'+i,a,b,16.2,18,top,top-bottom,'tile',false,'tile',id+'.steps'));
    steps.push(slab('pool-nosing.'+i,b-.037,b,16.2,18,top+.007,.026,'aLime',false,undefined,id+'.steps'));
  }
  for(const [i,z] of [[0,16.14],[1,18.06]] as const){
    steps.push(box('pool-post.'+i+'.deck',[x1-.18,.38,z],[.05,.70,.05],'bronze',false,undefined,id+'.steps'));
    steps.push(box('pool-post.'+i+'.water',[x1+.9,-.38,z],[.05,1.55,.05],'bronze',false,undefined,id+'.steps'));
    steps.push(box('pool-grab.'+i,[x1+.36,.57,z],[1.15,.06,.06],'bronze',false,undefined,id+'.steps'));
  }
  const water=slab('water-skim',x1,x2,z1,z2,surface,.006,'poolFallbackWater',false,undefined,id+'.swim');
  world.entities.push(
    {id:id+'.steps',zone,kind:'pool',family:zone+'-01',label:'Tangga kolam komunal',
      pieces:steps,position:[x1+.35,surface+.24,17.1],exit,detail:'Tujuh pijakan masuk dari sisi barat kolam.'},
    {id:id+'.swim',zone,kind:'pool',family:zone+'-02',label:'Berenang di kolam komunal',
      pieces:[water],position:[(x1+x2)/2,surface,(z1+z2)/2],exit,
      detail:'Berenang atau menyelam; kembali ke dek barat untuk keluar.'},
  );
  // A pool-specific switch and pump cabinet on the far deck, keeping the
  // western pedestrian corridor and entry completely clear.
  const lamp=id+'.lamp',pump=id+'.pump';
  const lamps:string[]=[
    box('lamp-switch-pedestal',[95.38,.35,28.9],[.16,.70,.16],'bronze',true,'metal',lamp),
    box('lamp-switch',[95.38,.73,28.9],[.21,.06,.21],'garden.aqua',false,undefined,lamp),
  ];
  for(let i=0;i<3;i++)
    lamps.push(box('lamp-lens.'+i,[x2+.012,-.56,17.5+i*3.6],[.024,.18,.18],'garden.aqua',false,undefined,lamp));
  const pumps=[
    box('pump-cabinet',[95.35,.3,13.8],[.72,.60,.63],'darkMetal',true,'metal',pump),
    box('pump-status',[95.35,.615,13.8],[.30,.03,.21],'garden.aqua',false,undefined,pump),
  ];
  world.entities.push(
    {id:lamp,zone,kind:'light',label:'Lampu kolam komunal',pieces:lamps,position:[95.38,.73,28.9],
      effect:'light',initial:0,detail:'Sakelar lampu kolam komunal, terpisah dari kolam rumah.'},
    {id:pump,zone,kind:'appliance',label:'Pompa kolam komunal',pieces:pumps,position:[95.35,.615,13.8],
      effect:'pump',initial:1,detail:'Pompa sirkulasi khusus kolam komunal.'},
  );
}