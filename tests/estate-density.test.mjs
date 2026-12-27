import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildWorld} from '../src/world/index.ts';
import {ESTATE_LAYOUT} from '../src/world/estate.ts';
import {ESTATE_HOME_ASSIGNMENTS} from '../src/world/estate-homes/index.ts';
import {ESTATE_DETAIL_LOTS,ESTATE_DETAIL_CLEARANCE,detailWorldPosition} from '../src/world/estate-details/layout.ts';
import {SceneIndex,HEIGHT,RADIUS,STEP} from '../src/game/scene.ts';
import {Walker} from '../src/game/player.ts';
import {vehicleDimensions,stepVehicle} from '../src/game/vehicles.ts';
import {Box} from '../src/game/geometry.ts';
import {defaults} from '../src/contract.ts';
import {assembleResidence,dynamicResolver,estateDetailKey} from '../src/render.ts';
import {createEstateLOD} from '../src/art/visuals/estate-lod.ts';
import {setupEstateLife} from '../src/art/visuals/estate-life.ts';
import {setupVisuals} from '../src/art/visuals.ts';

const near=(a,b,label,tol=.001)=>assert.ok(Math.abs(a-b)<=tol,label+': '+a+' != '+b);
const bounds=p=>({min:p.position.map((v,i)=>v-p.size[i]/2),max:p.position.map((v,i)=>v+p.size[i]/2)});
const overlap=(a,b,i)=>Math.min(a.max[i],b.max[i])-Math.max(a.min[i],b.min[i]);
const touching=(a,b,tol=.012)=>[0,1,2].every(i=>overlap(a,b,i)>=-tol);
const local=(lot,[x,y,z])=>{const s=lot.facing==='west'?1:-1;return [s*(z-lot.centerZ),y,-s*(x-lot.centerX)];};
const localBounds=(lot,p)=>bounds({position:local(lot,p.position),size:[p.size[2],p.size[1],p.size[0]]});
const front=p=>/^villa\.\d{2}\.detail-front-/.test(p.id)&&p.zone.startsWith('EXT_ESTATE_PLOT_');
const service=p=>/^villa\.\d{2}\.detail-service-/.test(p.id)&&p.zone.startsWith('EXT_ESTATE_PLOT_');
const infrastructure=p=>p.id.startsWith('estate.detail.');
const density=p=>front(p)||service(p)||infrastructure(p);
const inside=(bb,rect)=>bb.min[0]>=rect[0]-.001&&bb.max[0]<=rect[1]+.001&&bb.min[2]>=rect[2]-.001&&bb.max[2]<=rect[3]+.001;

