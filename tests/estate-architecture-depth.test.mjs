import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildWorld} from '../src/world/index.ts';
import {ESTATE_LAYOUT} from '../src/world/estate.ts';
import {ESTATE_HOME_ASSIGNMENTS} from '../src/world/estate-homes/index.ts';
import {SceneIndex,RADIUS,HEIGHT,STEP} from '../src/game/scene.ts';
import {Walker} from '../src/game/player.ts';
import {defaults} from '../src/contract.ts';
import {createEstateLOD} from '../src/art/visuals/estate-lod.ts';

const near=(a,b,label)=>assert.ok(Math.abs(a-b)<.001,label+': '+a+' != '+b);
const plans={
 A:{rooms:['LIVING','BEDROOM','KITCHEN','BATH'],doors:[['entry',0,1.38,1.8],['bedroom-door',-2.95,1.33,-3.65],['bath-door',4.55,1.33,-3.65]],floor:'foundation',roof:'roof-slab',rear:/^rear-wall$/,side:/^(west|east)-wall$/,glass:/^(west|east|rear)-wall-glass$/,target:'BEDROOM',depth:-8.05,front:[0,1.8]},
 B:{rooms:['LIVING','SUITE','DINING','COURT','SERVICE','BATH'],doors:[['interior-suite',-4.075,1.18,-3.45],['interior-dining',4.075,1.18,-3.45],['court-entry',0,1.18,-3.45],['rear-service',0,1.18,-6.85],['rear-exit',0,1.18,-8.98],['guest-bath',4.32,1.18,-7.89]],floor:'rear-service-floor',roof:'pavilion-roof',rear:/^rear-wall(?:-left|-right)?$/,side:/^(living-(left|right)|suite-outer|dining-outer)(-return)?$/,glass:/^(rear|side)-window-glass$/,target:'SERVICE',depth:-7.5,front:[0,-3.45]},
 C:{rooms:['VERANDA','LIVING','BEDROOM','BATH','KITCHEN','SERVICE'],doors:[['masuk',1,1.15,.35],['kamar',3.94,1.15,-2.8],['mandi',-3.86,1.15,-4.15]],floor:'interior-floor',roof:'roof-main',rear:/^back-wall$/,side:/^side-(solid|base|top)$/,glass:/^(back-wall|side-glass)$/,target:'SERVICE',depth:-7.68,front:[1,.35]},
};
function context(w,id,type,facing){
 const [,rect]=ESTATE_LAYOUT.plots.find(([key])=>key===id);
 const cx=(rect[0]+rect[1])/2,cz=(rect[2]+rect[3])/2,sign=facing==='west'?1:-1;
 const local=([x,y,z])=>[sign*(z-cz),y,-sign*(x-cx)];
 const world=([x,y,z])=>[cx-sign*z,y,cz+sign*x];
 const prefix='villa.'+id+'.';
 const pieces=w.pieces.filter(p=>p.id.startsWith(prefix));
 const stem=p=>p.id.slice(prefix.length).replace(/\.\d+$/,'');
 const ext=p=>{const [x,y,z]=local(p.position),[d,h,s]=p.size;return {min:[x-s/2,y-h/2,z-d/2],max:[x+s/2,y+h/2,z+d/2]};};
 const find=name=>{const p=pieces.find(p=>stem(p)===name);assert.ok(p,id+' missing '+name);return p;};
 return {id,rect,local,world,prefix,pieces,stem,ext,find,plan:plans[type]};
}
const interior=(p,min,max,m=.3)=>[0,2].every(i=>p[i]>=min[i]+m&&p[i]<=max[i]-m);

