import type { World, V3 } from '../contract.ts';
import { trimGroundFaces } from './ground-faces.ts';

/** East extension in metres. The original residence and its interactive gate
 * stay in place. Empty plots are intentional future construction reservations. */
type Rect = readonly [number, number, number, number]; // min x,max x,min z,max z
// The estate's ground and common lawn must not span the swimming basin.
const COMMUNAL_BASIN:Rect=[87.1,94.4,15.1,27.4];
function aroundBasin(r:Rect):Rect[]{
  const [a,b,c,d]=r;
  const [x,u,z,v]=COMMUNAL_BASIN;
  return [[a,x,c,d],[u,b,c,d],[x,u,c,z],[x,u,v,d]];
}
export const ESTATE_LAYOUT = {
  bounds: [35,115,-42,70] as Rect,
  roads: [
    ['WEST', [42,49,-32,58]], ['EAST', [99,106,-32,58]],
    ['NORTH', [49,99,-32,-25]], ['SOUTH', [49,99,51,58]],
    ['APPROACH',[35,42,18.8,26]], ['GATE',[106,115,18.8,26]],
  ] as const,
  plots: [
    ['01',[51,72,-23,-8]], ['02',[76,97,-23,-8]],
    ['03',[51,72,-6,10]], ['04',[76,97,-6,10]],
    ['05',[51,72,33,49]], ['06',[76,97,33,49]],
  ] as const,
  common: [51,97,12,31] as Rect,
  parking: [51,61,13,30] as Rect,
} as const;