test('Detail layout reuses all native plots and clear approaches; physical frontages and mounted services have valid support and IDs',()=>{
 const w=buildWorld(),all=w.pieces;
 assert.deepEqual(w.spawn,[0,0,19]);
 assert.equal(w.spawnYaw,0);
 assert.equal(new Set(all.map(p=>p.id)).size,all.length,'duplicate native piece');
 assert.equal(new Set(w.entities.map(e=>e.id)).size,w.entities.length,'duplicate entity');
 assert.ok(!w.entities.some(e=>density(e)),'static hardware must not masquerade as functioning entity');
 assert.deepEqual(ESTATE_DETAIL_LOTS.map(l=>[l.id,l.type,l.facing]),ESTATE_HOME_ASSIGNMENTS);
 assert.equal(all.filter(front).length,371);
 assert.equal(all.filter(p=>front(p)&&p.collider).length,81);
 assert.equal(all.filter(service).length,144);
 // Only the new frontage/utility generators own this explicit namespace;
 // pre-existing architectural front/service stems keep their original IDs.
 const exactNamespace=p=>/^villa\.\d{2}\.detail-(front|service)-[a-z0-9-]+\.001$/.test(p.id);
 const reserved=all.filter(p=>/^villa\.\d{2}\.detail-(front|service)-/.test(p.id));
 assert.equal(reserved.length,515);
 assert.ok(reserved.every(p=>exactNamespace(p)&& (front(p)||service(p))), 'stray detail namespace piece or wrong exterior zone');
 assert.ok(!all.some(p=>/^villa\.\d{2}\.(front|service)-/.test(p.id)&&p.zone.startsWith('EXT_ESTATE_PLOT_')), 'new detail slipped into core architectural namespace');
 assert.ok(all.some(p=>/^villa\.01\.front-curtain\.\d+$/.test(p.id)&&!density(p)), 'existing structural front-curtain lost or reclassified');
 assert.ok(all.some(p=>/^villa\.03\.service-shelf\.\d+$/.test(p.id)&&!density(p)), 'existing structural service-shelf lost or reclassified');
 assert.deepEqual(buildWorld().pieces.filter(p=>front(p)||service(p)),reserved,'detail generation changed between builds');
 const familyDetails=new Map();
 for(const lot of ESTATE_DETAIL_LOTS){
  const [,rect]=ESTATE_LAYOUT.plots.find(([id])=>id===lot.id),prefix='villa.'+lot.id+'.';
  const plot=all.filter(p=>p.id.startsWith(prefix));
  const f=plot.filter(front),s=plot.filter(service);
  near(lot.centerX,(rect[0]+rect[1])/2,lot.id);near(lot.centerZ,(rect[2]+rect[3])/2,lot.id);
  near(lot.halfWidth,(rect[3]-rect[2])/2,lot.id);near(lot.halfDepth,(rect[1]-rect[0])/2,lot.id);
  const identity=local(lot,detailWorldPosition(lot,[1,.075,7]));
  identity.forEach((v,i)=>near(v,[1,.075,7][i],lot.id+' transform'));
  assert.equal(f.length,[56,62,62,63,63,65][lot.seed-1],lot.id+' frontage count');
  assert.equal(f.filter(p=>p.collider).length,lot.seed%2===0?14:13,lot.id+' frontage collider count');
  assert.equal(s.length,24,lot.id+' utility count');
  const companion=f.some(p=>p.id===prefix+'detail-front-planter-companion.001');
  assert.equal(companion,lot.seed%2===0,lot.id+' companion planter variation');
  const digits=f.filter(p=>p.id.startsWith(prefix+'detail-front-house-digit-')).map(p=>p.id.slice(prefix.length)).sort();
  const backing=s.find(p=>p.id===prefix+'detail-service-ac-backing.001');
  assert.ok(backing,lot.id+' missing native AC backing');
  const acSide=Math.sign(local(lot,backing.position)[0]);
  assert.equal(acSide,lot.seed%2===0?1:-1,lot.id+' utility wall side variation');
  const sameFamily=familyDetails.get(lot.type);
  if(sameFamily){
   assert.notDeepEqual(digits,sameFamily.digits,lot.id+' same-family house number repeated');
   assert.notEqual(companion,sameFamily.companion,lot.id+' same-family planter profile repeated');
   assert.notEqual(acSide,sameFamily.acSide,lot.id+' same-family service orientation repeated');
  }else familyDetails.set(lot.type,{digits,companion,acSide});
  for(const p of [...f,...s]){
   assert.equal(p.zone,lot.zone,p.id);
   assert.ok(inside(bounds(p),rect),p.id+' outside actual plot');
   assert.ok(p.size.every(v=>Number.isFinite(v)&&v>0)&&p.position.every(Number.isFinite),p.id+' invalid geometry');
   assert.ok(w.palette[p.material],p.id+' unknown shared material');
   assert.equal(estateDetailKey(p),lot.id,p.id+' lost native villa render group');
   assert.equal(p.role,'STATIC_STRUCTURE');
  }
  for(const p of f){
   const bb=localBounds(lot,p);
   assert.ok(bb.min[2]>=ESTATE_DETAIL_CLEARANCE.frontageMinZ-.001,p.id+' too far inward');
   for(const corridor of [ESTATE_DETAIL_CLEARANCE.walk,ESTATE_DETAIL_CLEARANCE.drive]){
    const overlapX=Math.min(bb.max[0],corridor.maxX)-Math.max(bb.min[0],corridor.minX);
    const overlapZ=Math.min(bb.max[2],corridor.maxZ)-Math.max(bb.min[2],corridor.minZ);
    assert.ok(overlapX<=.001||overlapZ<=.001,p.id+' physically/visually blocks reserved approach');
   }
   if(p.collider)assert.ok(bb.min[1]<=.001||f.some(q=>q!==p&&q.collider&&touching(bb,localBounds(lot,q))),p.id+' floating physical frontage');
  }
  const shell=plot.filter(p=>p.collider&&!density(p)&&p.material!=='glass');
  for(const p of s){
   const bb=localBounds(lot,p);
   assert.ok(!p.collider&&!p.surface,p.id+' utility obstructs a route');
   assert.ok(bb.min[2]>-lot.halfDepth+1.3-.001&&bb.max[2]<2,p.id+' service encroaches door/rear walk');
   assert.ok(lot.halfWidth-Math.max(Math.abs(bb.min[0]),Math.abs(bb.max[0]))>=1.2-.001,p.id+' side clearance');
  }
  // The AC backing and meter enclosure directly contact masonry; connected
  // projecting accessories are not independent floating boxes.
  for(const stem of ['detail-service-ac-backing','detail-service-meter-enclosure']){
   const p=s.find(q=>q.id.startsWith(prefix+stem+'.'));
   assert.ok(p,lot.id+' missing '+stem);
   assert.ok(shell.some(q=>touching(bounds(p),bounds(q),.025)),p.id+' not attached to structural shell');
  }
  const splash=s.find(q=>q.id.startsWith(prefix+'detail-service-condensate-splash-pad.'));
  assert.ok(splash);near(bounds(splash).min[1],0,splash.id+' grounded drain');
  for(const [name,x,width,z1,z2] of [['walk',1,2.2,2.1,10.5],['drive',-4.5,3.2,3.5,10.5]]){
   const p=plot.find(q=>q.id===prefix+'arrival.'+name),bb=localBounds(lot,p);
   assert.ok(p.collider&&p.surface,p.id);near(bb.min[0],x-width/2,p.id);near(bb.max[0],x+width/2,p.id);
   near(bb.min[2],z1,p.id);near(bb.max[2],z2,p.id);near(bb.max[1],.075,p.id);
  }
  if(lot.type==='B'){
   const liners=plot.filter(p=>/-head-liner\./.test(p.id));
   assert.equal(liners.length,5);
   for(const p of liners){
    const bb=localBounds(lot,p);
    assert.ok(!p.collider,p.id+' door liner blocks native collision');
    near(bb.min[1],2.25,p.id+' bottom');near(bb.max[1],2.34,p.id+' top');
    const leaf=plot.find(q=>/\.door-/.test(q.id)&&Math.abs(q.position[0]-p.position[0])<.001&&Math.abs(q.position[2]-p.position[2])<.001);
    assert.ok(leaf,p.id+' unmatched leaf');near(bb.min[1]-bounds(leaf).max[1],.002,p.id+' leaf clearance');
   }
  }
 }
});

