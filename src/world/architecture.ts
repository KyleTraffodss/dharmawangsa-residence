/**
 * Dharmawangsa Residence / A1. This is the authoritative editable metre plan.
 * buildArchitecture populates the live game. The exact same stream drives the
 * Blender collection + GLB exporter in art/architecture (including true pivots).
 * +Z faces the street. All drawing helpers use finished floor, not slab centre.
 */
import type { Entity, Piece, World, V3 } from '../contract.ts';
import { hips } from '../../art/architecture/hip-cache.ts';
import { trimGroundFaces } from './ground-faces.ts';
const FOY='GF_FOYER', LIV='GF_LIVING', DIN='GF_DINING', KIT='GF_KITCHEN', SER='GF_SERVICE';
const BED='L2_MASTER', CLO='L2_CLOSET', BAT='L2_BATH', OFF='L2_OFFICE', LOU='L2_LOUNGE', HALL='L2_HALL_BALCONY';
const STREET='EXT_STREET', GARDEN='EXT_GARDEN', CAR='EXT_CARPORT', POOL='EXT_POOL';
const F=3.85, G=3.57, H=7.37; // upper FFL, downstairs / upstairs soffit
type Axis = 'x'|'z'; // horizontal run of a wall
type Joint = Pick<Entity,'kind'|'axis'|'angle'|'travel'|'initial'|'pivot'>;
const along=(axis:Axis, u:number,y:number,n:number):V3=>axis==='x'?[u,y,n]:[n,y,u];
const mm=(v:number)=>Math.round(v*1e5)/1e5;
const tidy=(v:V3):V3=>[mm(v[0]),mm(v[1]),mm(v[2])];

function plan(w:World){
  w.spawn=[0,0,19]; w.spawnYaw=0;
  w.pool={min:[-11,-1.5,10],max:[-1.8,-.12,14.3],surface:-.12,exit:[-1.1,0,12.15]};
  w.stairs.push({min:[1.5,0,0],max:[3.3,F,5.94],from:0,to:F,direction:'z-'});
  function zone(id:string,label:string,x1:number,x2:number,z1:number,z2:number,x:number,z:number,y=0,top=G,base=y-.08){
    w.zones.push({id,label,min:[x1,base,z1],max:[x2,top,z2],anchor:[x,y,z],floor:y});
  }
  // Exact rooms first: the connected upper galley and balcony share an ID.
  zone(POOL,'Kolam renang',-11,-1.8,10,14.3,-1.1,12.15,0,9,-1.6);
  zone(STREET,'Jalan depan',-16,16,17,24,0,19,0,12);
  zone('EXT_LEGACY_WEST','Klaster vila barat Dharmawangsa',-35,-16,-42,70,-21,19,0,12);
  zone(CAR,'Carport',4,12,8,16.5,4.9,10);
  zone(BED,'Kamar utama',4,12,0,8,5.5,1.7,F,H);
  zone(BAT,'Kamar mandi utama',8,12,-8,0,9,-1.3,F,H);
  zone(CLO,'Ruang busana',4,8,-8,-2.5,6,-3.45,F,H);
  zone(LOU,'Ruang keluarga',-12,-4,-8,0,-5,-1.3,F,H);
  zone(OFF,'Ruang kerja',-4,4,-8,-2.5,0,-3.75,F,H);
  zone(LIV,'Ruang tamu',-12,-4,0,8,-5.05,4.4,0,H);
  zone(DIN,'Ruang makan',-12,-3,-8,0,-4.3,-1.1);
  zone(KIT,'Dapur',-3,4,-8,-2,-2.6,-3.3);
  zone(SER,'Ruang servis',4,12,-8,8,6.75,-1.28);
  zone(FOY,'Foyer',-4,4,-2,6.8,0,4,0,F-.08);
  zone(HALL,'Galeri dan balkon',-4,12,-2.5,10,2.4,-1.2,F,12);
  zone(GARDEN,'Taman',-16,16,-13,17,0,9.2,0,12);
  Object.assign(w.palette,{
    aLime:{color:'#d6c9b1',texture:'limestone',repeat:[3.45,1.8],roughness:.76},
    aEave:{color:'#835132',texture:'teak',repeat:[3.2,1.8],roughness:.67},
    aFrame:{color:'#463930',metalness:.45,roughness:.4},
    aGold:{color:'#ab8552',metalness:.73,roughness:.3},
    aTimber:{color:'#956441',texture:'walnut',repeat:[1.4,3.1],roughness:.51},
    aDeck:{color:'#906849',texture:'teak',repeat:[3,1.6],roughness:.62},
    aOak:{color:'#a58160',texture:'teak',repeat:[2.5,1.9],roughness:.53},
    aStone:{color:'#b2a38c',texture:'travertine',repeat:[2.6,2.6],roughness:.54},
    aRoofEdge:{color:'#393630',roughness:.6,metalness:.28},
    aFlashing:{color:'#574f45',roughness:.57,metalness:.32},
    aReveal:{color:'#756558',roughness:.66},
    aCeiling:{color:'#eee9df',roughness:.9},
    aStreet:{color:'#cbc6b3',texture:'paver',repeat:[2.5,2.5],roughness:.86},
    aKerb:{color:'#c4beb1',roughness:.84},
    aSignal:{color:'#f0d199',roughness:.42,emissive:'#ad7346'},
    aIntercom:{color:'#221e1c',roughness:.34,metalness:.5},
    aMatte:{color:'#917d62',roughness:.92,texture:'paver',repeat:[.5,.5]},
    aSand:{color:'#93836f',roughness:.67,texture:'travertine',repeat:[2.2,2.2]},
  });
}

