import type { Piece, V3, World } from '../../contract.ts';

/** Private communal garden; all geometry stays inside the reserved park.
 * The adjacent pool envelope is deliberately left untouched. */
export function buildPark(world:World):void {
  const prefix='facility.park.';
  const park='EXT_FACILITY_PARK';
  const pavilion='EXT_FACILITY_PARK_PAVILION';
  world.zones.push(
    {id:park,label:'Taman tropis',min:[76.5,-.12,13],max:[84.5,12,30],anchor:[79.4,.075,19],floor:0},
    {id:pavilion,label:'Paviliun taman',min:[80.65,0,20],max:[84.1,3.35,24.6],anchor:[81.7,.11,22.3],floor:0},
  );
  function piece(id:string,position:V3,size:V3,material:string,collider=false,shape:Piece['shape']='box',surface?:string,zone=park):string {
    const key=prefix+id;
    world.pieces.push({id:key,zone,position,size,material,collider,shape,surface,role:'STATIC_STRUCTURE'});
    return key;
  }
  function floor(id:string,x1:number,x2:number,z1:number,z2:number,top:number,material='aStreet',zone=park){
    return piece(id,[(x1+x2)/2,top-.06,(z1+z2)/2],[x2-x1,.12,z2-z1],material,true,'box','stone',zone);
  }
  // A 1.8 m clear promenade, linked to the existing pedestrian spine
  // by two cross walks; the intervening 0.5 m grass strip is walkable.
  floor('promenade',78.5,80.3,13.15,29.85,.075);
  floor('entry.north',76.5,78.5,15.1,16.9,.075);
  floor('entry.south',76.5,78.5,26.2,28,.075);
  floor('pavilion.link',80.3,80.65,21.3,23.3,.075);
  // Open-sided shaded lounge, with a flush-to-step .035 m threshold.
  floor('pavilion.deck',80.65,84.1,20,24.6,.11,'aDeck',pavilion);
  for(const [i,x,z] of [[0,80.97,20.37],[1,83.77,20.37],[2,80.97,24.23],[3,83.77,24.23]] as const){
    piece('pavilion.column.'+i,[x,1.55,z],[.15,2.88,.15],'aTimber',true,'box','wood',pavilion);
    piece('pavilion.plinth.'+i,[x,.19,z],[.27,.16,.27],'aStone',true,'box','stone',pavilion);
  }
  piece('pavilion.roof',[82.375,3.05,22.3],[3.95,.18,5.08],'aEave',false,'box',undefined,pavilion);
  piece('pavilion.fascia.north',[82.375,2.98,19.78],[3.95,.21,.10],'aRoofEdge',false,'box',undefined,pavilion);
  piece('pavilion.fascia.south',[82.375,2.98,24.82],[3.95,.21,.10],'aRoofEdge',false,'box',undefined,pavilion);
  for(const z of [20.6,21.45,22.3,23.15,24]){
    piece('pavilion.rafter.'+z,[82.375,2.91,z],[3.8,.13,.10],'aFrame',false,'box',undefined,pavilion);
  }
  // Fixed integrated benches: solid furniture lies outside clear paths,
  // and the pavilion retains an unobstructed centre and west entry.
  function bench(id:string,x:number,z:number,zone=park,floorY=0){
    const parts=[
      piece(id+'.seat',[x,floorY+.47,z],[.50,.12,1.65],'aDeck',true,'box','wood',zone),
      piece(id+'.back',[x+.24,floorY+.73,z],[.09,.45,1.65],'aTimber',true,'box','wood',zone)
    ];
    for(const [n,d] of [[0,-.59],[1,.59]] as const)
      parts.push(piece(id+'.base.'+n,[x,floorY+.21,z+d],[.39,.35,.16],'aStone',true,'box','stone',zone));
    const key=prefix+id;
    for(const pid of parts){const p=world.pieces.find(p=>p.id===pid)!;p.parent=key;p.role='FUNCTIONAL';}
    world.entities.push({id:key,zone,kind:'seat',label:zone===pavilion?'Bangku paviliun':'Bangku taman komunal',
      position:[x,floorY+.47,z],pieces:parts,anchor:[x,floorY+.53,z],exit:[x-.80,zone===pavilion?floorY:.075,z],angle:Math.PI/2,
      detail:'Bangku tetap dengan area bangun menghadap ke jalur jalan kaki.'});
  }
  bench('bench.north',81.0,18);
  bench('bench.south',81.0,26);
  bench('bench.pavilion',83.5,22.3,pavilion,.11);
  // One local pavilion circuit with a physical switch on the accessible
  // west column; the public street/garden poles remain automatic at dusk.
  const pavilionLight=prefix+'pavilion.light';
  const lightParts=[
    piece('pavilion.light.mount',[82.375,2.835,22.3],[.40,.055,.16],'darkMetal',false,'box',undefined,pavilion),
    piece('pavilion.light.diffuser',[82.375,2.786,22.3],[.34,.05,.13],'glow',false,'box',undefined,pavilion),
    piece('pavilion.light.switch',[80.878,1.20,20.37],[.035,.15,.10],'bronze',false,'box',undefined,pavilion),
    piece('pavilion.light.rocker',[80.853,1.20,20.37],[.016,.07,.055],'white',false,'box',undefined,pavilion),
  ];
  for(const pid of lightParts){const p=world.pieces.find(p=>p.id===pid)!;p.parent=pavilionLight;p.role='FUNCTIONAL';}
  world.entities.push({id:pavilionLight,zone:pavilion,kind:'light',label:'Lampu paviliun',position:[80.853,1.20,20.37],
    pieces:lightParts,effect:'light',initial:0,detail:'Sakelar pada tiang barat mengendalikan lampu langit-langit paviliun.'});
  // Sculptural planters and compact native foliage proxies. Only the
  // planter bases and trunks have collision; foliage uses sparse meshes.
  function tree(id:string,x:number,z:number){
    piece(id+'.planter',[x,.13,z],[1.44,.26,1.44],'aStone',true,'cylinder','stone');
    piece(id+'.soil',[x,.275,z],[1.22,.035,1.22],'soil',false,'cylinder');
    piece(id+'.stem',[x,1.43,z],[.22,2.35,.22],'garden.trunk',true,'cylinder','wood');
    for(const [i,dx,dy,dz,s] of [[0,0,0,0,1.3],[1,.48,.15,.1,.98],[2,-.38,.12,-.3,.90],[3,.1,.45,.34,.80]] as const)
      piece(id+'.crown.'+i,[x+dx,2.77+dy,z+dz],[s,.75,s],'garden.canopy',false,'sphere');
  }
  tree('tree.north',82.9,14.6);
  tree('tree.south',82.9,28.65);
  for(const [i,x,z] of [[0,77.1,18.1],[1,77.1,23.6],[2,83.1,17.7],[3,83.1,26.75]] as const){
    piece('plant.'+i+'.pot',[x,.18,z],[.8,.36,.8],'aStone',true,'cylinder','stone');
    piece('plant.'+i+'.foliage',[x,.66,z],[.85,.70,.85],'garden.canopy',false,'sphere');
  }
  // Match the residence's emissive diffuser and glare shield; these are
  // automatic dusk fixtures, sharing the atmosphere's bounded light pool.
  for(const [i,z] of [[0,14.0],[1,20.2],[2,29.0]] as const){
    const x=77.15;
    const ids=[
      piece('lamp.'+i+'.base',[x,.25,z],[.29,.50,.29],'aRoofEdge',true,'box','metal'),
      piece('lamp.'+i+'.pole',[x,1.95,z],[.105,3.4,.105],'bronze',true,'cylinder','metal'),
      piece('lamp.'+i+'.hood',[x+.24,3.68,z],[.59,.10,.28],'aRoofEdge'),
      piece('lamp.'+i+'.diffuser',[x+.34,3.60,z],[.33,.055,.21],'aSignal'),
    ];
    world.entities.push({id:prefix+'lamp.inspect.'+i,zone:park,kind:'inspect',label:'Lampu taman',position:[x,1.4,z],pieces:ids,detail:'Tiang dengan pelindung silau dan diffuser hangat.'});
  }
  // Street fixtures sit in the exterior verge, never in a driving lane,
  // pedestrian spine, driveway, or gate opening. The existing light pool
  // automatically selects nearby diffusers at dusk; no per-pole light object.
  const roadside:readonly (readonly [number,number,number,number])[]=[
    [40.8,-20,1,0],[40.8,-4,1,0],[40.8,12,1,0],[40.8,43,1,0],
    [107.2,-20,-1,0],[107.2,-4,-1,0],[107.2,12,-1,0],[107.2,43,-1,0],
    [60,-33.2,0,1],[76,-33.2,0,1],[92,-33.2,0,1],
    [60,59.2,0,-1],[76,59.2,0,-1],[92,59.2,0,-1],
  ];
  roadside.forEach(([x,z,dx,dz],i)=>{
    const root='estate.streetlamp.'+i,zone='EXT_ESTATE';
    const ids:string[]=[];
    function add(suffix:string,p:V3,size:V3,material:string,collider=false,shape:Piece['shape']='box'){
      const id=root+'.'+suffix;ids.push(id);
      world.pieces.push({id,zone,position:p,size,material,collider,shape,role:'STATIC_STRUCTURE'});
    }
    add('base',[x,.19,z],[.35,.38,.35],'aRoofEdge',true);
    add('pole',[x,1.99,z],[.12,3.6,.12],'bronze',true,'cylinder');
    add('hood',[x+dx*.48,3.83,z+dz*.48],dx?[1.1,.12,.3]:[.30,.12,1.1],'aRoofEdge');
    add('diffuser',[x+dx*.78,3.75,z+dz*.78],dx?[.42,.06,.24]:[.24,.06,.42],'aSignal');
    world.entities.push({id:'estate.streetlamp.inspect.'+i,zone,kind:'inspect',label:'Lampu jalan',position:[x,1.4,z],pieces:ids,detail:'Lampu jalan otomatis aktif mulai senja.'});
  });
}