test('Native walkway and car/motor sweeps cross the decorated frontages from real supporting road/sidewalk to plot pads',()=>{
 const w=buildWorld(),initialGates=Object.fromEntries(w.entities.filter(e=>e.effect==='villa-drive-gate'||e.effect==='villa-ped-gate').map(e=>[e.id,{value:e.initial,current:e.initial}])),scene=new SceneIndex(w,initialGates);
 for(const lot of ESTATE_DETAIL_LOTS){
  const start=detailWorldPosition(lot,[1,.075,11.4]),target=detailWorldPosition(lot,[1,.075,6.5]);
  const walkingScene=new SceneIndex({...w,spawn:start,spawnYaw:0},initialGates);
  const walker=new Walker(walkingScene,()=>{}),p=walker.player.position;
  for(let n=0;n<300&&Math.hypot(target[0]-p[0],target[2]-p[2])>.04;n++){
   const dx=target[0]-p[0],dz=target[2]-p[2],d=Math.hypot(dx,dz),scale=Math.min(1,d/.25)/d,y=p[1];
   walker.tick({right:dx*scale,forward:-dz*scale},1/60,defaults,'clear');
   assert.ok(walker.player.grounded&&Math.abs(p[1]-y)<=STEP+.006,lot.id+' lost support '+p);
   assert.ok(walkingScene.support(p).piece&&!walkingScene.blocked(p,HEIGHT,RADIUS)&&walkingScene.portableSafe(p),lot.id+' native walk contact '+p);
  }
  assert.ok(Math.hypot(target[0]-p[0],target[2]-p[2])<.055,lot.id+' blocked sidewalk-to-door approach');
  for(const kind of ['car','motor']){
   const d=vehicleDimensions(kind),yaw=lot.facing==='west'?-Math.PI/2:Math.PI/2;
   const v={id:'density-test-'+kind,kind,position:detailWorldPosition(lot,[-4.5,0,15]),yaw,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:true};
   for(let n=0;n<500&&local(lot,v.position)[2]>7.8;n++){
    stepVehicle(v,{forward:.18},1/60,scene,[]);
    assert.ok(v.position.every(Number.isFinite)&&v.position[1]>=-.001&&v.position[1]<=.076,lot.id+' '+kind+' invalid ground');
    const body=new Box({id:v.id,zone:'',position:[v.position[0],v.position[1]+(d.height+.096)/2,v.position[2]],size:[d.width,d.height-.096,d.length],rotation:[0,v.yaw,0],material:'',collider:true});
    for(const b of scene.around(v.position[0],v.position[2],Math.hypot(d.width/2,d.length/2)+.25))if(b.piece.collider)assert.ok(!body.overlaps(b,.001),lot.id+' '+kind+' swept penetration '+b.piece.id);
   }
   const arrived=local(lot,v.position);
   assert.ok(arrived[2]<=7.8,lot.id+' '+kind+' blocked driveway from road: '+arrived);
   near(arrived[0],-4.5,lot.id+' '+kind+' drift');
   near(arrived[1],.075,lot.id+' '+kind+' driveway support');
  }
 }
});

