import type { Entity,Piece,V3,World } from '../../contract.ts';
import type { HomeKit } from '../estate-homes/kit.ts';
import { detailWorldPosition,type EstateDetailLot } from './layout.ts';

/** Attach real stateful household interactions to existing native fixtures.
 * No invisible duplicate controls, moving walls, or independent proxy meshes. */
export function buildNativeGroundInteractions(world:World,kit:HomeKit,lot:EstateDetailLot):void {
  const pre='villa.'+lot.id+'.', sign=lot.facing==='west'?1:-1;
  const pos=(p:V3)=>detailWorldPosition(lot,p);
  const zone=(room:string)=>'VILLA_'+lot.id+'_'+room.toUpperCase();
  const select=(stems:string[])=>world.pieces.filter(p=>p.id.startsWith(pre)&&stems.some(s=>p.id.startsWith(pre+s+'.'))&&!p.parent);
  const bind=(key:string,room:string,kind:Entity['kind'],label:string,effect:string,at:V3,
    pieces:Piece[],extra:Partial<Entity>={})=>{
    if(!pieces.length)throw new Error('Missing fixture '+pre+key);
    const id=pre+'interactive.'+key;
    for(const p of pieces){p.parent=id;p.role='FUNCTIONAL';}
    world.entities.push({id,zone:zone(room),kind,label,effect,position:pos(at),pieces:pieces.map(p=>p.id),...extra});
  };
  const stems=(prefix:string)=>world.pieces.filter(p=>p.id.startsWith(pre+prefix)&&!p.parent);
  const seat=(room:string,stemsList:string[],at:V3,exit:V3,yaw:number,lie=false)=>{
    bind(lie?'bed':'sofa',room,lie?'lie':'seat',lie?'Tempat tidur':'Sofa keluarga',lie?'bed':'sofa',at,
      select(stemsList),{anchor:pos(at),exit:pos(exit),angle:yaw});
  };
  const screen=(at:V3,parts:string[])=>{
    const pp=select(parts);
    // The existing physical display receives the authored device material,
    // which the renderer maps per device and animates on actual TV state.
    for(const p of pp)p.material='int.screen';
    bind('television','living','screen','Televisi','tv',at,pp);
  };
  const tap=(key:string,room:string,at:V3,pp:Piece[])=>bind(key,room,'water','Keran air','tap',at,pp);
  const drain=(key:string,room:string,at:V3,pp:Piece[])=>bind(key,room,'water','Sumbat pembuangan','sink',at,pp,{initial:1});
  const flush=(at:V3,pp:Piece[])=>bind('flush','bath','appliance','Siram toilet','flush',at,pp);
  const hob=(room:string,at:V3,pp:Piece[])=>bind('cooktop',room,'appliance','Kompor listrik','cooktop',at,pp);
  const lamp=(room:string,at:V3)=>bind('bedside-light',room,'light','Lampu nakas','light',at,
    select(['detail-interior-lamp-diffuser']));
  if(lot.type==='A'){
    seat('living',['sofa-base','sofa-cushions','sofa-back','sofa-arm-front','sofa-arm-rear'],[-4.56,.76,-.35],[-3.68,.12,-1.82],sign>0?Math.PI:0);
    seat('bedroom',['bed-base','bed-mattress','headboard','pillow-left','pillow-right','detail-interior-woven-throw','detail-interior-woven-throw-border'],[-4.15,.82,-7.53],[-2.72,.12,-7.2],sign>0?Math.PI/2:-Math.PI/2,true);
    screen([-.9,1.15,-3.48],['media-screen']);
    tap('kitchen-tap','kitchen',[1.40,1.20,-8.577],stems('detail-interior-tap-'));
    hob('kitchen',[2.39,1.043,-8.44],stems('detail-interior-cooktop'));
    drain('kitchen-drain','kitchen',[1.4,1.05,-8.45],select(['sink-basin']));
    drain('bath-drain','bath',[3.70,.93,-6.12],select(['detail-interior-basin-drain']));
    tap('bath-tap','bath',[3.63,1.114,-6.12],stems('detail-interior-vanity-tap-'));
    bind('shower','bath','water','Pancuran','shower',[5.58,2.443,-7.96],stems('detail-interior-shower-'));
    flush([5.25,.921,-5.36],select(['detail-interior-toilet-flush']));
    lamp('bedroom',[-2.8,.89,-8.53]);
  }else if(lot.type==='B'){
    seat('living',['sofa-base','sofa-back','sofa-arm'],[-3.78,.575,-6.05],[-3.78,.10,-4.30],sign>0?Math.PI/2:-Math.PI/2);
    seat('suite',['bed-platform','mattress','headboard','detail-interior-woven-throw','detail-interior-woven-throw-border'],[-4.15,.63,.60],[-3.02,.1,-.70],sign>0?-Math.PI/2:Math.PI/2,true);
    screen([3.78,1.13,-6.61],['media-panel']);
    tap('kitchen-tap','dining',[5.25,1.135,-1.88],stems('kitchen-tap-'));
    hob('dining',[5.20,.973,-1.07],stems('kitchen-hob'));
    tap('bath-tap','bath',[5.24,1.20,-8.695],stems('bath-tap-'));
    drain('kitchen-drain','dining',[5.20,.95,-1.88],select(['kitchen-basin']));
    drain('bath-drain','bath',[5.24,.98,-8.64],select(['bath-basin']));
    const shade=select(['bedside-light']);for(const p of shade)p.material='estate.occupancy.diffuser';
    bind('bedside-light','suite','light','Lampu nakas','light',[-5.3,.77,1.25],shade);
    flush([5.28,.956,-7.01],select(['bath-toilet-flush']));
    bind('washer','service','appliance','Mesin cuci','washer',[-5.12,.7,-8.085],
      select(['service-washer-front','detail-interior-washer-controls','detail-interior-washer-display']));
  }else{
    seat('living',['sofa-base','sofa-back','sofa-arm-left','sofa-arm-right','sofa-arm-inlay-left','sofa-arm-inlay-right','sofa-seat-cushion-0','sofa-seat-cushion-1','sofa-seat-cushion-2','sofa-foot-0-0','sofa-foot-0-1','sofa-foot-1-0','sofa-foot-1-1'],[-3.60,.62,-1.24],[-1.75,.10,-1.24],sign>0?-Math.PI/2:Math.PI/2);
    seat('bedroom',['bed-base','bed-mattress','bed-headboard','bed-pillow','bed-throw'],[4.14,.82,-7.73],[3.03,.10,-7.20],sign>0?Math.PI/2:-Math.PI/2,true);
    screen([-5.27,1.28,-2.60],['media-panel']);
    tap('kitchen-tap','service',[-1.18,1.35,-8.59],select(['sink-faucet','sink-faucet-spout']));
    hob('service',[1.02,1.069,-8.54],select(['cooking-panel']));
    tap('bath-tap','bath',[-4.80,1.505,-8.34],stems('detail-interior-tap-'));
    drain('kitchen-drain','service',[-1.18,1.0725,-8.54],select(['sink']));
    drain('bath-drain','bath',[-4.80,1.31,-8.25],select(['detail-interior-basin-drain']));
    bind('shower','bath','water','Pancuran','shower',[-3.86,2.443,-8.72],stems('detail-interior-shower-'));
    flush([-2.9,.974,-8.35],select(['detail-interior-toilet-flush']));
    lamp('bedroom',[5.12,.878,-8.42]);
  }

  // Preserve one nightstand's original native ID and footprint. Its former
  // solid box becomes actual cabinet joinery and a hollow sliding drawer.
  // The drawer can physically open, hold small carried objects, and close.
  const old=select([lot.type==='B'?'bedside':'nightstand'])[0];
  if(!old)throw new Error('No nightstand '+lot.id);
  const [x,y,z]=[sign*(old.position[2]-lot.centerZ),old.position[1],-sign*(old.position[0]-lot.centerX)];
  const [w,h,d]=[old.size[2],old.size[1],old.size[0]], floor=y-h/2, shelf=y+h/2;
  const room=lot.type==='B'?'suite':'bedroom', direction=lot.type==='B'?-1:1, t=.038;
  const box=(key:string,p:V3,size:V3,m=old.material,c=true)=>kit.box('interactive-cabinet-'+key,zone(room),p,size,m,c,'wood');
  old.position=pos([x,floor+t/2,z]);old.size=[d,t,w];
  box('top',[x,shelf-t/2,z],[w,t,d]);
  for(const [i,dx] of [-w/2+t/2,w/2-t/2].entries())box('side-'+i,[x+dx,y,z],[t,h-2*t,d]);
  box('back',[x,y,z-direction*(d/2-t/2)],[w-2*t,h-2*t,t]);
  const dy=shelf-t-.105, dw=w-2*t-.012, dd=d-t-.025, dz=z+direction*.008;
  const parts:Piece[]=[box('drawer-floor',[x,dy-.075,dz],[dw,.025,dd]),
    box('drawer-front',[x,dy,dz+direction*(dd/2-.018)],[dw,.195,.036]),
    box('drawer-back',[x,dy,dz-direction*(dd/2-.014)],[dw,.15,.028])];
  for(const dx of [-dw/2+.013,dw/2-.013])parts.push(box('drawer-side',[x+dx,dy-.009,dz],[.026,.145,dd-.064]));
  parts.push(box('handle',[x,dy,dz+direction*(dd/2+.017)],[dw*.62,.037,.034],'bronze',false));
  bind('nightstand-drawer',room,'slider','Laci nakas','drawer',[x,dy,dz+direction*dd/2],parts,
    {travel:[-sign*direction*Math.min(.25,d*.59),0,0]});
}