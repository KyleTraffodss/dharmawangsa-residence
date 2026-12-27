import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWorld } from '../src/world/index.ts';
import { ESTATE_DETAIL_LOTS,detailWorldPosition } from '../src/world/estate-details/layout.ts';
import { SceneIndex,HEIGHT,RADIUS } from '../src/game/scene.ts';
import { Walker } from '../src/game/player.ts';
import { defaults } from '../src/contract.ts';

test('All six villa ground floors contain furnished living, bedroom, cooking and washroom facilities',()=>{
  const w=buildWorld(),signatures=new Set();
  for(const lot of ESTATE_DETAIL_LOTS){
    const pre='villa.'+lot.id+'.',pieces=w.pieces.filter(p=>p.id.startsWith(pre));
    const detail=pieces.filter(p=>p.id.startsWith(pre+'detail-interior-'));
    const zone=(suffix)=>w.zones.find(z=>z.id==='VILLA_'+lot.id+'_'+suffix);
    const has=(stem)=>pieces.some(p=>p.id.startsWith(pre+stem+'.'));
    assert.ok(zone('LIVING')&&zone(lot.type==='B'?'SUITE':'BEDROOM')&&zone('BATH')&&zone(lot.type==='B'?'DINING':'KITCHEN'),lot.id);
    const mandatory=lot.type==='A'?['coffee-top','bed-mattress','kitchen-worktop','sink-basin','vanity-top','wc-base']:
      lot.type==='B'?['low-table','mattress','kitchen-worktop','kitchen-basin','kitchen-hob','bath-basin','bath-toilet-base']:
      ['coffee-table-top','bed-mattress','kitchen-counter','sink','vanity-top','toilet-base'];
    for(const stem of mandatory)assert.ok(has(stem),lot.id+' missing '+stem);
    assert.ok(detail.length>=15,lot.id+' missing interior finish');
    for(const p of detail){
      assert.ok(!p.collider&&p.size.every(n=>Number.isFinite(n)&&n>0)&&w.palette[p.material],p.id);
      assert.ok(w.zones.some(z=>z.id===p.zone),p.id+' missing room zone');
    }
    signatures.add(JSON.stringify(detail.map(p=>[p.id.slice(pre.length),p.size,p.material])));
  }
  assert.equal(signatures.size,6);
});

test('Both Type B villas have real openable guest bathroom doors and supported native walk access',()=>{
  const w=buildWorld();
  for(const lot of ESTATE_DETAIL_LOTS.filter(l=>l.type==='B')){
    const pre='villa.'+lot.id+'.',door=w.entities.find(e=>e.id===pre+'door.guest-bath');
    assert.ok(door?.kind==='hinge',lot.id+' missing bathroom hinge');
    const states=Object.fromEntries(w.entities.filter(e=>e.kind==='hinge'&&e.id.startsWith(pre)).map(e=>[e.id,{value:1,current:1}]));
    const start=detailWorldPosition(lot,[3.30,.10,-7.89]),target=detailWorldPosition(lot,[4.98,.10,-7.89]);
    const s=new SceneIndex({...w,spawn:start,spawnYaw:0},states),walker=new Walker(s,()=>{});
    walker.player.position[1]=s.support(start).y;
    assert.ok(!s.blocked(walker.player.position,HEIGHT,RADIUS),lot.id+' start blocked');
    for(let i=0;i<200;i++){
      const p=walker.player.position,dx=target[0]-p[0],dz=target[2]-p[2],d=Math.hypot(dx,dz);
      if(d<.04)break;
      const k=Math.min(1,d/.25)/d;
      walker.tick({right:dx*k,forward:-dz*k},1/60,defaults,'clear');
      assert.ok(walker.player.grounded&&!s.blocked(walker.player.position,HEIGHT,RADIUS),lot.id+' bathroom navigation');
    }
    const p=walker.player.position;
    assert.ok(Math.hypot(target[0]-p[0],target[2]-p[2])<.055,lot.id+' unreachable bathroom '+p);
    assert.equal(s.zoneAt(p)?.id,'VILLA_'+lot.id+'_BATH');
    assert.ok(s.support(p).piece?.id===pre+'rear-service-floor.001',lot.id+' no native support');
  }
});