test('Road utility overlays sit on preserved native road and walk slabs, not floating or raised collision barriers',()=>{
 const w=buildWorld(),items=w.pieces.filter(infrastructure);
 assert.equal(items.length,530); // 42 drain + 8 utility frames are four real border pieces each
 for(const [name,rect] of ESTATE_LAYOUT.roads){
  const road=w.pieces.find(p=>p.id.startsWith('estate.road.')&&p.zone==='EXT_ESTATE_ROAD_'+name);
  assert.ok(road?.collider&&road.surface==='asphalt');
  const bb=bounds(road);
  near(bb.min[0],rect[0],name);near(bb.max[0],rect[1],name);near(bb.min[2],rect[2],name);near(bb.max[2],rect[3],name);near(bb.max[1],0,name);
 }
 const supports=w.pieces.filter(p=>p.collider&&/^estate\.(road|walk)\./.test(p.id));
 for(const p of items){
  const bb=bounds(p);
  assert.ok(!p.collider&&!p.surface&&p.size.every(v=>v>0)&&w.palette[p.material],p.id+' invalid detail');
  if(p.id.includes('.parking.sign.'))continue;
  const walk=p.zone==='EXT_ESTATE_WALK',top=walk?.075:0;
  const cap=p.id.includes('.kerb.cap.');
  if(cap)near(bb.max[1]-top,.014,p.id+' kerb reveal');
  assert.ok(bb.min[1]>=top-.001&&bb.max[1]>top&&bb.max[1]<=top+(cap?.0141:walk?.0031:.0101),p.id+' raised, sunken or coplanar top');
  for(const x of [bb.min[0],p.position[0],bb.max[0]])for(const z of [bb.min[2],p.position[2],bb.max[2]])assert.ok(supports.some(q=>{
   const b=bounds(q);return Math.abs(b.max[1]-top)<.001&&x>=b.min[0]-.001&&x<=b.max[0]+.001&&z>=b.min[2]-.001&&z<=b.max[2]+.001;
  }),p.id+' unsupported horizontal footprint '+[x,z]);
 }
 // Reject overlapping same-height exposed surfaces; layered frames/recesses
 // at distinct vertical planes are valid. Touching tile edges are not overlap.
 const overlays=items.filter(p=>!p.id.includes('.parking.sign.'));
 for(let i=0;i<overlays.length;i++)for(let j=i+1;j<overlays.length;j++){
  const a=bounds(overlays[i]),b=bounds(overlays[j]);
  assert.ok(Math.abs(a.max[1]-b.max[1])>.0001||overlap(a,b,0)<=.001||overlap(a,b,2)<=.001,overlays[i].id+' coplanar top overlap '+overlays[j].id);
 }
 const foot=items.find(p=>p.id.includes('.parking.sign.foot.'));
 assert.ok(foot);near(bounds(foot).min[1],0,'parking sign grounded');
 assert.ok(w.pieces.some(p=>p.id.startsWith('estate.common.')&&inside(bounds(foot),[bounds(p).min[0],bounds(p).max[0],bounds(p).min[2],bounds(p).max[2]])),'parking sign outside native lawn');
});