export function buildEstate(w:World):void {
  const prefix='estate.';
  let sequence=0;
  function zone(id:string,label:string,r:Rect) {
    const [a,b,c,d]=r;
    w.zones.push({id,label,min:[a,-.12,c],max:[b,12,d],anchor:[(a+b)/2,0,(c+d)/2],floor:0});
    return id;
  }
  function box(id:string,z:string,p:V3,s:V3,material:string,collider=true,surface?:string){
    w.pieces.push({id:prefix+id+'.'+(++sequence),zone:z,position:p,size:s,material,collider,surface,role:'STATIC_STRUCTURE'});
  }
  function slab(id:string,z:string,r:Rect,top:number,material:string,surface:string,collider=true){
    const [a,b,c,d]=r;
    box(id,z,[(a+b)/2,top-.09,(c+d)/2],[b-a,.18,d-c],material,collider,surface);
  }
  const site=zone('EXT_ESTATE','Kawasan Dharmawangsa',ESTATE_LAYOUT.bounds);
  // Ground is beneath road and pedestrian wear surfaces. No coplanar slabs.
  const baseParts=aroundBasin(ESTATE_LAYOUT.bounds); slab('base',site,baseParts[0],-.055,'grass','grass',false);
  // Keep both existing IDs and original house interactions; relocate only the
  // decorative eastern street end planter and cap into the opposite verge.
  for(const p of w.pieces) {
    if(p.position[0]===16 && /\.edge-(planter|crown)\./.test(p.id)){
      p.position=[16,p.position[1],27.55];
      p.rotation=[0,Math.PI/2,0];
    }
  }
  const street=zone('EXT_ESTATE_LINK','Jalan penghubung',[16,35,18.8,24.05]);
  // Existing lane reaches x=35 and remains the supporting asphalt.
  for(const [name,r] of ESTATE_LAYOUT.roads){
    const z=zone('EXT_ESTATE_ROAD_'+name,'Jalan kawasan '+name,r);
    slab('road',z,r,0,'asphalt','asphalt');
  }
  const walk=zone('EXT_ESTATE_WALK','Trotoar kawasan',[49,99,-25,51]);
  for(const r of [[49,51,-25,51],[97,99,-25,51],[51,97,-25,-23],[51,97,49,51],[72,76,-23,49],[51,72,-8,-6],[76,97,-8,-6],[51,72,10,12],[76,97,10,12],[51,72,31,33],[76,97,31,33]] as Rect[]){
    slab('walk',walk,r,.075,'aStreet','stone');
  }
  for(const [name,r] of ESTATE_LAYOUT.plots){
    const z=zone('EXT_ESTATE_PLOT_'+name,'Kavling '+name,r);
    slab('plot',z,r,0,'grass','grass');
  }
  const common=zone('EXT_ESTATE_COMMON','Cadangan fasilitas bersama',ESTATE_LAYOUT.common);
  // Keep a continuous north-south pedestrian connection through common area.
  const commonParts=aroundBasin([76,97,12,31]); for(const r of [[51,72,12,13],[51,61,30,31],[61,72,13,31],commonParts[0]] as Rect[])
    slab('common',common,r,0,'grass','grass');
  const parking=zone('EXT_ESTATE_PARKING','Cadangan parkir bersama',ESTATE_LAYOUT.parking);
  slab('parking',parking,ESTATE_LAYOUT.parking,0,'asphalt','asphalt');
  // Single estate gate, seven-metre opening on the eastern road. Piers sit
  // beyond the carriageway and the lintel underside clears future vehicles.
  const gate=zone('EXT_ESTATE_GATE','Gerbang utama',[107,115,16,29]);
  for(const z of [17.9,26.9]){
    box('gate-pier',gate,[112,2,z],[1.4,4,1.4],'aLime');
    box('gate-cap',gate,[112,4.07,z],[1.6,.14,1.6],'aRoofEdge',false);
  }
  box('gate-lintel',gate,[112,4.48,22.4],[1,1.02,10.4],'aLime');
  box('gate-band',gate,[112.54,4.48,22.4],[.12,.34,8.2],'aFrame',false);
  // Perimeter excludes both connecting road mouths, plus clear pedestrian gap.
  const boundary=(a:number,b:number,c:number,d:number)=>{
    box('boundary',site,[(a+b)/2,.9,(c+d)/2],[b-a,1.8,d-c],'aLime',true,'stone');
  };
  boundary(35,115,-42,-41.7); boundary(35,115,69.7,70);
  // Openings include 0.7 m of lateral clearance beyond both road edges; the walker
  // radius must not clip the boundary when following the original spawn at z=19.
  boundary(35,35.3,-41.7,18.1); boundary(35,35.3,26.7,69.7);
  boundary(114.7,115,-41.7,18.1); boundary(114.7,115,26.7,69.7);
  // Street markings are thin visual details, not collision barriers.
  for(let z=-23;z<48;z+=8) for(const x of [45.5,102.5])
    if(z<16||z>28)box('stripe',site,[x,.007,z],[.12,.014,2.7],'white',false);
  for(let x=53;x<98;x+=8)for(const z of [-28.5,54.5])
    box('stripe',site,[x,.007,z],[2.7,.014,.12],'white',false);
  // Append the three remaining strips last, retaining all existing piece IDs.
  for(const r of baseParts.slice(1)) slab('base',site,r,-.055,'grass','grass',false);
  for(const r of commonParts.slice(1)) slab('common',common,r,0,'grass','grass');
  // The outer 22cm tiled coping and deck fully cover the masked grass tops.
  // Keep ground slabs' native support bounds but remove their duplicate
  // water-facing render surfaces (which otherwise compete with pool tiles).
  for(const p of w.pieces)if(/^estate\.(base|common)\./.test(p.id)&&p.material==='grass'&&p.position[0]+p.size[0]/2>=76){
    const x0=p.position[0]-p.size[0]/2,x1=p.position[0]+p.size[0]/2,z0=p.position[2]-p.size[2]/2,z1=p.position[2]+p.size[2]/2;
    if(x1>=86.88&&x0<=94.62&&z1>=14.88&&z0<=27.62)trimGroundFaces(p,COMMUNAL_BASIN,[[86.88,94.62,14.88,27.62]]);
  }
  void street;
}
