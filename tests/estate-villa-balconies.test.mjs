import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {makeGame} from '../src/game/index.ts';
import {ESTATE_LAYOUT} from '../src/world/estate.ts';
import {ESTATE_HOME_ASSIGNMENTS} from '../src/world/estate-homes/index.ts';
import {PREMIUM_VILLA_BAYS} from '../src/world/estate-homes/premium.ts';
import {HEIGHT,RADIUS,STEP} from '../src/game/scene.ts';
import {aim,wait} from './qa/play.mjs';

function transform(id,facing){
  const [,r]=ESTATE_LAYOUT.plots.find(([key])=>key===id);
  const cx=(r[0]+r[1])/2,cz=(r[2]+r[3])/2,s=facing==='west'?1:-1;
  return ([x,y,z])=>[cx-s*z,y,cz+s*x];
}
function march(g,p,label){
  const pos=g.player.position,initial=Math.hypot(p[0]-pos[0],p[2]-pos[2]);g.stop();
  for(let i=0;i<Math.ceil((initial/1.1+2)*60);i++){
    const dx=p[0]-pos[0],dz=p[2]-pos[2],d=Math.hypot(dx,dz);if(d<.035)break;
    const scale=Math.min(1,d/.23)/d,c=Math.cos(g.player.yaw),s=Math.sin(g.player.yaw),old=pos[1];
    g.step(1/60,{right:(dx*c-dz*s)*scale,forward:(-dx*s-dz*c)*scale});
    assert.ok(g.player.grounded&&Math.abs(pos[1]-old)<STEP+.005&&!g.scene.blocked(pos,HEIGHT,RADIUS),label+' lost real floor or clearance '+pos);
  }
  assert.ok(Math.hypot(p[0]-pos[0],p[2]-pos[2])<.056,label+' path blocked '+pos+' to '+p);
}
test('All twelve villa balcony sliding doors, terraces and guards support native player use',async t=>{
  const world=buildWorld(),g=makeGame(world);t.after(()=>g.dispose());await g.ready;
  let count=0;
  for(const [id,,facing] of ESTATE_HOME_ASSIGNMENTS){
    const local=transform(id,facing),bays=PREMIUM_VILLA_BAYS[id];
    for(const [i,[l,r,b,f,h,stone,screen,side,balcony]] of bays.entries()){
      if(!balcony)continue;count++;
      const e=g.scene.byId.get('villa.'+id+'.upper-'+(i+1)+'-balcony-slider');
      assert.ok(e?.travel&&e.kind==='slider','missing physical door '+id+'/'+i);
      const label=e.id,zone='VILLA_'+id+'_UPPER_BALCONY_'+(i+1),deck=[1.25,1.32,1.28][(Number(id)+i)%3];
      const closed=local([r-.85,3.72,f-.10]);assert.ok(g.scene.blocked(closed,HEIGHT,RADIUS),label+' closed portal nonphysical');
      // Setup on the native room corridor already proven by stair traversal.
      assert.ok(g.teleport(local([r-.55,3.72,-6.30]),0),label+' room setup');
      assert.ok(Math.abs(g.player.position[1]-3.72)<.002);
      march(g,local([r-.55,3.72,f-.74]),label+' furnishing aisle');
      aim(g,g.scene.point(e));assert.equal(g.target?.id,e.id,label+' actual ray blocked');
      assert.ok(g.act('open').ok,label+' open failed');wait(g,1.65);
      assert.ok(g.objects[e.id].current>.98,label+' door did not slide');
      march(g,local([r-.55,3.72,f-.74]),label+' portal approach');
      march(g,local([r-.55,3.72,f+.64]),label+' terrace entry');
      assert.equal(g.zone?.id,zone,label+' incorrect balcony room');
      assert.ok(Math.abs(g.scene.support(g.player.position).y-3.72)<.001,label+' unsupported balcony');
      march(g,local([(l+r)/2,3.72,f+.64]),label+' usable rail-side terrace');
      assert.ok(g.scene.blocked(local([(l+r)/2,3.72,f+deck-.05]),HEIGHT,RADIUS),label+' missing outer guard');
      for(const x of [l+.12,r-.12])assert.ok(g.scene.blocked(local([x,3.72,f+.65]),HEIGHT,RADIUS),label+' missing side guard');
      march(g,local([r-.55,3.72,f+.64]),label+' balcony return');
      march(g,local([r-.55,3.72,f-.74]),label+' back indoors');
      assert.ok(g.player.position[1]>3.7&&g.zone?.id==='VILLA_'+id+'_UPPER_ROOM_'+(i+1),label+' failed room return');
    }
  }
  assert.equal(count,12);
});


test('Balcony glass, frames, railings and track have no same-facing near-coplanar overlap at closed, half and open positions',()=>{
 const w=buildWorld(),owners=new Map(w.entities.filter(e=>e.id.endsWith('balcony-slider')).flatMap(e=>e.pieces.map(p=>[p,e])));
 for(const current of [0,.5,1])for(const [id] of ESTATE_HOME_ASSIGNMENTS){
  const ps=w.pieces.filter(p=>p.id.startsWith('villa.'+id+'.upper-')&&!p.rotation).map(p=>{
   const e=owners.get(p.id),v=p.position.map((n,i)=>n+(e?.travel?.[i]??0)*current);
   return {...p,lo:v.map((n,i)=>n-p.size[i]/2),hi:v.map((n,i)=>n+p.size[i]/2)};
  });
  for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){
   const a=ps[i],b=ps[j];
   if(a.material===b.material||!(a.id.includes('balcony')||b.id.includes('balcony')))continue;
   for(let axis=0;axis<3;axis++)for(const face of ['lo','hi']){
    const gap=Math.abs(a[face][axis]-b[face][axis]);if(gap>.0025)continue;
    const area=[0,1,2].filter(k=>k!==axis).reduce((m,k)=>m*Math.max(0,Math.min(a.hi[k],b.hi[k])-Math.max(a.lo[k],b.lo[k])),1);
    assert.ok(area<=.001,current+' slide: '+a.id+' and '+b.id+' near-coplanar '+area+' gap '+gap);
   }
  }
 }
});
