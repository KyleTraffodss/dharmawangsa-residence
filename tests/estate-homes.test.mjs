import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {ESTATE_LAYOUT} from '../src/world/estate.ts';
import {ESTATE_HOME_ASSIGNMENTS} from '../src/world/estate-homes/index.ts';
import {SceneIndex,RADIUS,STEP,HEIGHT} from '../src/game/scene.ts';
import {Walker} from '../src/game/player.ts';
import {defaults} from '../src/contract.ts';

const unique=(items,label)=>assert.equal(new Set(items.map(p=>p.id)).size,items.length,label);
const footprint=(w,id)=>w.pieces.filter(p=>p.id.startsWith('villa.'+id+'.')&&!p.id.includes('.arrival.'));
test('Six villas share three genuine plan families with unique native IDs and valid geometry',()=>{
 const w=buildWorld();
 unique(w.pieces,'duplicate piece');unique(w.entities,'duplicate entity');unique(w.zones,'duplicate zone');
 assert.deepEqual(w.spawn,[0,0,19]);
 assert.ok(w.entities.some(e=>e.id==='EXT_STREET-01'),'original gate removed');
 const signatures=new Map(),upperSignatures=new Set();
 for(const [id,type] of ESTATE_HOME_ASSIGNMENTS){
  const pieces=footprint(w,id), zones=w.zones.filter(z=>z.id.startsWith('VILLA_'+id+'_'));
  const entities=w.entities.filter(e=>e.id.startsWith('villa.'+id+'.'));
  assert.ok(pieces.length>=25,'missing house geometry '+id);
  assert.ok(zones.length>=3,'missing room zones '+id);
  assert.ok(entities.some(e=>e.kind==='hinge'),'missing hinged doors '+id);
  const [,rect]=ESTATE_LAYOUT.plots.find(([name])=>name===id);
  for(const p of pieces){
   assert.ok(w.palette[p.material],'unknown material '+p.id);
   assert.ok(w.zones.some(z=>z.id===p.zone),'unknown zone '+p.id);
   assert.ok(p.size.every(n=>Number.isFinite(n)&&n>0),'bad size '+p.id);
   assert.ok(p.position.every(Number.isFinite),'bad position '+p.id);
   assert.ok(p.position[0]-p.size[0]/2>=rect[0]-.001&&p.position[0]+p.size[0]/2<=rect[1]+.001&&p.position[2]-p.size[2]/2>=rect[2]-.001&&p.position[2]+p.size[2]/2<=rect[3]+.001,'piece outside lot '+p.id);
  }
  for(const e of entities)for(const piece of e.pieces??[])assert.ok(pieces.some(p=>p.id===piece),'unresolved entity piece '+piece);
  // Lot-specific density details are checked above; only native architecture must replicate.
  const structure=pieces.filter(p=>!p.id.startsWith('villa.'+id+'.detail-front-')&&!p.id.startsWith('villa.'+id+'.detail-service-')&&!p.id.startsWith('villa.'+id+'.detail-occupancy-')&&!p.id.startsWith('villa.'+id+'.detail-premium-')&&!p.id.startsWith('villa.'+id+'.upper-')&&!p.id.startsWith('villa.'+id+'.door-upper-')&&!p.id.startsWith('villa.'+id+'.pull-upper-')&&!p.id.startsWith('villa.'+id+'.detail-interior-'));
  // The verified three ground-level plans still reproduce exactly; the upper
  // storey is intentionally different for each villa, with depth and windows
  // on all four elevations instead of a generic second floor box.
  const upper=pieces.filter(p=>p.id.startsWith('villa.'+id+'.upper-'));
  const native=(p)=>[p.id.replace('villa.'+id+'.',''),p.size.join(','),p.material,!!p.collider,p.position[1]].join('|');
  const shells=upper.filter(p=>/-shell-(deck|roof|coping)\./.test(p.id));
  assert.equal(shells.length,9,id+' must have three articulated upper bays');
  assert.ok(shells.filter(p=>/-shell-roof\./.test(p.id)).every(p=>p.collider&&p.position[1]>6.45&&p.size[0]>4.5&&p.size[2]>2.5),id+' shallow or nonphysical roof');
  assert.ok(shells.filter(p=>/-shell-deck\./.test(p.id)).every(p=>p.collider&&p.surface&&Math.abs(p.position[1]+p.size[1]/2-3.72)<.0001),id+' missing upper floor deck');
  const panes=upper.filter(p=>/-shell-(front|rear|return-left|return-right)-glass\./.test(p.id));
  assert.equal(panes.length,12,id+' requires genuine openings at all elevations of each bay');
  assert.ok(panes.every(p=>p.collider&&p.material==='glass'&&Math.min(p.size[0],p.size[2])<.061&&p.size[1]>1.5),id+' nonphysical upper glazing');
  assert.equal(upper.filter(p=>/-interior-ceiling-light\./.test(p.id)).length,3,id+' unlit upper bays');
  assert.ok(upper.filter(p=>/-screen-front-fin\./.test(p.id)).length>=12,id+' missing articulated shading');
  const silhouette=shells.map(native).sort().join('\n');
  assert.ok(!upperSignatures.has(silhouette),id+' repeated upper architectural silhouette');
  upperSignatures.add(silhouette);
  assert.ok(structure.length>=25,'missing structural geometry '+id);
  const signature=structure.map(p=>[p.id.replace('villa.'+id+'.',''),p.size.join(','),p.material,!!p.collider].join('|')).sort().join('\n');
  if(signatures.has(type))assert.equal(signature,signatures.get(type),'family replication mismatch '+id);
  else signatures.set(type,signature);
 }
 assert.equal(ESTATE_HOME_ASSIGNMENTS.length,6);
 assert.equal(signatures.size,3);
 assert.equal(upperSignatures.size,6,'every villa has a distinct upper architecture');
 assert.equal(new Set(signatures.values()).size,3,'villa families are not distinct');
});

