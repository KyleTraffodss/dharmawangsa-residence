import type { Piece, V3, World } from '../../contract.ts';

type Rect = readonly [number, number, number, number];
const GROUND = -.079, PATH_TOP = .015;
export const CONNECTOR_GREENWAY = {
  envelope: [22, 34, 27, 64] as Rect,
  path: [24.8, 27, 27, 62] as Rect,
  restPads: [[23.1, 24.8, 35, 37], [27, 29.5, 35, 37], [23.1, 24.8, 47, 49.5], [27, 29.5, 47, 49.5]] as readonly Rect[],
  turningPad: [24, 28.5, 62, 64] as Rect,
  beds: [[30.4, 33, 31, 34.6], [30.4, 33, 39.8, 43.4], [30.4, 33, 47, 50.6], [30.4, 33, 55, 58.6]] as readonly Rect[],
  northBed: [31.65, 33.75, 9.5, 14.5] as Rect,
  ground: GROUND,
  pathTop: PATH_TOP,
} as const;

interface MeshParts { vertices: V3[]; faces: number[][] }
function cuboid(mesh: MeshParts, center: V3, size: V3) {
  const [x,y,z]=center,[w,h,d]=size.map(v=>v/2);
  const i=mesh.vertices.length;
  mesh.vertices.push([x-w,y-h,z-d],[x+w,y-h,z-d],[x+w,y+h,z-d],[x-w,y+h,z-d],
    [x-w,y-h,z+d],[x+w,y-h,z+d],[x+w,y+h,z+d],[x-w,y+h,z+d]);
  for(const f of [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2]])mesh.faces.push(f.map(v=>i+v));
}
/** Closed organic foliage clump, with seeded-looking variation and no planar cards. */
function clump(mesh: MeshParts, center: V3, radii: V3, phase: number) {
  const [x,y,z]=center,[rx,ry,rz]=radii,n=9,i=mesh.vertices.length;
  mesh.vertices.push([x,y-ry,z],[x,y+ry,z]);
  for(let ring=0;ring<2;ring++)for(let k=0;k<n;k++){
    const a=phase+k*2*Math.PI/n, scale=.81+Math.sin(k*2.43+phase)*.11;
    mesh.vertices.push([x+rx*scale*Math.cos(a),y+(ring?1:-1)*ry*.36+Math.sin(k*1.81+phase)*ry*.07,z+rz*scale*Math.sin(a)]);
  }
  for(let k=0;k<n;k++){
    const u=(k+1)%n,b=i+2+k,bn=i+2+u,t=b+n,tn=bn+n;
    mesh.faces.push([i,b,bn],[b,t,tn,bn],[i+1,tn,t]);
  }
}

/** The actual street-side lawn exposed in the connector camera: a purposeful,
 * sidewalk-linked public garden, not a fictitious playable residence. Native
 * support/wall collision and renderer material batching are shared with the site. */
