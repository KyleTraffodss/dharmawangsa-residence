import type { HomeKit } from './kit.ts';
import type { V3 } from '../../contract.ts';

export const UPPER_FLOOR=3.72;
export const UPPER_CORRIDOR=-6.30;
export const UPPER_ENTRY=-3.80;
export const UPPER_PORTAL_WIDTH=1.40;
export const UPPER_STAIR={left:6.16,right:7.36,front:3.20,rear:-2.90,landingRear:-4.75} as const;

/** A full, continuous, side stair is integrated instead of carving large
 * holes into the preserved furnished ground villa. The flight is open to the
 * sky with a straight 6.10 m run, 22 physical risers (169 mm), and guards.
 * Its upper landing joins the actual upper room through its native door. */
export function buildUpperAccess(k:HomeKit,rightWall:number,gaps:readonly (readonly [number,number])[]):void{
  const floor=UPPER_FLOOR,{left,right,front,rear,landingRear}=UPPER_STAIR;
  const x=(left+right)/2,w=right-left,run=front-rear;
  const start=k.zone('upper_stair','Tangga samping',left,right,rear,front,[x,0,front],0,floor+.15);
  const landing=k.zone('upper_landing','Landing lantai atas',rightWall,right,landingRear,rear,[x,floor,UPPER_ENTRY],floor,floor+2.6);
  const b=(name:string,zone:string,p:V3,s:V3,m:string,c=false,surface?:string)=>
    k.box('upper-access-'+name,zone,p,s,m,c,surface);
  k.stair(left,right,rear,front,0,floor,'z-');
  const steps=22,rise=floor/steps,depth=run/steps;
  for(let i=0;i<steps;i++){
    const h=(i+1)*rise,z=front-(i+.5)*depth;
    // A solid masonry stair with discrete real tread surfaces. SceneIndex's
    // continuous stair support supplies smooth metre-scale player motion.
    b('shell-stair-tread',start,[x,h/2,z],[w,h,depth],'aStone',false,'stone');
    // Keep solid undercroft collision beneath the continuous walking plane.
    // A cylinder spans more than one discrete riser: native ramp support,
    // not the adjacent higher visual riser, is the real walkable surface.
    const body=h-.42;
    if(body>.025)b('stair-body',start,[x,body/2,z],[w,body,depth],'aStone',true);
    b('stair-nosing',start,[x,h-.020,z+depth/2-.015],[w-.024,.032,.038],'aSand');
  }
  // Continuous barrier formed by physically colliding glass panels whose
  // bases follow the slope. The 1.12 m clear center accommodates the capsule.
  for(const sx of [left+.034,right-.034]){
    for(let i=0;i<11;i++){
      const d=run/11,z=front-(i+.5)*d;
      const h=floor*(i+.5)/11;
      b('shell-rail-panel',start,[sx,h+.51,z],[.044,1.26,d-.006],'glass',true);
      b('stair-rail-cap',start,[sx,h+1.09,z],[.065,.045,d+.035],'aFrame');
      b('stair-rail-post',start,[sx,h+.49,z],[.065,1.20,.065],'bronze');
    }
  }
  // The upper landing aligns precisely with FFL. The old roof is below it;
  // both the door threshold and ramp endpoint meet this physical slab.
  b('shell-landing',landing,[(rightWall+right)/2,floor-.105,(landingRear+rear)/2],
    [right-rightWall,.21,rear-landingRear],'aStone',true,'stone');
  // Two columns support the exterior landing on the existing plot ground.
  for(const z of [landingRear+.19,rear-.17])
    b('shell-landing-pier',landing,[right-.16,(floor-.21)/2,z],[.19,floor-.21,.19],'aStone',true);
  const rail=(cx:number,cz:number,sx:number,sz:number)=>{
    b('shell-landing-guard',landing,[cx,floor+.53,cz],[sx,1.06,sz],'glass',true);
    b('landing-guard-cap',landing,[cx,floor+1.07,cz],[sx+.016,.045,sz+.016],'aFrame');
  };
  rail(right-.03,(landingRear+rear)/2,.06,rear-landingRear);
  rail((rightWall+right)/2,landingRear+.03,right-rightWall,.06);
  // The arrival edge cannot spill left off the narrow upper slab; leave the
  // complete stair width open while adding the side lip guard.
  rail((rightWall+left)/2,rear-.03,left-rightWall,.06);

  // Where neighboring premium volumes step apart, a real enclosed threshold
  // bridges the 160 mm shadow joint. Both sides have already been cut open.
  for(const [i,[l,r]] of gaps.entries()){
    const z=UPPER_CORRIDOR,half=UPPER_PORTAL_WIDTH/2,mid=(l+r)/2,span=r-l;
    const hall=k.zone('upper_hall_'+i,'Galeri penghubung '+(i+1),l,r,z-half,z+half,[mid,floor,z],floor,floor+2.32);
    b('shell-bridge-deck',hall,[mid,floor-.105,z],[span,.21,2*half],'aStone',true,'stone');
    for(const dz of [-half+.052,half-.052])
      b('shell-bridge-wall',hall,[mid,floor+1.14,z+dz],[span,2.28,.08],'aLime',true);
    b('shell-bridge-roof',hall,[mid,floor+2.32,z],[span,.13,2*half],'aRoofEdge',true);
  }
}