function advance(walker,scene,x,z){
 const p=walker.player.position,dt=1/60,start=Math.hypot(x-p[0],z-p[2]);
 walker.stop();
 for(let i=0;i<Math.ceil((start/1.78+3)*60);i++){
  const dx=x-p[0],dz=z-p[2],d=Math.hypot(dx,dz);
  if(d<.055)break;
  const scale=Math.min(1,d/.25)/d, before=p[1];
  walker.tick({right:dx*scale,forward:-dz*scale},dt,defaults,'clear');
  assert.ok(scene.portableSafe(p),'outside bounds '+p);
  assert.ok(walker.player.grounded,'lost support '+p);
  assert.ok(Math.abs(p[1]-before)<=STEP+.006,'step too high '+p);
  assert.ok(!scene.blocked(p,HEIGHT,RADIUS),'collision '+p);
 }
 assert.ok(Math.hypot(x-p[0],z-p[2])<.08,'unreachable '+[x,z]+' from '+p);
}

// Grid only plans; every selected segment is played with the actual Walker.
function routeToRoom(walker,scene,rect,zone,id,facing){
 const p=walker.player.position,origin=[p[0],p[2]],step=.3;
 const limits=[facing==='west'?45:rect[0],facing==='east'?103:rect[1],rect[2]-.2,rect[3]+.2];
 const loc=(a,b)=>[origin[0]+a*step,origin[1]+b*step];
 const point=(x,z)=>{const support=scene.support([x,.12,z]);return [x,support.y,z];};
 const safe=(x,z)=>{
  if(x<limits[0]||x>limits[1]||z<limits[2]||z>limits[3])return false;
  const native=point(x,z),paddingRadius=RADIUS+.035;
  // Match support to each collision cylinder: legal step edges can enter
  // padded reach before native reach. Native clearance remains mandatory.
  if(scene.blocked(native,HEIGHT,RADIUS))return false;
  const paddedSupport=scene.support(native,paddingRadius).y;
  return !scene.blocked([x,paddedSupport,z],HEIGHT,paddingRadius);
 };
 const key=(a,b)=>a+','+b;
 const queue=[[0,0]],parents=new Map([['0,0',null]]);
 let end;
 for(let i=0;i<queue.length;i++){
  const [a,b]=queue[i], [x,z]=loc(a,b), pos=point(x,z);
  const s=scene.support(pos);
  // Advance has a .055 m stopping tolerance (and .08 m final assertion).
  // A boundary-adjacent planner sample would therefore not prove actual arrival.
  // Require a robust interior destination with native zone ownership and floor support
  // throughout a tolerance ring, including nested room-zone boundaries.
  const margin=.30;
  const interior=x>=zone.min[0]+margin&&x<=zone.max[0]-margin&&z>=zone.min[2]+margin&&z<=zone.max[2]-margin;
  const ownsFloor=(px,pz)=>{
   const sample=point(px,pz),floor=scene.support(sample);
   return scene.zoneAt(sample)?.id===zone.id&&floor.piece?.id.startsWith('villa.'+id+'.')&&Boolean(floor.piece.surface);
  };
  const tolerance=.08;
  if(interior&&scene.zoneAt(pos)?.id===zone.id&&s.piece?.id.startsWith('villa.'+id+'.')&&s.piece.surface&&
    [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]].every(([dx,dz])=>ownsFloor(x+dx*tolerance,z+dz*tolerance))){end=key(a,b);break;}
  for(const [da,db] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const next=key(a+da,b+db),[nx,nz]=loc(a+da,b+db);
   if(parents.has(next)||!safe(nx,nz)||!safe((x+nx)/2,(z+nz)/2))continue;
   parents.set(next,key(a,b));queue.push([a+da,b+db]);
  }
 }
 assert.ok(end,'no walkable supported tile in '+zone.id);
 const path=[];
 for(let at=end;parents.get(at)!==null;at=parents.get(at))path.push(at.split(',').map(Number));
 path.reverse();
 for(const [a,b] of path)advance(walker,scene,...loc(a,b));
 assert.equal(scene.zoneAt(walker.player.position)?.id,zone.id);
 assert.ok(scene.support(walker.player.position).piece?.id.startsWith('villa.'+id+'.'),'not on villa floor '+zone.id);
}

