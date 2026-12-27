import type { V3 } from '../../contract.ts';
import type { HomeKit } from './kit.ts';
import { buildUpperAccess, UPPER_FLOOR, UPPER_CORRIDOR, UPPER_ENTRY, UPPER_PORTAL_WIDTH } from './upper-access.ts';

/** Six distinct upper-level compositions on the verified ground plans. All
 * dimensions are metres, local +Z facing the road. These enclosed, furnished
 * architectural volumes are visible from every elevation; the ground rooms
 * retain their established doors and circulation. Real side stairs, landings
 * and connected room thresholds make the full upper level walkable. */
type Bay = readonly [
  left:number, right:number, back:number, front:number, height:number,
  stone:string, screen:string, screenSide:-1|1, balcony:boolean
];
export const PREMIUM_VILLA_BAYS: Readonly<Record<string, readonly Bay[]>> = {
  '01': [
    [-5.63,-1.94,-8.20,1.36,2.83,'aStone','aTimber',-1,true],
    [-1.78,1.67,-8.68,-.52,3.10,'aLime','aEave',1,false],
    [1.84,5.62,-7.87,.76,2.92,'aStone','bronze',1,true]
  ],
  '02': [
    [-5.58,-2.57,-8.75,1.48,3.02,'aLime','aTimber',1,true],
    [-2.41,2.41,-8.82,-3.65,2.77,'aStone','bronze',-1,false],
    [2.57,5.59,-7.95,.77,2.87,'aLime','aEave',-1,true]
  ],
  '03': [
    [-5.39,-1.58,-8.60,.48,2.81,'aLime','aEave',-1,true],
    [-1.42,1.79,-7.92,-.82,3.13,'aStone','bronze',1,false],
    [1.95,5.37,-8.69,-.06,2.96,'travertine','aTimber',-1,true]
  ],
  '04': [
    [-5.57,-.99,-8.72,-.43,2.94,'travertine','bronze',1,false],
    [-.83,2.12,-8.15,1.46,3.07,'aLime','aTimber',-1,true],
    [2.29,5.58,-7.41,.71,2.76,'aStone','aEave',-1,true]
  ],
  '05': [
    [-5.62,-2.58,-8.39,.86,2.79,'aStone','bronze',-1,true],
    [-2.42,2.42,-8.78,-3.72,3.05,'aLime','aTimber',1,false],
    [2.58,5.60,-8.79,1.55,2.93,'travertine','aTimber',1,true]
  ],
  '06': [
    [-5.38,-2.13,-7.71,-.71,3.05,'aStone','aEave',1,false],
    [-1.97,1.18,-8.71,.45,2.83,'aLime','bronze',-1,true],
    [1.35,5.38,-8.01,-.18,3.15,'aLime','aTimber',1,true]
  ],
};