test('Actual density batches and curved garden geometry remain bounded, shared, and Low distance-cullable while High stays complete',()=>{
 const w=buildWorld(),pieces=w.pieces.filter(density),scene=new T.Scene(),camera=new T.PerspectiveCamera();
 const fixture={...w,pieces,entities:[]},materials=Object.fromEntries([...new Set(pieces.map(p=>p.material))].map(id=>[id,new T.MeshStandardMaterial({color:w.palette[id]?.color??'#ccc'})]));
 const {resolve,dynamic}=dynamicResolver(fixture);
 const native=assembleResidence(scene,fixture,materials,resolve,dynamic);
 const lod=createEstateLOD(scene,w,materials,native.details);
 const life=setupEstateLife(scene);
 try{
  assert.equal(native.stats.submitted,pieces.length);
  assert.ok(native.stats.draws<=Math.ceil(pieces.length/3),JSON.stringify(native.stats)+' too many density-only structural draws');
  assert.equal(native.stats.moving,0);assert.equal(native.details.size,6);
  assert.equal(life.stats.plots,6);assert.equal(life.stats.meshes,6);assert.ok(life.stats.triangles>10000&&life.stats.triangles<20000);
  assert.equal(life.stats.mergedMeshes,312);assert.equal(life.stats.drawCallsSaved,306);
  const root=scene.getObjectByName('estate-life');assert.ok(root);
  scene.updateMatrixWorld(true);
  for(const lot of ESTATE_DETAIL_LOTS){
   const group=root.getObjectByName('estate-life.'+lot.id);assert.ok(group);
   assert.equal(group.children.length,1);
   const mesh=group.children[0];assert.ok(mesh instanceof T.Mesh&&mesh.material.vertexColors);
   const bb=new T.Box3().setFromObject(group);
   const corners=[local(lot,bb.min.toArray()),local(lot,bb.max.toArray())];
   const localMin=corners[0].map((v,i)=>Math.min(v,corners[1][i])),localMax=corners[0].map((v,i)=>Math.max(v,corners[1][i]));
   assert.ok(localMin[0]>=3-.001&&localMin[2]>=3.6-.001&&localMax[2]<=6.3+.001&&localMax[0]<=lot.halfWidth-.001,lot.id+' garden detail spills into passage');
   near(localMin[1],0,lot.id+' garden paving grounded',.003);
   assert.ok(localMax[1]>.4&&localMax[1]<1.2,lot.id+' no full three-dimensional objects');
  }
  camera.position.set(10000,2,10000);lod.update(camera,'low');life.update(camera,'low');
  assert.deepEqual(lod.stats,{near:0,far:6});assert.ok([...native.details.values()].every(g=>!g.visible));
  assert.ok(root.children.every(g=>!g.visible));
  const own=root.children[0],p=own.position;
  camera.position.set(p.x,p.y,p.z+21);life.update(camera,'low');assert.ok(own.visible);
  camera.position.set(p.x,p.y,p.z+24);life.update(camera,'low');assert.ok(own.visible,'Low exit hysteresis');
  camera.position.set(p.x,p.y,p.z+27);life.update(camera,'low');assert.equal(own.visible,false);
  camera.position.set(p.x,p.y,p.z+24);life.update(camera,'low');assert.equal(own.visible,false,'Low enter hysteresis');
  camera.position.set(10000,2,10000);lod.update(camera,'high');life.update(camera,'high');
  assert.deepEqual(lod.stats,{near:6,far:0});assert.ok([...native.details.values()].every(g=>g.visible));
  assert.ok(root.children.every(g=>g.visible));life.update(camera,'ultra');assert.ok(root.children.every(g=>g.visible));
 }finally{life.dispose();lod.dispose();native.dispose();for(const m of Object.values(materials))m.dispose();}
 assert.equal(scene.getObjectByName('estate-life'),undefined);
});