export function buildConnectorGreenway(world: World): void {
  const zone='EXT_STREET', prefix='connector.greenway.';
  function piece(id:string,position:V3,size:V3,material:string,collider=false,surface?:string,shape?:Piece['shape']){
    world.pieces.push({id:prefix+id,zone,position,size,material,collider,surface,shape,role:'STATIC_STRUCTURE'});
  }
  function slab(id:string,r:Rect,bottom:number,top:number,material:string,collider=false,surface?:string){
    const [a,b,c,d]=r;
    piece(id,[(a+b)/2,(top+bottom)/2,(c+d)/2],[b-a,top-bottom,d-c],material,collider,surface);
  }
  function mesh(id:string,m:MeshParts,material:string){
    const min=[0,1,2].map(k=>Math.min(...m.vertices.map(v=>v[k])));
    const max=[0,1,2].map(k=>Math.max(...m.vertices.map(v=>v[k])));
    const position=min.map((v,k)=>(v+max[k])/2) as V3;
    world.pieces.push({id:prefix+id,zone,position,size:max.map((v,k)=>v-min[k]) as V3,
      shape:'mesh',material,vertices:m.vertices.map(v=>v.map((u,k)=>u-position[k]) as V3),
      faces:m.faces,collider:false,role:'STATIC_STRUCTURE'});
  }
  const paving=(id:string,r:Rect)=>slab(id,r,GROUND,PATH_TOP,'aStreet',true,'stone');
  paving('walk',CONNECTOR_GREENWAY.path);
  CONNECTOR_GREENWAY.restPads.forEach((r,i)=>paving('rest.'+i,r));
  paving('turn',CONNECTOR_GREENWAY.turningPad);
  const shrubSets: MeshParts[]=[{vertices:[],faces:[]},{vertices:[],faces:[]}];
  const bedTop=.31,soilTop=.33;
  CONNECTOR_GREENWAY.beds.forEach((r,i)=>{
    slab('bed.'+i,r,GROUND,bedTop,'concrete',true,'stone');
    slab('soil.'+i,[r[0]+.12,r[1]-.12,r[2]+.12,r[3]-.12],bedTop,soilTop,'soil');
    const cz=(r[2]+r[3])/2;
    if(i!==1){
      const x=i===2?31.52:31.75,z=cz+(i===0?.18:-.11),trunkHeight=2.25+(i%3)*.18;
      piece('tree.trunk.'+i,[x,soilTop+trunkHeight/2,z],[.21,trunkHeight,.21],'garden.trunk',false,undefined,'cylinder');
      const tree:MeshParts={vertices:[],faces:[]},crown=soilTop+trunkHeight;
      clump(tree,[x,crown+.67,z],[1.52,1.21,1.46],.8+i);
      clump(tree,[x-.46,crown+.22,z+.44],[.91,.81,1.06],1.2+i);
      clump(tree,[x+.42,crown+.43,z-.38],[.98,.93,.84],2.5+i);
      mesh('tree.crown.'+i,tree,'garden.canopy');
    }
    // Mixed, uneven shrub masses live within bed footprint and below tree crowns.
    for(let k=0;k<5;k++){
      const x=30.88+((k+i)%2)*1.49,z=r[2]+.54+k*.61;
      clump(shrubSets[i<2?0:1],[x,soilTop+.33+(k%3)*.08,z],[.45+(k%2)*.07,.34+(k%3)*.08,.5],i*1.63+k*.89);
    }
  });
  mesh('shrubs.north',shrubSets[0],'grass');
  mesh('shrubs.south',shrubSets[1],'garden.canopy');
  // The opposite-side strip is only 4.4m wide. One low privacy bed leaves
  // more than a full walker diameter clear on both sides; no faux house.
  const north=CONNECTOR_GREENWAY.northBed;
  slab('north.bed',north,GROUND,bedTop,'concrete',true,'stone');
  slab('north.soil',[north[0]+.12,north[1]-.12,north[2]+.12,north[3]-.12],bedTop,soilTop,'soil');
  const northShrubs:MeshParts={vertices:[],faces:[]};
  for(let k=0;k<6;k++)clump(northShrubs,[32.64+Math.sin(k*2.4)*.21,soilTop+.49+(k%3)*.08,10.04+k*.77],[.67,.53+(k%3)*.08,.60],k*.92);
  mesh('north.privacy',northShrubs,'garden.canopy');
  for(const [i,x,z,front] of [[0,23.61,35.97,1],[1,28.88,48.20,-1]] as const){
    // Two physically solid seats on the rest pads, with open path-side views.
    piece('bench.seat.'+i,[x,PATH_TOP+.43,z],[.54,.11,1.70],'walnut',true);
    piece('bench.back.'+i,[x-front*.25,PATH_TOP+.68,z],[.09,.48,1.7],'walnut',true);
    const legs:MeshParts={vertices:[],faces:[]};
    for(const dz of [-.58,.58])cuboid(legs,[x,PATH_TOP+.1875,z+dz],[.40,.375,.12]);
    mesh('bench.legs.'+i,legs,'aFrame');
  }
}