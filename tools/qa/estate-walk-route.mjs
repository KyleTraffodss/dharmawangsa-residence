// QA-only pedestrian pilot. Geometry matches Residence.overlapsVehicle; native
// Walker/collision remains authoritative. Replan from each real DEV snapshot.
const STEP=.42, MARGIN=.10, RADIUS=13;
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const local=(p,v)=>{const dx=p[0]-v.position[0],dz=p[2]-v.position[2],c=Math.cos(v.yaw),s=Math.sin(v.yaw);return [dx*c-dz*s,dx*s+dz*c];};
const half=(v,pad=0)=>[(v.kind==='car'?.91:.34)+.285+pad,(v.kind==='car'?2.075:.95)+.285+pad];
export function walkVehicleOverlap(p,v,pad=0){
 if(Math.abs(p[1]-v.position[1])>=1.7)return false;
 const [x,z]=local(p,v),[w,l]=half(v,pad);return Math.abs(x)<w&&Math.abs(z)<l;
}
// Closed slab test is deliberately conservative: contact is not a route.
export function walkVehicleSegment(a,b,v,pad=0){
 if(Math.abs(a[1]-v.position[1])>=1.7&&Math.abs(b[1]-v.position[1])>=1.7)return false;
 const p=local(a,v),q=local(b,v),h=half(v,pad);let lo=0,hi=1;
 for(let i=0;i<2;i++){
  const d=q[i]-p[i];
  if(Math.abs(d)<1e-12){if(Math.abs(p[i])>h[i])return false;continue;}
  const r=(-h[i]-p[i])/d,t=(h[i]-p[i])/d;
  lo=Math.max(lo,Math.min(r,t));hi=Math.min(hi,Math.max(r,t));
  if(lo>hi)return false;
 }
 return true;
}
function clearance(p,v){
 const [x,z]=local(p,v),[w,l]=half(v);
 return Math.hypot(Math.max(0,Math.abs(x)-w),Math.max(0,Math.abs(z)-l));
}
function clear(a,b,actors,bounds){
 if(bounds&&(b[0]<bounds.minX||b[0]>bounds.maxX||b[2]<bounds.minZ||b[2]>bounds.maxZ))return false;
 for(const v of actors){
  if(walkVehicleSegment(a,b,v))return false;
  if(!walkVehicleSegment(a,b,v,MARGIN))continue;
  // At a contact edge the extra planning margin must not strand the actor.
  // An outward edge is permitted only when clearance never falls below
  // the starting value and increases along all sampled quarters.
  if(!walkVehicleOverlap(a,v,MARGIN))return false;
  let prev=clearance(a,v);
  for(let i=1;i<=4;i++){
   const t=i/4,p=[a[0]+(b[0]-a[0])*t,a[1],a[2]+(b[2]-a[2])*t],next=clearance(p,v);
   if(next<prev-1e-7||next<=clearance(a,v)+1e-7)return false;
   prev=next;
  }
 }
 return true;
}
function directions(yaw){const c=Math.cos(yaw),s=Math.sin(yaw);return {w:[-s,-c],s:[s,c],d:[c,-s],a:[-c,s]};}
function advance(p,vec,d){return [p[0]+vec[0]*d,p[1],p[2]+vec[1]*d];}
function direct(p,target,yaw,tolerance){
 const dx=target[0]-p[0],dz=target[2]-p[2],d=distance(p,target),f=-Math.sin(yaw)*dx-Math.cos(yaw)*dz,q=Math.cos(yaw)*dx-Math.sin(yaw)*dz;
 return {key:Math.abs(f)>Math.abs(q)?(f>0?'w':'s'):(q>0?'d':'a'),ms:Math.min(650,Math.max(tolerance<.15?22:80,d*(tolerance<.15?95:115)))};
}
// Returns one real keyboard pulse, never a position mutation or a skipped goal.
// Search at most 729 local grid nodes. Recompute on every observed move.
export function walkPilot(state,target,tolerance=.7){
 const p=state.position,yaw=state.yaw,dirs=directions(yaw);
 if(distance(p,target)<tolerance)return {done:true};
 const actors=(state.vehicles??[]).filter(v=>Math.abs(p[1]-v.position[1])<1.7&&distance(p,v.position)<9);
 const blockers=actors.filter(v=>walkVehicleSegment(p,target,v,MARGIN)).map(v=>v.id);
 const straight=direct(p,target,yaw,tolerance);
 const safeDirect=(a,move)=>clear(a,advance(a,dirs[move.key],Math.min(1.25,1.78*move.ms/1000+.09)),actors,state.bounds);
 if(clear(p,target,actors,state.bounds)&&safeDirect(p,straight))return {...straight,kind:'direct',blockers};
 // Vehicle-free paths retain the previous static navigation behavior; the
 // native engine still controls terrain. Do not invent an obstacle detour.
 if(!actors.length)return {...straight,kind:'direct',blockers};
 const axes=[['w',1,0],['s',-1,0],['d',0,1],['a',0,-1]];
 const pos=(f,r)=>[p[0]+STEP*(dirs.w[0]*f+dirs.d[0]*r),p[1],p[2]+STEP*(dirs.w[1]*f+dirs.d[1]*r)];
 const queue=[{f:0,r:0,g:0,h:distance(p,target),first:null,path:[]}],seen=new Map([['0,0',0]]);
 let visited=0;
 while(queue.length&&visited<729){
  queue.sort((a,b)=>a.g+a.h-b.g-b.h||a.h-b.h);
  const n=queue.shift(),a=pos(n.f,n.r);visited++;
  const goal=distance(a,target)<tolerance;
  const next=direct(a,target,yaw,tolerance);
  if(n.first&&(goal||(clear(a,target,actors,state.bounds)&&safeDirect(a,next))))return {key:n.first,ms:180,kind:'detour',blockers,path:n.path,visited};
  for(const [k,df,dr] of axes){
   const f=n.f+df,r=n.r+dr,id=f+','+r,g=n.g+STEP;
   if(Math.abs(f)>RADIUS||Math.abs(r)>RADIUS||(seen.has(id)&&seen.get(id)<=g+1e-7))continue;
   const b=pos(f,r);
   if(!clear(a,b,actors,state.bounds))continue;
   seen.set(id,g);queue.push({f,r,g,h:distance(b,target),first:n.first??k,path:[...n.path,b]});
  }
 }
 return {kind:'wait',ms:180,blockers,visited,reason:'No bounded dynamic vehicle detour'};
}