// Exercise the public visuals lifecycle, not a source-text assertion or a
// directly invoked estate-life helper. Renderer=null is the native CPU path.
test('Visuals owns estate life and honors only enabled Custom LOD through the public frame update',async()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera();
 const world={spawn:[0,0,0],spawnYaw:0,palette:{},pieces:[],entities:[],zones:[],stairs:[]};
 const visuals=setupVisuals(scene,null,world);
 try{
  await visuals.ready;
  const root=scene.getObjectByName('estate-life');
  assert.ok(root);
  assert.equal(scene.children.filter(o=>o.name==='estate-life').length,1);
  assert.equal(root.children.length,6);
  const own=root.children[0],p=own.position;
  const update=(quality,graphics)=>visuals.update({hour:12,weather:'clear',running:false},1/60,camera,quality,undefined,graphics);
  camera.position.set(p.x,p.y,p.z+20);
  update('low');assert.ok(own.visible,'Low preset near');
  update('low',{enabled:true,lodDistance:'near'});assert.equal(own.visible,false,'Custom near actually culls');
  camera.position.set(p.x,p.y,p.z+30);
  update('low',{enabled:true,lodDistance:'far'});assert.ok(own.visible,'Custom far actually restores detail');
  update('low',{enabled:false,lodDistance:'far'});assert.equal(own.visible,false,'disabled Custom restores Low threshold');
  camera.position.set(10000,2,10000);
  update('low',{enabled:true,lodDistance:'off'});assert.ok(root.children.every(g=>g.visible),'Custom off disables distance culling');
  update('low',{enabled:false,lodDistance:'off'});assert.ok(root.children.every(g=>!g.visible),'disabled off restores distance culling');
  update('high');assert.ok(root.children.every(g=>g.visible),'High retains detail');
  update('ultra',{enabled:true,lodDistance:'near'});assert.ok(root.children.every(g=>g.visible),'Ultra retains detail');
  assert.equal(scene.children.filter(o=>o.name==='estate-life').length,1,'updates cannot duplicate visual ownership');
 }finally{visuals.dispose();}
 assert.equal(scene.getObjectByName('estate-life'),undefined,'dispose removes owned root');
 visuals.dispose();
 assert.equal(scene.getObjectByName('estate-life'),undefined,'repeated dispose is safe');
});