for(const [id,type,facing] of ESTATE_HOME_ASSIGNMENTS){
 test('Villa '+id+' type '+type+': real continuous Walker reaches all room zones through opened native doors',()=>{
  const w=buildWorld(),doors=w.entities.filter(e=>e.id.startsWith('villa.'+id+'.')&&e.kind==='hinge'&&!e.id.includes('.door.upper-'));
  const closed=new SceneIndex(w,{});
  assert.ok(doors.length>0,'no doors '+id);
  // Check that each door really obstructs traversal in its closed state.
  for(const e of doors){
   const foot=[e.position[0],0,e.position[2]];foot[1]=closed.support(foot).y;
   assert.ok(closed.blocked(foot,HEIGHT,RADIUS),'closed door is not solid '+e.id);
  }
  const gates=w.entities.filter(e=>e.effect==='villa-drive-gate'||e.effect==='villa-ped-gate');
  const scene=new SceneIndex(w,Object.fromEntries([...doors,...gates].map(e=>[e.id,{value:1,current:1}])));
  const walker=new Walker(scene,()=>{});
  const [,rect]=ESTATE_LAYOUT.plots.find(([name])=>name===id);
  const middle=(rect[2]+rect[3])/2;
  advance(walker,scene,45.5,19);
  if(facing==='east'){advance(walker,scene,45.5,-28.5);advance(walker,scene,102.5,-28.5);}
  advance(walker,scene,facing==='west'?45.5:102.5,middle);
  for(const zone of w.zones.filter(z=>z.id.startsWith('VILLA_'+id+'_')&&!z.id.includes('_UPPER_')))routeToRoom(walker,scene,rect,zone,id,facing);
 });
}
