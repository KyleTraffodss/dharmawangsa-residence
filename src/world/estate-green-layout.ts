import type { V3, World } from '../contract.ts';
import { ESTATE_DETAIL_LOTS, detailWorldPosition } from './estate-details/layout.ts';

/** Shared metre-scale, deterministic tropical planting contract. The anchor is
 * the true ground or raised-soil surface, not the model origin/centre.
 * Radius is mature canopy/foliage spread; soilRadius is the much smaller
 * safe disk for low ground details, kept away from all paving and access. */
export type PlantSpecies = 'angsana'|'kamboja'|'areca'|'pucuk-merah'|'heliconia'|'pakis'|'turf';
export interface PlantSite {
  readonly id:string;
  readonly species:PlantSpecies;
  readonly position:V3;
  readonly height:number;
  readonly rotation:number;
  readonly seed:number;
  readonly sector:string;
  readonly radius:number;
  readonly soilRadius:number;
  readonly zone:string;
}
const sites:PlantSite[]=[];
function stable(id:string):number {
  let h=2166136261;
  for(let i=0;i<id.length;i++)h=Math.imul(h^id.charCodeAt(i),16777619);
  return h>>>0;
}
function add(id:string,species:PlantSpecies,position:V3,height:number,radius:number,soilRadius:number,zone='EXT_ESTATE'){
  const seed=stable(id);
  sites.push({id,species,position,height,radius,soilRadius,zone,seed,
    rotation:seed/4294967296*Math.PI*2,
    sector:Math.floor(position[0]/20)+':'+Math.floor(position[2]/20)});
}

// The broad exterior lawns are the only places with space for mature shade
// trees. Keep trunks and roots off the road, utility lamps, gate and wall.
for(const [i,x,z,h,r] of [
  [0,55,-37.25,9.2,3.6],[1,72,-37.55,10.8,4.05],[2,88,-37.45,8.8,3.65],[3,105,-37.2,9.9,3.58],
  [4,55,64.15,9.9,4.0],[5,73,64.05,11.1,4.05],[6,89,64.3,8.8,3.55],[7,105,64.3,9.5,3.75],
] as const){
  add('verge.shade.'+i,'angsana',[x,-.055,z],h,r,1.45);
  add('verge.fern.'+i,'pakis',[x-1.5,-.055,z+.55],.52+(i%3)*.11,.42,.35);
  add('verge.turf.'+i,'turf',[x+1.72,-.055,z-.65],.06+(i%3)*.015,.55,.55);
}
for(const [i,x,z,h,r] of [
  [0,38.45,-26,4.5,1.65],[1,38.8,-12,3.6,1.48],[2,38.4,5,4.1,1.55],
  [3,38.7,33,3.5,1.40],[4,38.65,50,4.3,1.55],
  [5,110.15,-26,4.7,1.70],[6,110.4,-12,3.5,1.42],[7,110.15,5,4,1.5],
  [8,110.45,33,3.8,1.5],[9,110.3,50,4.4,1.65],
] as const){
  add('verge.palm.'+i,i%3===1?'kamboja':'areca',[x,-.055,z],h,r,.75);
  add('verge.understory.'+i,i%2?'heliconia':'pucuk-merah',[x+.3,-.055,z+1.75],.92+(i%3)*.12,.48,.40);
  add('verge.turf-side.'+i,'turf',[x-.5,-.055,z-1.5],.07,.47,.47);
}

for(const lot of ESTATE_DETAIL_LOTS){
  const put=(suffix:string,species:PlantSpecies,x:number,y:number,z:number,h:number,r:number,soil:number)=>{
    add('villa.'+lot.id+'.'+suffix,species,detailWorldPosition(lot,[x,y,z]),h,r,soil,lot.zone);
  };
  const n=lot.seed;
  // Free lawn beyond resident storage pad, behind frontage fence. Keep the
  // 2.2m walk and 3.2m drive clear, including all rear access corridors.
  put('front.tree',n%2?'kamboja':'areca',5.2+(n%3)*.16,0,7.60+(n%2)*.12,
    n%2?3.3+(n%3)*.29:3.8+(n%3)*.33,n%2?1.2:1.05,.5);
  put('front.fern','pakis',2.88,0,7.25+(n%2)*.14,.49+(n%3)*.09,.4,.34);
  put('front.hedge','pucuk-merah',lot.halfWidth-.76,0,7.48,.84+(n%3)*.15,.4,.34);
  put('front.turf','turf',6.30,0,6.72,.05+(n%3)*.015,.32,.32);
  // Exactly match existing masonry dimensions, including the elevated soil.
  const planterX=3.28+(n%3)*.28, planterHeight=lot.type==='C'?.44:.36;
  put('front.planter',n%2?'heliconia':'pakis',planterX,planterHeight+.026,8.95,
    n%2?1.02+(n%3)*.09:.60+(n%3)*.06,.40,.23);
  if(n%2===0)put('front.companion','pucuk-merah',lot.halfWidth-1.07,.486,8.95,.86+(n%3)*.10,.36,.23);
}

// Preserve existing park planters, collision and paths; real-tree visuals
// replace their former simple sphere proxy. Compact forms fit the lawn.
const park='EXT_FACILITY_PARK';
for(const [i,z,h] of [[0,14.6,3.35],[1,28.65,3.65]] as const)
  add('park.tree.'+i,'kamboja',[82.9,.2925,z],h,1.22,.56,park);
for(const [i,x,z] of [[0,77.1,18.1],[1,77.1,23.6],[2,83.1,17.7],[3,83.1,26.75]] as const)
  add('park.pot.'+i,i%2?'heliconia':'pakis',[x,.36,z],i%2?1.05:.72,.44,.30,park);
// Narrow lawn edges. Avoid the 1.8m promenade, crosswalks, pavilion and pool.
for(const [i,x,z] of [[0,77.55,19.35],[1,77.55,24.8],[2,83.65,16.35],[3,83.65,25.65]] as const){
  add('park.understory.'+i,i%2?'pakis':'pucuk-merah',[x,0,z],i%2?.50:.85,.38,.34,park);
  add('park.turf.'+i,'turf',[x-.28,0,z+.48],.07,.23,.23,park);
}

export const ESTATE_GREEN_SITES:readonly PlantSite[]=Object.freeze(sites);

/** Native collider remains authoritative for both walker and vehicles.
 * The visual layer uses the independently instanced geometry. The original
 * canopy material is intentionally invisible in the Three renderer, so the
 * compact native cylinder never doubles the authored trunk there. */
export function buildEstateGreenCollision(world:World):void {
  for(const site of ESTATE_GREEN_SITES){
    if(site.species!=='angsana')continue;
    const diameter=site.radius*.14, height=2.2;
    world.pieces.push({id:'estate.green.collider.'+site.id,zone:site.zone,
      position:[site.position[0],site.position[1]+height/2,site.position[2]],
      size:[diameter,height,diameter],material:'garden.canopy',shape:'cylinder',
      role:'STATIC_STRUCTURE',surface:'wood',collider:true});
  }
  for(const piece of world.pieces){
    if(/^facility\.park\.tree\.(north|south)\.stem$/.test(piece.id)){
      piece.material='garden.canopy';
      // A square physics AABB stays inside the new rounded trunk; the larger
      // native planter remains unmodified and still blocks passage.
      piece.size=[.125,piece.size[1],.125];
    }
  }
}