export function buildArchitecture(world:World):void {
  plan(world);
  let zone=STREET;
  const counts = new Map<string,number>();
  const at=(where:string)=>{zone=where};
  const idFor=(name:string)=>{
    const key=zone+'.'+name, next=1+(counts.get(key)??0); counts.set(key,next);
    return 'A1.'+key+'.'+String(next).padStart(3,'0');
  };
  const box=(name:string,position:V3,size:V3,material:string,collider=false,surface?:string,shape:Piece['shape']='box'):Piece=>{
    const p:Piece={id:idFor(name),zone,position:tidy(position),size:tidy(size),material,shape,
      role:'STATIC_STRUCTURE',collider};
    if(surface)p.surface=surface;
    world.pieces.push(p); return p;
  };
  const span=(name:string,a:Axis,n:number,u1:number,u2:number,y1:number,y2:number,t:number,material:string,collider=false,surface?:string)=>
    box(name,along(a,(u1+u2)/2,(y1+y2)/2,n),along(a,u2-u1,y2-y1,t),material,collider,surface);
  const slab=(name:string,x1:number,x2:number,z1:number,z2:number,y:number,t:number,m:string,collide=true,surface='stone')=>
    span(name,'x',(z1+z2)/2,x1,x2,y-t,y,z2-z1,m,collide,surface);
  const entity=(id:string,label:string,position:V3,detail:string,parts:Piece[],joint:Joint,extra:Partial<Entity>={})=>{
    const e:Entity={id,zone,family:id.split('.')[0],label,position:tidy(position),detail,
      pieces:parts.map(p=>p.id),...joint,...extra};
    if(e.pivot)e.pivot=tidy(e.pivot);
    if(e.travel)e.travel=tidy(e.travel);
    for(const p of parts){
      p.role=joint.kind==='inspect'?'INSPECT':'FUNCTIONAL';
      p.parent=id;
    }
    world.entities.push(e); return e;
  };
  const wall=(a:Axis,n:number,lo:number,hi:number,y:number,top:number,m='limestone',trim=true)=>{
    const panel=span('masonry',a,n,lo,hi,y,top,.2,m,true,'stone');
    if(trim && (y===0 || y===F) && hi-lo>.2){
      span('plinth',a,n,lo+.008,hi-.008,y+.006,y+.096,.219,'aStone');
      span('shadow-gap',a,n,lo+.008,hi-.008,y+.096,y+.103,.213,'aReveal');
    }
    return panel;
  };
  // Recessed, full depth jambs. Glass carries its own collision; the thin frame
  // is visual only so walking along a wall never snags a decorative profile.
  const glazing=(a:Axis,n:number,u1:number,u2:number,y:number,top:number,panels:number,m='glass')=>{
    const rail=.062, step=(u2-u1)/panels;
    const pane=span('laminated',a,n,u1+.017,u2-.017,y+.012,top-.025,.041,m,true,'glass');
    for(const h of [y,top-rail])span('head-sill',a,n,u1,u2,h,h+rail,.136,'aFrame');
    for(let i=0;i<=panels;i++){
      const s=u1+step*i;
      span('mullion',a,n,s-.028,s+.028,y+rail,top-rail,.12,'aFrame');
    }
    return pane;
  };
  // A fixed lower guard remains solid when the vent slides. Its centre rail is
  // above one metre, preserving a cross breeze without opening a walk-through.
  const vent=(id:string,label:string,n:number,u1:number,u2:number,y:number,top:number,reverse=false)=>{
    const width=(u2-u1)*.5,mid=(u1+u2)*.5,lower=y+1.12,upper=top-.39;
    const lo=reverse?mid:u1,hi=reverse?u2:mid;
    const side=n>0?-1:1,track=n+.092*side;
    glazing('x',n,u1,u2,y,lower,2);
    glazing('x',n,u1,u2,upper,top,2);
    glazing('x',n,reverse?u1:mid,reverse?mid:u2,lower,upper,1);
    const panel=[span('vent-pane','x',track,lo+.014,hi-.014,lower+.022,upper-.022,.036,'glass',true,'glass')];
    for(const h of [lower+.037,upper-.037])panel.push(span('vent-rail','x',track,lo,hi,h-.025,h+.025,.066,'aFrame'));
    for(const u of [lo+.026,hi-.026])panel.push(span('vent-stile','x',track,u-.026,u+.026,lower+.054,upper-.054,.069,'aFrame'));
    const grip=reverse?hi-.097:lo+.097;
    panel.push(span('vent-pull','x',track+side*.05,grip-.019,grip+.019,lower+.259,lower+.525,.068,'aGold'));
    span('vent-channel','x',track,u1,u2,lower-.004,lower+.019,.077,'bronze');
    span('vent-channel','x',track,u1,u2,upper-.019,upper+.004,.077,'bronze');
    entity(id,label,[(lo+hi)*.5,lower+.64,track],'Jendela ventilasi bergeser pada rel sebelah dalam; panel kaca bawah tetap di tempatnya.',panel,
      {kind:'slider',travel:[(reverse?-1:1)*(width-.196),0,0]},{effect:'window'});
  };
  const slotWall=(n:number,lo:number,hi:number,y:number,top:number,slots:number[][])=>{
    let a=lo;
    for(const [b,c,sill,lintel,panels] of slots){
      if(b>a)wall('z',n,a,b,y,top);
      wall('z',n,b,c,y,sill);
      glazing('z',n,b,c,sill,lintel,panels);
      wall('z',n,b,c,lintel,top,'limestone',false);
      const proj=n+Math.sign(n)*.104;
      span('drip-sill','z',proj,b-.045,c+.045,sill-.046,sill,.157,'aStone');
      a=c;
    }
    if(hi>a)wall('z',n,a,hi,y,top);
  };
  const shade=(a:Axis,n:number,u1:number,u2:number,y:number,top:number,pitch=.128,t=.064,d=.148)=>{
    const count=Math.max(1,Math.round((u2-u1)/pitch));
    for(let i=0;i<count;i++){
      const u=u1+(i+.5)*(u2-u1)/count;
      span('brise-soleil',a,n,u-t/2,u+t/2,y,top,d,i%5<2?'aTimber':'walnut');
    }
    for(const h of [y+.018,top-.018])span('screen-frame',a,n,u1,u2,h-.018,h+.018,d+.006,'aFrame');
  };
  const panelTrim=(a:Axis,n:number,u:number,y:number,width:number,height:number,thickness:number,side:number,
    moving:Piece[],isGlass=false,large=false)=>{
    const back=u-width/2, front=u+width/2;
    for(const k of [-1,1]){
      const edge=n+k*(thickness/2+.009);
      if(!isGlass){
        for(const h of [y+.31,y+height-.32]){
          moving.push(span('leaf-inlay',a,edge,back+.075,front-.075,h,h+.011,.019,'aFrame'));
        }
        if(large)for(let i=1;i<8;i++){
          const pos=back+width*i/8;
          moving.push(span('leaf-joint',a,edge,pos-.004,pos+.004,y+.013,y+height-.013,.019,'aFrame'));
        }
      }
      const p=u+side*(width/2-.133), h1=y+(large?.79:.92),h2=y+(large?1.87:1.25);
      for(const h of [h1,h2])moving.push(span('handle-button',a,n+k*(thickness/2+.032),p-.023,p+.023,h-.03,h+.03,.065,'bronze'));
      const handle=span('handle',a,n+k*(thickness/2+.073),p-.018,p+.018,h1-.08,h2+.08,.035,large?'aGold':'bronze');
      handle.shape='bevel';moving.push(handle);
    }
  };
  const doorway=(id:string,label:string,a:Axis,n:number,u:number,y:number,width:number,height:number,top:number,
    inwardSign:number,large=false,hingeAtEnd=false)=>{
    const b=u-width/2, e=u+width/2, ht=y+height, t=large?.102:.067, moving:Piece[]=[];
    const side=hingeAtEnd?-1:1;
    const hinge=u-side*(width/2-.022);
    for(const j of [b-.038,e+.038]){
      span('jamb',a,n,j-.041,j+.041,y,ht+.055,.227,'aFrame');
      span('jamb-reveal',a,n,j-.021,j+.021,y,ht+.056,.233,'aTimber');
    }
    span('door-head',a,n,b,e,ht,ht+.069,.23,'aFrame');
    if(large)glazing(a,n,b,e,ht+.069,top,2);
    else if(top>ht+.069)wall(a,n,b-.077,e+.077,ht+.069,top,'limestone',false);
    const panel=span('solid-leaf',a,n,b+.009,e-.009,y+.012,ht-.009,t,large?'aTimber':'walnut',true,'wood');
    panel.shape='bevel';moving.push(panel);
    panelTrim(a,n,u,y,width,height,t,side,moving,false,large);
    for(const h of [.23,1.1,height-.29]){
      moving.push(span('hinge-plate',a,n,hinge-.016,hinge+.016,y+h-.05,y+h+.05,t+.026,'bronze'));
    }
    // Positive Y rotation sends +X into -Z, +Z into +X. Reverse if hung right.
    return entity(id,label,along(a,u,y+height*.49,n),'Daun kayu berlapis kenari dengan tarikan perunggu dan engsel tanam.',moving,
      {kind:'hinge',pivot:along(a,hinge,y,n),axis:'y',angle:(a==='x'?-1:1)*inwardSign*side*Math.PI*.5});
  };
  const glazedSlider=(id:string,label:string,a:Axis,n:number,u:number,y:number,width:number,height:number,travel:number)=>{
    const b=u-width/2,e=u+width/2,ht=y+height;
    const moving:Piece[]=[span('moving-glass',a,n,b+.007,e-.007,y+.013,ht-.007,.044,'glass',true,'glass')];
    for(const s of [b+.035,e-.035])moving.push(span('slider-stile',a,n,s-.032,s+.032,y+.014,ht-.014,.091,'aFrame'));
    for(const h of [y+.065,ht-.055])moving.push(span('slider-head',a,n,b+.066,e-.066,h-.045,h+.045,.092,'aFrame'));
    panelTrim(a,n,u,y,width,height,.067,-Math.sign(travel),moving,true);
    const lo=b+Math.min(0,travel),hi=e+Math.max(0,travel);
    span('slide-track',a,n,lo,hi,y+.004,y+.015,.153,'bronze');
    span('slide-head',a,n,lo,hi,ht,ht+.066,.14,'aFrame');
    return entity(id,label,along(a,u,y+height*.5,n),'Panel kaca geser dengan dua rel perunggu rata lantai.',moving,
      {kind:'slider',travel:along(a,travel,0,0)});
  };
  const bell=(id:string,label:string,x:number,z:number)=>{
    const parts=[box('bell-case',[x,1.34,z],[.185,.326,.06],'aIntercom'),
      box('bell-key',[x,1.285,z+.036],[.128,.111,.025],'aGold',false,undefined,'bevel')];
    for(let i=0;i<4;i++)parts.push(box('bell-grille',[x,1.39+i*.018,z+.031],[.106,.006,.009],'bronze'));
    entity(id,label,[x,1.34,z],'Bel dalam simulasi. Bunyi terdengar di foyer; tidak terhubung ke luar permainan.',parts,
      {kind:'appliance'},{effect:'bell',actions:['press','inspect']});
  };

  // Street and green line. Ground meshes are cut around the water, not laid
  // underneath it. Street ends are low stone planters rather than invisible walls.
  at(STREET);
  slab('street',-35,35,18.8,26,0,.18,'asphalt',true,'asphalt');
  // A continuous, non-walkable base beyond the kerbs, cut out below the
  // swimming basin. Four strips avoid a floating settlement in aerial mode.
  for(const [a,b,c,d] of [[-78,78,-76,-13],[-78,-16,-13,27],[16,78,-13,27],[-78,78,27,74]])
    slab('distant-lawn',a,b,c,d,-.079,.181,'grass',false,'grass');
  // Open the previously render-only western native villa lots, not the
  // distant backdrop. Turf now has real collision support at the street's
  // elevation. The existing verge/road/pavement own the intervening strip.
  at('EXT_LEGACY_WEST');
  slab('west-ground',-35,-16,-42,17,0,.18,'grass',true,'grass');
  slab('west-ground',-35,-16,27,70,0,.18,'grass',true,'grass');
  // A low masonry boundary marks the western native map edge, beyond the
  // actual road/footprint. Its foundation meets the original lower lawn;
  // adjacent wall/cap ends share an edge but never occupy the same volume.
  for(const [a,b,c,d] of [[-35.29,-35.01,-42.29,70.29],[-35.01,-16,-42.29,-42.01],[-35.01,-16,70.01,70.29]])
    slab('west-boundary',a,b,c,d,1.38,1.459,'aLime',true,'stone');
  for(const [a,b,c,d] of [[-35.33,-34.97,-42.33,70.33],[-34.97,-16,-42.33,-41.97],[-34.97,-16,69.97,70.33]])
    slab('west-boundary-cap',a,b,c,d,1.44,.06,'aStone',false,'stone');
  at(STREET);
  slab('verge',-35,35,17,18.8,.006,.126,'aStreet');
  slab('opposite-pavement',-35,35,24,27,.106,.17,'aStreet');
  for(const [lo,hi] of [[-32,-1.35],[1.35,4.7],[11.3,32]]){
    slab('kerb',lo,hi,18.59,18.82,.112,.21,'aKerb');
    slab('verge-islet',lo+.04,hi-.04,17.39,18.575,.085,.175,'grass',true,'grass');
  }
  for(const x of [-16,16]){
    const west=x<0;
    // Preserve the original planter and crown identities while relocating
    // the old west street terminator off the actual road. The planter sits
    // behind the opposite sidewalk, short of all four west-lot approaches.
    const planter=box('edge-planter',[west?-30.6:x,.64,west?27.68:20.5],[.65,1.34,7.3],'aLime',true,'stone');
    const crown=box('edge-crown',[west?-30.6:x,1.328,west?27.68:20.5],[.73,.072,7.38],'aStone');
    if(west){planter.rotation=[0,Math.PI/2,0];crown.rotation=[0,Math.PI/2,0];}
  }
  box('opposite-wall',[0,.94,24.27],[45,1.92,.432],'limestone',true,'stone');
  box('opposite-shadow',[0,1.92,24.27],[45,.044,.464],'aReveal');
  box('opposite-coping',[0,1.974,24.27],[45,.07,.5],'aLime');
  for(const x of [-12,-6,0,6,12]) box('opposite-buttress',[x,.945,24.02],[.43,1.93,.2],'aStone',true,'stone');
  const fence:Piece[]=[];
  for(const [lo,hi] of [[-16,-1],[1,5],[11,16]]){
    fence.push(span('garden-wall','x',17,lo,hi,-.065,1.834,.32,'aLime',true,'stone'));
    span('garden-coping','x',17,lo,hi,1.834,1.882,.355,'aStone');
    for(let i=1;i<(hi-lo)/1.45;i++) {
      const u=lo+1.45*i;
      span('vertical-joint','x',17,u-.005,u+.005,.08,1.828,.324,'aSand');
    }
    for(const y of [.48,.94,1.4])span('coursing','x',17,lo,hi,y-.004,y+.004,.324,'aSand');
  }
  // Thin screen over the western wall reprises the owner elevation's timber
  // strip while retaining a straight dry approach instead of a gate over water.
  shade('x',17.206,-11.8,-6.7,.095,1.805,.155,.086,.087);
  for(const x of [-1.12,1.12,4.87,11.13]){
    box('gate-post',[x,.93,17],[.23,1.89,.46],'aStone',true,'stone');
    box('gate-lid',[x,1.893,17],[.266,.04,.496],'bronze');
  }
  entity('EXT_STREET-03','Dinding taman',[2.4,1.26,17],'Batu kapur krem, sambungan tipis dan penutup batu sebagai pelindung hujan.',fence,{kind:'inspect'});
  for(const [u,width,dx,num] of [[0,2,-1.765,15],[8,6,4.935,41]]){
    const parts:Piece[]=[],n=16.69,t=1.77,b=u-width/2,e=u+width/2;
    parts.push(span('gate-panel','x',n,b+.012,e-.012,.046,t,.035,'glass',true,'glass'));
    for(let i=0;i<num;i++){
      const x=b+(i+.5)*width/num;
      parts.push(span('gate-slat','x',n+.042,x-.043,x+.043,.055,t,.052,i%5===1?'aTimber':'walnut'));
    }
    for(const h of [.059,t-.021])parts.push(span('gate-bar','x',n,b,e,h-.029,h+.029,.152,'aFrame'));
    for(const x of [b+.022,e-.022])parts.push(span('gate-rail','x',n,x-.022,x+.022,.087,t-.05,.14,'aFrame'));
    const grip=u===0?e-.133:b+.159;
    for(const s of [-1,1])parts.push(span('gate-grip','x',n+s*.09,grip-.019,grip+.019,.72,1.44,.067,'aGold'));
    span('gate-track','x',n,b+Math.min(dx,0),e+Math.max(0,dx),.002,.018,.149,'darkMetal');
    entity(u===0?'EXT_STREET-01':'EXT_STREET-02',u===0?'Gerbang pejalan kaki':'Gerbang mobil',[u,1.24,n],
      'Kisi kayu vertikal di depan panel kaca pengaman. Gerbang bergerak menyamping.',parts,{kind:'slider',travel:[dx,0,0],initial:u===0?0:1},
      {effect:'gate',range:u===0?2.9:3.4});
  }
  bell('EXT_STREET-05','Interkom',1.39,17.195);
  const post=[box('street-base',[-2.9,.32,18.03],[.27,.58,.27],'aRoofEdge',true,'metal'),
    box('street-pole',[-2.9,2.38,18.03],[.104,4.35,.104],'bronze',true,'metal'),
    box('street-hood',[-2.9,4.57,18.26],[.27,.089,.67],'darkMetal'),
    box('street-diffuser',[-2.9,4.51,18.34],[.206,.049,.34],'aSignal')];
  entity('EXT_STREET-04','Lampu jalan',[-2.9,1.4,18.03],'Lampu jalan umum dengan pelindung silau; bukan bagian dari sakelar rumah.',post,{kind:'inspect'});

  at(GARDEN);
  for(const x of [-16,16]){
    span('perimeter','z',x,-13.14,16.56,-.1,2.42,.26,'limestone',true,'stone');
    span('parapet-cap','z',x,-13.14,16.56,2.42,2.492,.316,'aStone');
    for(let i=-12;i<=16;i+=3.5)box('fence-pier',[x,1.18,i],[.388,2.458,.32],'aLime',true,'stone');
  }
  span('rear-wall','x',-13,-15.9,15.9,-.12,2.42,.26,'limestone',true,'stone');
  span('rear-cap','x',-13,-15.9,15.9,2.42,2.492,.313,'aStone');
  // Split turf leaves a real void for diving.
  const originalBasin=[-11,-1.8,10,14.3] as const;
  for(const [x1,x2,z1,z2] of [[-16,16,-13,10],[-16,-11,10,14.3],[-1.8,16,10,14.3],[-16,16,14.3,17]])
    trimGroundFaces(slab('grass',x1,x2,z1,z2,-.028,.17,'grass',false,'grass'),originalBasin);
  // Match the exact finished room/garage slab edges, not an approximate
  // building footprint: the overlap was only 1mm above the interior floors.
  for(const [x1,x2,z1,z2] of [[-14,14,-10,-8.1],[-14,-12.1,-8.1,8],[12.1,14,-8.1,16],[4,12.1,8.09,17]])
    slab('perimeter-walk',x1,x2,z1,z2,.001,.135,'paver');
  for(let i=0;i<9;i++){
    const z=8.04+i*.967;
    slab('approach',-1.202,1.202,z,z+.847,.012,.08,i%3===0?'aStone':'travertine');
  }
  slab('entry-pad',-3.99,3.99,6.78,8.02,.003,.17,'travertine');
  slab('gate-pad',-1.31,1.31,16.72,17,.004,.12,'aStone');
  slab('cross-walk',-4,4,8.02,9.6,-.009,.14,'paver');
  slab('door-mat',-.81,.81,6.985,7.675,.017,.013,'aMatte',false);

  at(POOL);
  // Deck is continuous but the central plunge volume is truly open.
  for(const [a,b,c,d] of [[-14,-1.45,8,10],[-14,-11,10,14.3],[-1.8,-1.45,10,14.3],[-14,-1.45,14.3,16]]){
    // Tile/coping alone own the vertical water-facing surface. The north
    // deck also met the indoor living slab at the same height; only remove
    // its covered 10cm surface strip, retaining the original support AABB.
    trimGroundFaces(slab('timber-deck',a,b,c,d,0,.17,'aDeck',true,'wood'),originalBasin,c===8?[[-12.1,-4,8,8.1]]:[]);
  }
  for(const [a,b,c,d] of [[-11.29,-1.51,9.71,10],[-11.29,-11,10,14.3],[-1.8,-1.51,10,14.3],[-11.29,-1.51,14.3,14.59]]){
    slab('pool-lip',a,b,c,d,.024,.083,'aLime',false);
    slab('pool-wall',a,b,c,d,-.059,1.443,'tile',false,'tile');
  }
  slab('pool-bed',-11,-1.8,10,14.3,-1.5,.17,'tile',false,'tile');
  for(let i=0;i<7;i++){
    const x=-1.8-.265*i, y=-.193-i*.186;
    slab('submerged-step',x-.265,x,11.21,13.09,y,1.5+y,'tile',false,'tile');
    slab('pool-nosing',x-.265,x-.227,11.21,13.09,y+.007,.027,'aLime',false);
  }
  for(const z of [11.16,13.14]){
    box('pool-post',[-1.597,.375,z],[.042,.716,.042],'bronze');
    box('pool-post',[-2.61,-.378,z],[.042,1.658,.042],'bronze');
    box('pool-grab',[-2.103,.594,z],[1.076,.052,.052],'bronze').rotation=[0,0,.26];
  }

  // Slabs are split by use and finish. No false upper landing over the foyer.
  at(LIV);slab('travertine',-12.1,-4,0,8.1,0,.236,'travertine');
  at(FOY);slab('threshold',-4,4,-2,6.8,0,.235,'travertine');
  at(DIN);slab('travertine',-12.1,-4,-8.1,0,0,.23,'travertine');
  at(KIT);slab('kitchen',-4,4,-8.1,-2,0,.231,'travertine');
  at(SER);slab('service',4,12.1,-8.1,0,0,.23,'travertine');
  at(CAR);slab('garage',4,12.1,0,8.09,0,.229,'aSand');
  for(const [id,x1,x2,z1,z2,m] of [
    [LOU,-12.1,-4,-8.08,0,'aOak'],[OFF,-4,4,-8.08,-2.5,'aOak'],
    [CLO,4,8,-8.08,-2.5,'aOak'], [BAT,8,12.1,-8.08,0,'travertine'],
    [HALL,-4,8,-2.5,0,'aOak'],[BED,4,12.1,0,8.15,'aOak'],
    [HALL,4,12.1,8.15,10,'aDeck']
  ] as const){
    at(id);
    slab('upper-slab',x1,x2,z1,z2,F-.044,.225,'aLime');
    slab('wear-layer',x1,x2,z1,z2,F,.044,m,true,m==='travertine'?'stone':'wood');
    slab('soffit',x1,x2,z1,z2,G+.011,.011,z1>=8?'aEave':'aCeiling',false);
  }
  at(LIV);slab('upper-ceiling',-12.1,-4,-8.12,8.11,H+.18,.18,'aCeiling');
  at(FOY);slab('upper-ceiling',-4,4,-8.12,6.91,H+.18,.18,'aCeiling');
  at(BED);slab('upper-ceiling',4,12.1,-8.12,8.11,H+.18,.18,'aCeiling');

  // Living volume and garden doors. The front glazing runs two storeys,
  // divided by the same limestone courses as the upper bedroom wing.
  at(LIV);
  wall('z',-12,0,6.54,0,H);
  glazing('z',-12,6.54,7.61,0,3.27,1);
  glazing('z',-12,6.54,7.61,3.85,7.07,1);
  wall('z',-12,6.54,7.61,3.27,3.85);
  wall('z',-12,6.54,7.61,7.07,H);
  wall('z',-12,7.61,8.1,0,H);
  wall('x',8,-11.9,-11.41,0,H,'aLime');
  wall('x',8,-4.69,-4.1,0,H,'aLime');
  wall('x',8,-11.41,-4.69,3.12,3.95,'aLime',false);
  wall('x',8,-11.41,-4.69,7.01,H,'aLime',false);
  glazing('x',8,-11.41,-8,0,3.12,2);
  glazedSlider('GF_LIVING-08','Pintu teras kolam','x',8.084,-6.7,0,2.6,3.054,-2.359);
  glazing('x',8,-5.4,-4.69,0,3.12,1);
  glazing('x',8,-11.41,-4.69,3.95,7.01,4);
  shade('x',8.194,-10.72,-6.84,4.01,6.97,.136,.068,.177);
  box('floating-sill',[-8.035,3.707,8.206],[8.197,.52,.414],'aLime');
  box('shadow-joint',[-8.035,3.423,8.209],[8.185,.052,.417],'aRoofEdge');
  box('timber-lip',[-8.035,3.358,8.169],[8.104,.081,.453],'aEave');
  box('corner-wrap',[-12.213,3.707,4.223],[.23,.52,8.382],'aLime');
  box('corner-joint',[-12.212,3.423,4.223],[.231,.052,8.39],'aRoofEdge');
  // Offset jambs leave a clear portal from foyer to living.
  wall('z',-4,0,3,0,H);
  wall('z',-4,5.8,8.11,0,H);
  wall('z',-4,3,5.8,3.15,H,'aLime',false);
  span('portal-lining','z',-4,2.982,5.818,3.108,3.15,.254,'aTimber');
  for(const z of [3,5.8])box('portal-jamb',[-4,1.557,z],[.251,3.108,.069],'aTimber');

  at(DIN);
  wall('z',-12,-8.1,-7.42,0,G);
  glazing('z',-12,-7.42,-5.15,0,3.12,2);
  glazedSlider('EXT_GARDEN-10','Pintu ruang makan','z',-12.084,-4,0,2.3,3.054,2.059);
  glazing('z',-12,-2.85,-.4,0,3.12,2);
  wall('z',-12,-7.42,-.4,3.12,G,'aLime',false);
  wall('z',-12,-.4,0,0,G);
  wall('x',-8,-11.9,-11.21,0,G);
  glazing('x',-8,-11.21,-4.49,0,3.18,4);
  wall('x',-8,-11.21,-4.49,3.18,G,'aLime',false);
  wall('x',-8,-4.49,-3,0,G);
  at(KIT);
  wall('x',-8,-3,4,0,G);
  wall('z',4,-8,-2.15,0,G);

  at(FOY);
  doorway('GF_FOYER-01','Pintu utama','x',6.8,0,0,1.8,2.88,3.29,-1,true);
  for(const s of [-1,1]){
    const a=s<0?-3.88:.98,b=s<0?-.98:3.88;
    if(s<0)vent('GF_FOYER-08','Jendela foyer',6.8,a,b,0,3.29,true);
    else glazing('x',6.8,a,b,0,3.29,2);
    shade('x',6.978,s<0?-3.78:2.14,s<0?-2.14:3.78,.078,3.252,.117,.058,.158);
  }
  wall('x',6.8,-3.92,3.92,3.29,3.94,'aLime',false);
  glazing('x',6.8,-3.92,3.92,3.94,7.09,5);
  wall('x',6.8,-3.92,3.92,7.09,H,'aLime',false);
  for(const [a,b] of [[-3.79,-1.887],[1.887,3.79]])shade('x',6.99,a,b,3.984,7.025,.124,.065);
  box('eyebrow',[0,3.432,7.223],[7.81,.144,.793],'aEave');
  box('eyebrow-fascia',[0,3.526,7.614],[7.818,.16,.092],'aRoofEdge');
  box('bell-pier',[1.115,1.619,6.903],[.257,3.238,.244],'aTimber',true,'wood');
  bell('GF_FOYER-09','Bel pintu',1.112,7.059);

  // Service passage / guest WC / garage. Exterior service exit prevents
  // dead-end circulation; no disguised solid wall across the utility route.
  at(SER);
  wall('z',4,-2.15,-2.018,0,G);
  doorway('GF_SERVICE-01','Pintu servis','z',4,-1.3,0,1.28,2.42,G,1,false,true);
  wall('z',4,-.582,0,0,G);
  wall('z',4,0,8.11,0,G);
  wall('x',-8,4,11.9,0,G);
  wall('z',7,-7.92,-3,0,G);
  wall('x',-3,4.09,4.832,0,G);
  doorway('GF_SERVICE-01.wc','Toilet tamu','x',-3,5.5,0,1.18,2.33,G,-1);
  wall('x',-3,6.168,7.09,0,G);
  wall('z',12,-8.1,-6.41,0,G);
  glazing('z',12,-6.41,-3.8,1.31,2.93,2);
  wall('z',12,-6.41,-3.8,0,1.31);
  wall('z',12,-6.41,-3.8,2.93,G,'limestone',false);
  wall('z',12,-3.8,-1.993,0,G);
  doorway('EXT_GARDEN-10.utility','Pintu taman samping','z',12,-1.3,0,1.23,2.4,G,1);
  wall('z',12,-.607,0,0,G);
  wall('x',0,4.1,5.308,0,G);
  doorway('GF_SERVICE-01.garage','Pintu garasi dalam','x',0,6,0,1.23,2.42,G,1);
  wall('x',0,6.692,11.9,0,G);
  at(CAR);
  slotWall(12,0,8.12,0,G,[[1.08,6.74,2.48,3.21,4]]);
  wall('x',8,4.1,4.8,0,G,'aLime');
  wall('x',8,11.2,11.9,0,G,'aLime');
  wall('x',8,4.8,11.2,2.741,G,'aLime',false);
  const garage=[box('sectional-door',[8,1.375,8],[6.372,2.69,.087],'walnut',true,'wood')];
  for(let i=0;i<8;i++){
    const x=5.22+i*.795;
    for(const s of [-1,1]){
      garage.push(box('raised-panel',[x,1.374,8+s*.049],[.751,2.573,.025],i%3?'walnut':'aTimber',false,undefined,'bevel'));
      for(const h of [.878,1.796])garage.push(box('panel-line',[x,h,8+s*.063],[.753,.012,.01],'aFrame'));
    }
  }
  entity('EXT_CARPORT-01','Pintu garasi',[8,1.5,8],'Panel kayu berengsel atas. Pintu terangkat masuk ke bawah langit-langit garasi.',garage,
    {kind:'hinge',axis:'x',angle:Math.PI/2,pivot:[8,2.725,7.919]},{effect:'garage',range:3.1});
  for(const x of [4.35,11.65]){
    box('column',[x,1.691,15.65],[.42,3.383,.46],'aLime',true,'stone');
    box('base',[x,.11,15.65],[.462,.22,.503],'aStone',true,'stone');
    box('column-head',[x,3.267,15.65],[.446,.098,.49],'aFrame');
  }
  slab('carport-eaves',3.667,12.745,8.19,16.49,3.45,.122,'aEave',false);
  slab('carport-roof',3.593,12.808,8.15,16.558,3.637,.187,'aRoofEdge');
  slab('carport-membrane',3.692,12.709,10.007,16.462,3.686,.049,'aStone',false);
  for(const x of [3.63,12.775])span('rain-channel','z',x,8.221,16.54,3.632,3.73,.094,'aFrame');
  span('rain-channel','x',16.53,3.597,12.818,3.636,3.732,.105,'aFrame');

  at(LOU);
  slotWall(-12,-8.1,0,F,H,[[-7.39,-6.649,4.25,7,1],[-1.19,-.515,4.25,7,1]]);
  wall('x',-8,-11.9,-11.29,F,H);
  glazing('x',-8,-11.29,-9.51,F,7.02,1);
  vent('L2_LOUNGE-04','Jendela ruang keluarga',-8,-9.51,-6.45,F,7.02);
  glazing('x',-8,-6.45,-4.67,F,7.02,1);
  wall('x',-8,-11.29,-4.67,7.02,H,'aLime',false);
  wall('x',-8,-4.67,-4,F,H);
  wall('z',-4,-8,-2.5,F,H);
  at(OFF);
  wall('x',-8,-4,-3.49,F,H);
  glazing('x',-8,-3.49,-1.54,F,7.02,1);
  vent('L2_OFFICE-08','Jendela ruang kerja',-8,-1.54,1.635,F,7.02,true);
  glazing('x',-8,1.635,3.58,F,7.02,1);
  wall('x',-8,-3.49,3.58,7.02,H,'aLime',false);
  wall('x',-8,3.58,4,F,H);
  wall('z',4,-8,-2.5,F,H);
  wall('x',-2.5,-4,-.718,F,H);
  doorway('L2_OFFICE-portal','Pintu ruang kerja','x',-2.5,0,F,1.28,2.47,H,-1);
  wall('x',-2.5,.718,4,F,H);

  at(CLO);
  wall('x',-8,4,8,F,H);
  wall('x',-2.5,4,5.302,F,H);
  doorway('L2_MASTER-07','Pintu ruang busana','x',-2.5,6,F,1.24,2.43,H,-1);
  wall('x',-2.5,6.698,8,F,H);
  at(BAT);
  wall('x',-8,8,9,F,H);
  wall('x',-8,9,11,F,6.3);
  glazing('x',-8,9,11,6.3,7.18,2);
  wall('x',-8,9,11,7.18,H,'aLime',false);
  wall('x',-8,11,11.9,F,H);
  slotWall(12,-8.1,0,F,H,[[-7.18,-6.39,5.46,7.036,1],[-1.685,-.881,5.59,7.036,1]]);
  wall('z',8,-7.98,-1.998,F,H);
  doorway('L2_BATH-01','Pintu kamar mandi','z',8,-1.3,F,1.24,2.415,H,1);
  wall('z',8,-.602,0,F,H);
  at(BED);
  wall('x',0,4.1,4.782,F,H);
  doorway('L2_MASTER-portal','Pintu kamar utama','x',0,5.5,F,1.28,2.45,H,1);
  wall('x',0,6.218,11.9,F,H);
  wall('z',4,0,8.1,F,H);
  slotWall(12,0,8.1,F,H,[[.218,.628,4.361,6.993,1],[7.601,7.897,4.361,6.993,1]]);
  wall('x',8,4.09,4.64,F,H,'aLime');
  glazing('x',8,4.64,6.1,F,7.02,1);
  glazing('x',8,8.5,11.33,F,7.02,2);
  wall('x',8,11.33,11.92,F,H,'aLime');
  wall('x',8,4.64,11.33,7.02,H,'aLime',false);
  glazedSlider('L2_MASTER-05','Pintu kaca balkon','x',8.084,7.3,F,2.4,3.104,2.159);

  // A straight floating flight keeps the reference stair visible from the
  // threshold. Collision follows the continuous metre ramp in world.stairs.
  at(FOY);
  const rise=F/22, run=.27, slope=Math.atan2(rise,run), diag=Math.hypot(5.94,F);
  const handrail:Piece[]=[];
  for(let i=0;i<22;i++){
    const y=rise*(i+1),z=5.94-(i+.5)*run;
    box('teak-tread',[2.4,y-.054,z],[1.811,.108,.309],'aEave',false,'wood','bevel');
    box('nosing',[2.4,y-.012,z+.144],[1.785,.021,.022],'aTimber');
    box('shoe',[2.4,y-.12,z],[1.413,.031,.2],'aFrame');
    if(i%2===1)for(const x of [1.521,3.279]){
      box('baluster-base',[x,y+.047,z],[.091,.144,.076],'bronze');
      box('pin',[x,y+.042,z],[.107,.032,.032],'aGold');
    }
  }
  // The built-in planter keeps pedestrians away from the low soffit while
  // leaving daylight between the steel stringers. A2 supplies the live plants.
  slab('planter-base',1.61,3.22,.56,4.77,.254,.254,'aSand',true);
  for(const [a,b,c,d] of [[1.61,1.68,.56,4.77],[3.15,3.22,.56,4.77],[1.68,3.15,.56,.63],[1.68,3.15,4.70,4.77]])
    slab('planter-rim',a,b,c,d,.318,.107,'aLime',true);
  for(const x of [1.79,3.01])box('stringer',[x,F/2-.147,2.97],[.108,.198,diag],'aFrame').rotation=[slope,0,0];
  for(const x of [1.509,3.291]){
    const n=x<2.4?19:22, length=n*run;
    for(let i=0;i<4;i++){
      const z1=i*length/4+.006,z2=(i+1)*length/4-.006, h0=F-z1*rise/run,h1=F-z2*rise/run;
      const cy=(h0+h1)/2+.527;
      const pane=box('sloping-glass',[x,cy,(z1+z2)/2],[.027,h0-h1+1.033,z2-z1],'glass',true,'glass','mesh');
      const d=(z2-z1)*.5,r=.0135,lo=h1-cy+.012,hi=h0-cy+.012;
      pane.vertices=[[-r,hi,-d],[r,hi,-d],[r,hi+1.033,-d],[-r,hi+1.033,-d],
        [-r,lo,d],[r,lo,d],[r,lo+1.033,d],[-r,lo+1.033,d]];
      pane.faces=[[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2]];
      handrail.push(pane);
    }
    const top=box('handrail',[x,F-n*rise/2+1.058,length/2],[.063,.05,Math.hypot(length,n*rise)+.064],'aEave',false,'wood','bevel');
    top.rotation=[slope,0,0]; handrail.push(top);
    box('newel',[x,F-n*rise+.578,length],[.065,1.016,.061],'aEave',true,'wood');
  }
  entity('GF_FOYER-10','Pegangan tangga',[1.509,2.194,4.184],'Kayu jati pada kaca berlapis; tangga mengarah ke galeri lantai dua.',handrail,{kind:'inspect'});
  function guard(a:Axis,n:number,lo:number,hi:number){
    const parts:Piece[]=[],steps=Math.max(1,Math.round((hi-lo)/1.385));
    for(let i=0;i<steps;i++){
      const u1=lo+(hi-lo)*i/steps+.008,u2=lo+(hi-lo)*(i+1)/steps-.008;
      parts.push(span('guard-glass',a,n,u1,u2,F+.012,F+1.086,.031,'glass',true,'glass'));
      for(const u of [u1+.121,u2-.121])span('glass-clamp',a,n,u-.026,u+.026,F,F+.176,.091,'bronze');
    }
    parts.push(span('guard-rail',a,n,lo,hi,F+1.073,F+1.123,.061,'bronze'));
    span('rail-base',a,n,lo,hi,F,F+.043,.072,'aFrame');
    return parts;
  }
  at(HALL);
  const rails=[...guard('x',9.928,4.087,12.014),...guard('z',4.087,8.12,9.918),...guard('z',12.014,8.12,9.918)];
  entity('L2_HALL_BALCONY-04','Pagar balkon',[7.22,F+1,9.928],'Panel kaca dengan penjepit perunggu. Dari sini terlihat kolam dan taman depan.',rails,{kind:'inspect'});
  const mezz=[...guard('x',-.048,-11.9,1.508),...guard('x',-.048,3.289,4.006)];
  entity('L2_HALL_BALCONY-04.inside','Pagar galeri',[-1,F+1,-.048],'Tepi galeri terbuka ke foyer dan ruang tamu dua lantai.',mezz,{kind:'inspect'});
  span('balcony-lip','x',10.01,3.99,12.175,F-.31,F+.026,.087,'aLime');
  for(const x of [4.01,12.117])span('balcony-edge','z',x,8.01,10.034,F-.307,F+.018,.085,'aLime');
  // Compound roof: two high hips with a low transverse ridge and genuine
  // eaves. Faces wind outwards in WebGL and in the right-handed Blender basis.
  const hip=(cx:number,cz:number,w:number,d:number,bottom:number,height:number,ridge:number,across=false)=>{
    const hw=w/2,hd=d/2,ry=height/2;
    const skins=box('hip-roof',[cx,bottom+ry,cz],[w,height,d],'roof',false,undefined,'mesh');
    skins.vertices=[[-hw,-ry,-hd],[hw,-ry,-hd],[hw,-ry,hd],[-hw,-ry,hd],
      across?[-ridge,ry,0]:[0,ry,-ridge],across?[ridge,ry,0]:[0,ry,ridge]];
    skins.faces=across?[[0,4,5,1],[1,5,2],[2,5,4,3],[3,4,0],[0,1,2,3]]:
      [[0,4,1],[1,4,5,2],[2,5,3],[3,5,4,0],[0,1,2,3]];
    // Evaluated Blender BMesh is the high-detail surface. The six-corner,
    // five-face solid is retained solely as the fast 2D fallback LOD.
    skins.lod={vertices:skins.vertices,faces:skins.faces};
    const profile=across?hips.central:hips.wing;
    skins.vertices=profile.vertices;skins.faces=profile.faces;
    slab('flashing',cx-hw-.025,cx+hw+.025,cz-hd-.025,cz+hd+.025,bottom+.026,.062,'aFlashing',false);
    slab('fascia',cx-hw+.019,cx+hw-.019,cz-hd+.019,cz+hd-.019,bottom-.036,.144,'aRoofEdge',false);
    slab('teak-soffit',cx-hw+.072,cx+hw-.072,cz-hd+.072,cz+hd-.072,bottom-.18,.107,'aEave',false);
    box('ridge-cap',[cx,bottom+height,cz],across?[ridge*2+.11,.092,.176]:[.176,.092,ridge*2+.11],'aFlashing',false,undefined,'bevel');
    // Edge bands on all four hips, made as slim manifold prisms.
    for(let j=0;j<4;j++){
      const v=skins.lod.vertices[j],u=skins.lod.vertices[across?(j===0||j===3?4:5):(j<2?4:5)];
      const dx=u[0]-v[0],dz=u[2]-v[2],len=Math.hypot(dx,dz),sx=-dz/len*.053,sz=dx/len*.053;
      const c=box('hip-cap',[cx+(v[0]+u[0])*.5,bottom+ry+.018,cz+(v[2]+u[2])*.5],[Math.abs(dx)+.11,height+.082,Math.abs(dz)+.11],'aFlashing',false,undefined,'mesh');
      c.vertices=[];
      for(const sign of [-1,1])for(const [s,y] of [[-1,-.035],[1,-.035],[1,.035],[-1,.035]])
        c.vertices.push([dx*.5*sign+s*sx,ry*sign+y,dz*.5*sign+s*sz]);
      c.faces=[[0,1,2,3],[4,7,6,5],[0,3,7,4],[1,5,6,2],[0,4,5,1],[3,2,6,7]];
    }
  };
  at(LOU);hip(-8.088,.032,10.625,18.903,7.88,1.94,4.139);
  at(BED);hip(8.088,.032,10.625,18.903,7.88,1.94,4.139);
  at(FOY);hip(0,-.671,15.311,16.78,7.724,1.684,5.62,true);
  // Deep reveals, horizontal bands and timber screens at the side galleries
  // make the two pavilion heights legible on the perimeter walk.
  for(const x of [-12.182,12.182]){
    const s=Math.sign(x);
    span('side-belt','z',x,-8.13,x>0?8.08:.031,3.49,3.946,.201,'aLime');
    span('side-bead','z',x,-8.132,x>0?8.08:.031,3.438,3.487,.212,'aFrame');
    for(const z of [-5.929,-3.426,-.152,3.346,6.927])
      box('stone-bond',[x-.08*s,5.647,z],[.021,3.28,.009],'aSand');
    for(const y of [4.521,5.178,5.835,6.492])
      span('saw-line','z',x-.081*s,x>0?.742:.39,x>0?7.49:6.467,y-.004,y+.004,.011,'aSand');
  }
  shade('z',-12.27,-.334,.281,.16,7.173,.12,.067,.196);
  shade('z',12.27,-.404,.091,.16,7.173,.123,.067,.196);
  // Stone risers bridge thick soffits and wall caps. Shadow beads align timber.
  for(const [x1,x2,z] of [[-12.112,-4,8.12],[-4,4,6.915],[4,12.112,8.12]]){
    slab('attic',x1,x2,-8.124,z,7.623,.166,'aLime',false);
    span('cornice','x',z,x1,x2,7.241,7.417,.193,'aLime');
    span('reveal','x',z+.011,x1,x2,7.417,7.499,.191,'aFrame');
  }
  for(const x of [-12.128,12.128]){
    span('cornice','z',x,-8.162,8.149,7.252,7.422,.163,'aLime');
    span('reveal','z',x,-8.162,8.149,7.422,7.507,.133,'aFrame');
    box('downpipe',[x*1.011,3.693,-7.822],[.119,7.381,.144],'aFrame',true,'metal');
    for(const h of [.47,2.54,4.61,6.68])box('pipe-band',[x*1.011,h,-7.822],[.146,.052,.168],'bronze');
  }
}
