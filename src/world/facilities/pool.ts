import type { Pool, V3, World } from '../../contract.ts';
import { trimGroundFaces } from '../ground-faces.ts';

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
  ] as const) {
    const key=slab('deck.'+name,a,b,c,d,deck,.12,'aDeck',true,'wood');
    const piece=world.pieces.find(p=>p.id===key)!;
    trimGroundFaces(piece,[x1,x2,z1,z2]);
  }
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

  // Two genuine pool recovery loungers stay on the outer north deck, leaving
  // the inner 1.1m circulation strip and west swimming entry completely free.
  for(const [i,x] of [[0,88.7],[1,91.5]] as const){
    const z=13.57,entity=id+'.chaise.'+i;
    const parts=[
      box('chaise.'+i+'.base',[x,deck+.23,z],[2.02,.10,.72],'aDeck',true,'wood',entity),
      box('chaise.'+i+'.seat',[x+.31,deck+.36,z],[1.30,.12,.66],'linen',true,undefined,entity),
      box('chaise.'+i+'.back',[x-.65,deck+.48,z],[.70,.12,.66],'linen',true,undefined,entity),
    ];
    const back=world.pieces.find(p=>p.id===parts[2])!;back.rotation=[0,0,-.40];
    for(const dx of [-.80,.80])for(const dz of [-.25,.25])
      parts.push(box('chaise.'+i+'.leg.'+dx+'.'+dz,[x+dx,deck+.10,z+dz],[.075,.20,.075],'bronze',false,undefined,entity));
    world.entities.push({id:entity,zone,kind:'seat',label:'Kursi rebah kolam komunal '+(i+1),
      pieces:parts,position:[x,deck+.36,z],anchor:[x-.22,deck+.42,z],exit:[x,deck,14.48],angle:-Math.PI/2,
      effect:'lounger',actions:['sit','lie','stand'],detail:'Beristirahat atau berbaring di dek utara.'});
  }
  // Rinse shower near the outer south edge, away from the swim steps and
  // accessible west corridor. Actual native shower spray originates at head.
  const shower=id+'.shower',showerX=90.6;
  const showerParts=[
    box('shower.post',[showerX,deck+1.12,29.74],[.06,2.24,.06],'garden.steel',true,'metal',shower),
    box('shower.arm',[showerX,2.23,29.43],[.04,.04,.62],'garden.steel',false,undefined,shower),
    box('shower.head',[showerX,2.20,29.12],[.20,.05,.20],'garden.steel',false,undefined,shower),
    box('shower.control',[showerX,1.15,29.68],[.11,.10,.06],'bronze',false,undefined,shower)
  ];
  for(const j of [0,2]){const p=world.pieces.find(p=>p.id===showerParts[j])!;p.shape='cylinder';}
  slab('shower.drain',showerX-.31,showerX+.31,28.86,29.40,deck+.009,.008,'aRoofEdge');
  for(let i=0;i<5;i++)box('shower.grate.'+i,[showerX-.24+i*.12,deck+.015,29.13],[.036,.008,.42],'garden.steel');
  world.entities.push({id:shower,zone,kind:'water',label:'Pancuran bilas komunal',pieces:showerParts,position:[showerX,2.17,29.12],
    effect:'shower',detail:'Pancuran bilas sebelum atau setelah berenang, dengan pengatur aliran.'});
}