export function buildPremiumUpper(k:HomeKit, id:string, type:'A'|'B'|'C'):void {
  const bays=PREMIUM_VILLA_BAYS[id];
  const floor=UPPER_FLOOR;
  const base=type==='A'?3.51:type==='B'?3.39:3.38;
  const palette=['linen','white','aOak'];
  for(const [i,bay] of bays.entries()){
    const [l,r,b,f,h,stone,screen,screenSide,balcony]=bay;
    const stem='upper-'+(i+1)+'-';
    const cx=(l+r)/2,cz=(b+f)/2,w=r-l,d=f-b,top=floor+h;
    const roomKind=(Number(id)+i)%3;
    const roomLabel=['Ruang kerja atas','Lounge keluarga atas','Suite tidur atas'][roomKind];
    const zone=k.zone('upper_room_'+(i+1),roomLabel,l+.20,r-.20,b+.20,f-.20,[cx+.18,floor,UPPER_CORRIDOR],floor,top);
    const box=(name:string,p:V3,s:V3,m:string,collider=false,surface?:string)=>
      k.box(stem+name,zone,p,s,m,collider,surface);

    // Thick floor deck, deeper than the original flat roof and joined to it.
    // Each bay has a different height/offset; no thin applique facade.
    box('shell-deck',[cx,(base+floor)/2,cz],[w,floor-base,d],stone,true,'stone');
    box('shell-roof',[cx,top+.095,cz],[w+.47,.19,d+.53],'aRoofEdge',true);
    box('shell-soffit',[cx,top-.025,cz],[w+.43,.05,d+.49],'aEave');
    box('shell-coping',[cx,top+.215,cz],[w+.12,.055,d+.13],'aRoofEdge');
    k.roofDrain(stem+'rear-drain',zone,[cx,top+.065,b-.29],w+.30,'x',-1,floor+.03,'aRoofEdge',screenSide);

    // Four true masonry elevations, with actual cut-outs and recessed glass.
    // Wall returns are full thickness; frame trims do not occupy apertures.
    type Axis='x'|'z';
    type Portal={center:number;width:number;door?:string;sliding?:boolean};
    function elevation(name:string,axis:Axis,normal:number,lo:number,hi:number,out:1|-1,front:boolean,portal?:Portal){
      const pos=(u:number,y:number,n=normal):V3=>axis==='x'?[u,y,n]:[n,y,u];
      const dim=(run:number,hh:number,depth:number):V3=>axis==='x'?[run,hh,depth]:[depth,hh,run];
      const span=(name:string,a:number,z:number,y1:number,y2:number,m:string,depth:number,offset=0,solid=false)=>
        box(name,pos((a+z)/2,(y1+y2)/2,normal+offset),dim(z-a,y2-y1,depth),m,solid);
      const masonry=(a:number,z:number,y1:number,y2:number)=>{
        if(z-a>.001&&y2-y1>.001)span('shell-'+name+'-masonry',a,z,y1,y2,stone,.20,0,true);
      };
      const length=hi-lo;
      const windowHeight=front?h-.48:Math.min(1.75,h-.85);
      const bottom=front?floor+.17:floor+.63;
      const highest=bottom+windowHeight;
      // Asymmetric full-height picture window at front. Side/rear receive
      // privacy-sized windows or wide glazing on the long elevations.
      // A real full-height door aperture and window occupy separate wall
      // spans on the stair-facing and inter-room elevations.
      const portalLo=portal?portal.center-portal.width/2:0;
      const portalHi=portal?portal.center+portal.width/2:0;
      const windowSpan=portal?([[lo,portalLo],[portalHi,hi]].sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))[0]):[lo,hi];
      const spanW=windowSpan[1]-windowSpan[0];
      const left=front&&!portal?lo+(screenSide<0?.76:.27):windowSpan[0]+Math.max(.18,spanW*.16);
      const right=front&&!portal?hi-(screenSide>0?.76:.27):windowSpan[1]-Math.max(.18,spanW*.16);
      const openings=[{a:left,b:right,low:bottom,high:highest,kind:'window'}];
      if(portal)openings.push({a:portalLo,b:portalHi,low:floor,high:floor+2.28,kind:'door'});
      openings.sort((a,b)=>a.a-b.a);
      let cursor=lo;
      for(const opening of openings){
        masonry(cursor,opening.a,floor,top);
        masonry(opening.a,opening.b,floor,opening.low);
        masonry(opening.a,opening.b,opening.high,top);
        cursor=opening.b;
      }
      masonry(cursor,hi,floor,top);
      span('shell-'+name+'-glass',left,right,bottom,highest,'glass',.058,-out*.035,true);
      k.windowDetails(stem+name+'-window',zone,pos((left+right)/2,(bottom+highest)/2),right-left,windowHeight,axis,out,.20,'aFrame','aStone',front?2:Math.min(3,Math.floor((right-left)/1.65)));
      if(portal){
        // Door leaf stays physically interactive; opposing bay opening is a
        // lined, open arch rather than a second overlapping door.
        for(const x of [portalLo+.025,portalHi-.025])
          box('portal-jamb-'+name,pos(x,floor+1.14),dim(.05,2.28,.23),'aFrame');
        box('portal-head-'+name,pos(portal.center,floor+2.25),dim(portal.width,.06,.23),'aFrame');
        if(portal.sliding){
          // Real enclosed glazed leaf runs on an interior track, parallel to
          // the fixed picture pane, and leaves a full 1.25 m usable opening.
          const p=pos(portal.center,floor+1.14,normal-.135),ww=portal.width-.016;
          const glass=box('shell-balcony-door-leaf',p,dim(ww-.024,2.22,.055),'glass',true);
          const parts=[glass];
          for(const offset of [-ww/2+.023,ww/2-.023])
            parts.push(box('balcony-door-stile',pos(portal.center+offset,floor+1.14,normal-.135),dim(.045,2.25,.082),'aFrame'));
          for(const y of [floor+.041,floor+2.239])
            parts.push(box('balcony-door-rail',pos(portal.center,y,normal-.135),dim(ww-.09,.046,.075),'aFrame'));
          parts.push(box('balcony-door-handle',pos(portal.center+ww/2-.13,floor+1.02,normal-.082),dim(.035,.20,.055),'bronze'));
          box('balcony-slider-track',pos(portal.center-portal.width/2,floor+.022,normal-.145),dim(portal.width*2+.04,.032,.087),'aFrame');
          k.bind(stem+'balcony-slider',zone,'slider','Pintu geser balkon',p,parts,{travel:[-portal.width-.028,0,0],effect:'door'});
        }else if(portal.door)k.door(portal.door,zone,pos(portal.center,floor+1.14),portal.width,2.28,axis);
      }
      // Seams remain only on actual opaque partitions, never across an opening.
      const opaque:number[][]=[];
      let c=lo;
      for(const opening of openings){if(opening.a-c>.045)opaque.push([c,opening.a]);c=opening.b;}
      if(hi-c>.045)opaque.push([c,hi]);
      for(const y of [floor+.56,floor+1.30,floor+2.05].filter(y=>y<top-.12))
        for(const [a,z] of opaque)if(z-a>.045)span('cladding-'+name+'-joint',a+.012,z-.012,y,y+.012,'aReveal',.018,out*.109);
      for(const [a,z] of portal?[[lo,portalLo],[portalHi,hi]]:[[lo,hi]])
        if(z-a>.045)span('shell-'+name+'-plinth',a+.008,z-.008,floor+.035,floor+.13,'aStone',.23,out*.022);
      if(front){
        const activeScreenSide=portal?.sliding?-1:screenSide;
        const screenStart=activeScreenSide<0?lo+.10:hi-.72;
        const slatWidth=screen==='bronze'?.045:.07;
        const spacing=screen==='bronze'?.115:.14;
        // Slats extend from an actual bottom/head rail; screen spans masonry
        // and the edge of the glass, leaving a clear view into the lit room.
        const sh=windowHeight-.05,sy=bottom+windowHeight/2;
        for(let n=0;n<7;n++){
          const u=screenStart+n*spacing;
          if(u>hi-.055)break;
          box('screen-'+name+'-fin',pos(u,sy,normal+out*.19),dim(slatWidth,sh,.14),screen);
        }
        for(const y of [bottom+.03,highest-.03])
          box('screen-'+name+'-rail',pos(activeScreenSide<0?lo+.52:hi-.37,y,normal+out*.12),dim(activeScreenSide<0?.92:.66,.07,.18),screen);
      }
    }
    elevation('front','x',f-.10,l,r,1,true,balcony?{center:r-.85,width:1.25,sliding:true}:undefined);
    elevation('rear','x',b+.10,l,r,-1,false);
    elevation('return-left','z',l+.10,b+.20,f-.20,-1,false,i>0?{center:UPPER_CORRIDOR,width:UPPER_PORTAL_WIDTH}:undefined);
    elevation('return-right','z',r-.10,b+.20,f-.20,1,false,i<2?{center:UPPER_CORRIDOR,width:UPPER_PORTAL_WIDTH,door:'upper-link-'+(i+1)}:{center:UPPER_ENTRY,width:1.30,door:'upper-stair-entry'});

    // Furnished upstairs views: bed/lounge or desk, curtains and a lit ceiling
    // detail. Furniture remains behind real glazing, never a pasted facade.
    const furnishing=palette[(Number(id)+i)%palette.length];
    box('interior-linen-front-l',[l+.38,floor+1.31,f-.28],[.22,2.34,.09],furnishing);
    if(!balcony)box('interior-linen-front-r',[r-.38,floor+1.31,f-.28],[.22,2.34,.09],furnishing);
    const lens=box('interior-ceiling-light',[cx,top-.135,f-1.18],[Math.min(1.20,w-.42),.05,.16],'aSignal');
    const sw:V3=[l+.225,floor+1.16,UPPER_CORRIDOR+.85];
    const switchPlate=box('interior-light-switch',sw,[.04,.12,.09],'white');
    k.bind(stem+'light',zone,'light','Lampu '+roomLabel,sw,[lens,switchPlate],{effect:'light',initial:Number(id)%2});
    box('interior-ceiling-liner',[cx,top-.07,cz],[w-.43,.06,d-.45],'aCeiling');
    const fx=cx-.30;
    if(roomKind===0){
      box('interior-desk',[fx,floor+.76,f-.88],[Math.min(1.7,w-.85),.09,.66],'aOak',true);
      for(const sign of [-1,1])box('interior-desk-leg',[fx+sign*Math.min(.64,w*.21),floor+.39,f-.88],[.075,.72,.53],'bronze',true);
      box('interior-screen',[fx,floor+1.13,f-.91],[.67,.40,.06],'dark');
      box('interior-desk-keyboard',[fx,floor+.82,f-.68],[.36,.028,.13],'bronze');
      box('interior-desk-chair-base',[fx,floor+.27,f-1.55],[.42,.12,.42],'aFrame',true);
      const chair=box('interior-desk-chair-seat',[fx,floor+.53,f-1.55],[.48,.09,.48],'linen',true);
      const chairBack=box('interior-desk-chair-back',[fx,floor+.79,f-1.78],[.48,.42,.10],'aOak',true);
      k.bind(stem+'chair',zone,'seat','Kursi meja kerja',[fx,floor+.53,f-1.55],[chair,chairBack],{anchor:[fx,floor+.59,f-1.55],exit:[fx+.68,floor,f-1.6],angle:Math.PI});
    }else if(roomKind===1){
      const sofa=box('interior-sofa',[fx,floor+.29,f-.74],[Math.min(1.85,w-.85),.52,.84],'linen',true);
      const sofaBack=box('interior-sofa-back',[fx,floor+.82,f-.37],[Math.min(1.85,w-.85),.54,.16],furnishing,true);
      k.bind(stem+'sofa',zone,'seat','Sofa lounge',[fx,floor+.58,f-.72],[sofa,sofaBack],{anchor:[fx,floor+.56,f-.72],exit:[fx+.72,floor,f-1.25],angle:0});
      for(const dx of [-.50,.50])box('interior-sofa-cushion',[fx+dx,floor+.67,f-.72],[.43,.21,.23],'aOak');
      box('interior-coffee-table',[fx,floor+.42,f-1.72],[Math.min(1.0,w*.35),.09,.42],'walnut',true);
      box('interior-coffee-leg',[fx,floor+.21,f-1.72],[.35,.38,.26],'bronze',true);
      box('interior-rug',[fx,floor+.009,f-1.36],[Math.min(2.1,w-.52),.018,1.68],'linen');
    }else{
      const bedW=Math.min(1.76,w-1.15),bedShift=balcony?.08:0;
      box('interior-bed-base',[fx,floor+.25,f-1.12-bedShift],[bedW,.42,1.78],'aOak',true);
      const mattress=box('interior-bed-top',[fx,floor+.54,f-1.12-bedShift],[bedW-.06,.16,1.72],furnishing,true);
      k.bind(stem+'bed',zone,'lie','Kasur suite',[fx,floor+.62,f-1.12-bedShift],[mattress],{anchor:[fx,floor+.64,f-1.12-bedShift],exit:[fx+.73,floor,f-2.23],angle:0});
      box('interior-bed-head',[fx,floor+.91,f-(balcony?.35:.26)],[bedW,.82,.12],'walnut',true);
      for(const dx of [-.4,.4])box('interior-bed-pillow',[fx+dx,floor+.68,f-.58-bedShift],[.62,.12,.40],'white');
      box('interior-bed-throw',[fx,floor+.64,f-1.65-bedShift],[bedW-.12,.055,.48],'aEave');
    }
    // Compact rear storage/details stand against the solid wall, with an
    // open corridor through z=-6.3 and conservative capsule clearance.
    const rearStorageZ=b+.39;
    if(rearStorageZ+.23<UPPER_CORRIDOR-.37){
      box('interior-rear-cabinet',[cx,floor+.44,rearStorageZ],[Math.min(1.5,w-.58),.84,.40],'walnut',true);
      box('interior-rear-worktop',[cx,floor+.895,rearStorageZ],[Math.min(1.53,w-.55),.065,.43],'travertine',true);
      for(const dx of [-.30,.30])box('interior-cabinet-handle',[cx+dx,floor+.55,rearStorageZ+.215],[.18,.033,.035],'bronze');
      box('interior-rear-vase',[cx-.4,floor+1.05,rearStorageZ],[.12,.25,.12],'aStone');
      box('interior-rear-books',[cx+.4,floor+.98,rearStorageZ],[.34,.10,.24],'aOak');
    }

    if(balcony){
      // A physically joined narrow cantilever and transparent guard, rather
      // than an unsupported plane. B's centre courtyard remains open.
      const deck=[1.25,1.32,1.28][(Number(id)+i)%3];
      const balconyZone=k.zone('upper_balcony_'+(i+1),'Balkon privat '+(i+1),l+.18,r-.18,f,f+deck-.08,[r-.65,floor,f+.65],floor,top);
      const terrace=(name:string,p:V3,s:V3,m:string,c=false,surface?:string)=>k.box(stem+name,balconyZone,p,s,m,c,surface);
      terrace('shell-balcony-deck',[cx,floor-.105,f+deck/2],[w-.12,.21,deck],'aStone',true,'stone');
      const gz=f+deck-.047,gl=floor+.12,gh=floor+.99;
      terrace('shell-balcony-glass',[cx,(gl+gh)/2,gz],[w-.30,gh-gl,.055],'glass',true);
      for(const x of [l+.13,cx,r-.13])
        box('balcony-post',[x,floor+.53,gz],[.057,1.06,.065],'bronze');
      box('shell-balcony-rail',[cx,floor+1.065,gz],[w-.16,.065,.10],'aFrame');
      for(const x of [l+.12,r-.12]){
        terrace('shell-balcony-return',[x,(gl+gh)/2,f+deck/2],[.055,gh-gl,deck-.08],'glass',true);
        box('balcony-return-top',[x,floor+1.065,f+deck/2],[.065,.065,deck],'aFrame');
      }
      box('balcony-soffit',[cx,floor-.23,f+deck/2],[w-.18,.055,deck-.024],'aEave');
    }
  }
  buildUpperAccess(k,bays[2][1],[[bays[0][1],bays[1][0]],[bays[1][1],bays[2][0]]]);
}