test('Depth overhaul keeps all villa room/door identities and exact native approach geometry; new structural shell fits rear setback',()=>{
 const w=buildWorld();
 for(const [id,type,facing] of ESTATE_HOME_ASSIGNMENTS){
  const c=context(w,id,type,facing),{plan,ext,pieces,rect,prefix,local,find,stem}=c;
  const zones=w.zones.filter(z=>z.id.startsWith('VILLA_'+id+'_')&&!z.id.includes('_UPPER_'));
  assert.deepEqual(zones.map(z=>z.id.slice(('VILLA_'+id+'_').length)).sort(),[...plan.rooms].sort(),id);
  assert.ok(zones.every(z=>z.floor===0),id+' unsupported extra floor');
  const doors=w.entities.filter(e=>e.id.startsWith(prefix+'door.')&&!e.id.includes('.door.upper-'));
  assert.equal(doors.length,plan.doors.length,id);
  for(const [name,x,y,z] of plan.doors){
   const e=doors.find(e=>e.id===prefix+'door.'+name);assert.ok(e,id+' lost '+name);
   local(e.position).forEach((n,i)=>near(n,[x,y,z][i],e.id));
   assert.equal(e.kind,'hinge');
  }
  for(const [name,x,width,z1,z2] of [['walk',1,2.2,2.1,10.5],['drive',-4.5,3.2,3.5,10.5]]){
   const p=pieces.find(p=>p.id===prefix+'arrival.'+name);
   assert.ok(p?.collider&&p.surface,id+' native approach '+name);
   const bb=ext(p);near(bb.min[0],x-width/2,name);near(bb.max[0],x+width/2,name);
   near(bb.min[2],z1,name);near(bb.max[2],z2,name);
  }
  for(const p of pieces){
   const [x,,z]=p.position,[sx,,sz]=p.size;
   assert.ok(x-sx/2>=rect[0]-.001&&x+sx/2<=rect[1]+.001&&z-sz/2>=rect[2]-.001&&z+sz/2<=rect[3]+.001,p.id+' outside plot');
  }
  const floor=find(plan.floor),roof=find(plan.roof);
  assert.ok(floor.collider&&floor.surface,id+' unsupported rear floor');
  assert.ok(ext(floor).min[2]<=-9.09,id+' floor has not deepened');
  assert.ok(ext(roof).min[2]<=-9.09&&ext(roof).min[2]>=-9.201,id+' roof rear setback');
  assert.ok(ext(roof).min[2]<=ext(floor).min[2]+.001,id+' rear roof gap');
  assert.ok(roof.size[0]>5.5&&roof.size[2]>11,id+' roof lacks real volume');
  const rear=pieces.filter(p=>plan.rear.test(stem(p))&&p.material!=='glass');
  const side=pieces.filter(p=>plan.side.test(stem(p)));
  assert.ok(rear.length>=4&&side.length>=4,id+' missing segmented masonry');
  assert.ok(rear.every(p=>p.collider&&p.size[0]>=.199)&&side.every(p=>p.collider&&p.size[2]>=.199),id+' thin or nonphysical masonry');
  const glass=pieces.filter(p=>plan.glass.test(stem(p))&&p.material==='glass');
  assert.ok(glass.length>=5&&glass.every(p=>p.collider&&Math.min(p.size[0],p.size[2])<=.071),id+' fake or unsealed glazing');
  assert.ok(pieces.filter(p=>/reveal-(left|right|head|base)$/.test(stem(p))).length>=16,id+' missing window reveal depth');
  assert.ok(pieces.some(p=>stem(p).endsWith('downpipe'))&&pieces.some(p=>stem(p).endsWith('gutter-bed')),id+' missing real roof drainage');
  // Glass replaces masonry in the opening, rather than residing inside a solid wall.
  for(const g of glass){
   const gb=ext(g), walls=[...rear,...side];
   for(const wall of walls){
    const wb=ext(wall);
    const overlap=gb.min.map((v,i)=>Math.min(gb.max[i],wb.max[i])-Math.max(v,wb.min[i]));
    assert.ok(overlap.some(v=>v<.002),g.id+' opaque collision fills glazing '+wall.id);
   }
  }
 }
});

function walk(walker,scene,target){
 const p=walker.player.position,dt=1/60;
 walker.stop();
 for(let n=0;n<130;n++){
  const dx=target[0]-p[0],dz=target[2]-p[2],d=Math.hypot(dx,dz);
  if(d<.035)break;
  const scale=Math.min(1,d/.25)/d,before=p[1];
  walker.tick({right:dx*scale,forward:-dz*scale},dt,defaults,'clear');
  assert.ok(walker.player.grounded&&Math.abs(p[1]-before)<=STEP+.006,'lost floor at '+p);
  assert.ok(!scene.blocked(p,HEIGHT,RADIUS)&&scene.portableSafe(p),'native collision at '+p);
 }
 assert.ok(Math.hypot(target[0]-p[0],target[2]-p[2])<.055,'unreachable target '+target+' from '+p);
}

test('All six villas have genuinely walkable deep rear space through native openings, with robust arrival and support',()=>{
 const w=buildWorld();
 for(const [id,type,facing] of ESTATE_HOME_ASSIGNMENTS){
  const c=context(w,id,type,facing),{plan,world,local,prefix,rect}=c;
  const zone=w.zones.find(z=>z.id==='VILLA_'+id+'_'+plan.target);
  assert.ok(zone,id);
  const open=Object.fromEntries(w.entities.filter(e=>(e.kind==='hinge'||e.effect==='villa-drive-gate'||e.effect==='villa-ped-gate')&&e.id.startsWith(prefix)).map(e=>[e.id,{value:1,current:1}]));
  // Test starts on the real villa arrival walk; old full estate tests still
  // require traversing all rooms from the preserved original world spawn.
  const start=world([1,.075,6.5]);
  const scene=new SceneIndex({...w,spawn:start,spawnYaw:0},open);
  const walker=new Walker(scene,()=>{});
  walker.player.position[1]=scene.support(start).y;
  const step=.15,key=(a,b)=>a+','+b,loc=(a,b)=>[start[0]+a*step,start[2]+b*step];
  const point=(x,z)=>[x,scene.support([x,.12,z]).y,z];
  const safe=(x,z)=>{
   if(x<rect[0]||x>rect[1]||z<rect[2]||z>rect[3])return false;
   const native=point(x,z),paddingRadius=RADIUS+.045;
   // The padded cylinder reaches a legal step before the native foot does.
   // Match each collision radius to its support radius, rather than making
   // that normal floor transition an artificial wall. Native clearance is
   // still mandatory, and the selected route is replayed with Walker.
   if(scene.blocked(native,HEIGHT,RADIUS))return false;
   const paddedSupport=scene.support(native,paddingRadius).y;
   return !scene.blocked([x,paddedSupport,z],HEIGHT,paddingRadius);
  };
  const owns=pos=>{const s=scene.support(pos);return scene.zoneAt(pos)?.id===zone.id&&s.piece?.id.startsWith(prefix)&&Boolean(s.piece.surface);};
  assert.ok(safe(start[0],start[2]),id+' blocked approach');
  const queue=[[0,0]],parents=new Map([['0,0',null]]);
  let end;
  for(let i=0;i<queue.length;i++){
   const [a,b]=queue[i],[x,z]=loc(a,b),pos=point(x,z);
   if(interior(pos,zone.min,zone.max)&&local(pos)[2]<=plan.depth&&owns(pos)&&
     [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]].every(([dx,dz])=>owns(point(x+dx*.08,z+dz*.08)))){
     end=key(a,b);break;
   }
   for(const [da,db] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const next=key(a+da,b+db),[nx,nz]=loc(a+da,b+db);
    if(parents.has(next)||!safe(nx,nz)||!safe((x+nx)/2,(z+nz)/2))continue;
    parents.set(next,key(a,b));queue.push([a+da,b+db]);
   }
  }
  assert.ok(end,id+' no reachable, supported rear space '+zone.id);
  const route=[];
  for(let at=end;parents.get(at)!==null;at=parents.get(at))route.push(at.split(',').map(Number));
  for(const [a,b] of route.reverse())walk(walker,scene,point(...loc(a,b)));
  const pos=walker.player.position;
  assert.equal(scene.zoneAt(pos)?.id,zone.id,id);
  assert.ok(owns(pos)&&local(pos)[2]<=plan.depth+.055,id+' failed deep rear arrival');
  assert.ok(interior(pos,zone.min,zone.max,.245),id+' inadequate arrival margin');
 }
});

test('Actual instanced Low proxy contains every rear structural slab, roof and glass aperture without flattening courtyard',()=>{
 const w=buildWorld(),scene=new T.Scene(),camera=new T.PerspectiveCamera();
 const details=new Map(ESTATE_HOME_ASSIGNMENTS.map(([id])=>[id,new T.Group()]));
 for(const group of details.values())scene.add(group);
 const lod=createEstateLOD(scene,w,{},details);
 const root=scene.getObjectByName('Estate far proxies (render only)');
 camera.position.set(10000,2,10000);lod.update(camera,'low');
 assert.deepEqual(lod.stats,{near:0,far:6});
 const matrix=new T.Matrix4(),q=new T.Quaternion(),position=new T.Vector3(),size=new T.Vector3();
 for(const [id,type,facing] of ESTATE_HOME_ASSIGNMENTS){
  const c=context(w,id,type,facing),{plan,find,stem,pieces,local}=c;
  const proxy=root.getObjectByName('Estate LOD '+id),instances=[];
  assert.ok(proxy.visible&&!details.get(id).visible,id);
  for(const batch of proxy.children){
   assert.ok(batch instanceof T.InstancedMesh);
   for(let i=0;i<batch.count;i++){batch.getMatrixAt(i,matrix);matrix.decompose(position,q,size);instances.push({position:position.toArray(),size:size.toArray()});}
  }
  const has=p=>instances.some(i=>i.position.every((v,n)=>Math.abs(v-p.position[n])<.001)&&i.size.every((v,n)=>Math.abs(v-p.size[n])<.001));
  for(const p of [find(plan.floor),find(plan.roof),...pieces.filter(p=>plan.glass.test(stem(p))&&p.material==='glass')])assert.ok(has(p),p.id+' missing far shell');
  assert.ok(instances.length<pieces.length,id+' full detail copied to proxy');
  if(type==='B'){
   // Open central court above head height must remain open in the coarse shell.
   const court=instances.filter(p=>{const [x,y,z]=local(p.position),[d,h,s]=p.size;return y+h/2>3&&Math.abs(x)<s/2&&z-d/2<-.2&&z+d/2>0;});
   assert.equal(court.length,0,id+' coarse roof covers courtyard');
  }
 }
 lod.update(camera,'high');assert.deepEqual(lod.stats,{near:6,far:0});
 assert.ok([...details.values()].every(g=>g.visible));
 lod.update(camera,'ultra');assert.deepEqual(lod.stats,{near:6,far:0});
 lod.dispose();
});
