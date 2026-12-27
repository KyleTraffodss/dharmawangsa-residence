import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {makeGame} from '../src/game/index.ts';
import {ESTATE_DETAIL_LOTS} from '../src/world/estate-details/layout.ts';
import {aim} from './qa/play.mjs';

const bounds=(p)=>({min:p.position.map((v,k)=>v-p.size[k]/2),max:p.position.map((v,k)=>v+p.size[k]/2)});
const overlaps=(a,b)=>a.min.map((v,k)=>Math.min(a.max[k],b.max[k])-Math.max(v,b.min[k]));
const near=(a,b,msg)=>assert.ok(Math.abs(a-b)<.00001,msg+': '+a+' vs '+b);
function competing(a,b){
 const aa=bounds(a),bb=bounds(b),ov=overlaps(aa,bb);
 if(ov.some(v=>v<=.00001))return false;
 return [0,1,2].some(k=>ov[(k+1)%3]*ov[(k+2)%3]>.0001&&
  (Math.abs(aa.min[k]-bb.min[k])<.00001||Math.abs(aa.max[k]-bb.max[k])<.00001));
}
test('Photo3 positive control reproduces the old sofa end-face overlap; both replacement arrangements have physically adjoining components',()=>{
 const oldBase={position:[-3.6,.36,-1.24],size:[2.8,.52,.92]},
 oldLeft={position:[-4.92,.59,-1.24],size:[.16,.72,.91]},
 oldRight={position:[-2.28,.59,-1.24],size:[.16,.72,.91]},
 oldBack={position:[-3.6,.72,-.84],size:[2.8,.62,.17]};
 assert.ok(competing(oldBase,oldLeft)&&competing(oldBase,oldRight)&&competing(oldBase,oldBack),'positive-control detector missed old geometry');
 const area=overlaps(bounds(oldBase),bounds(oldLeft));near(area[1]*area[2],.3549,'old competing arm end area');
 const w=buildWorld();
 for(const lot of ESTATE_DETAIL_LOTS.filter(l=>l.type==='C')){
   const pre='villa.'+lot.id+'.',all=w.pieces.filter(p=>p.id.startsWith(pre));
   const find=stem=>{const p=all.find(p=>p.id.startsWith(pre+stem+'.'));assert.ok(p,lot.id+' missing '+stem);return p;};
   const sofa=all.filter(p=>p.id.startsWith(pre+'sofa-'));
   assert.equal(sofa.length,13,lot.id+' incomplete assembly');
   const rug=find('rug'),floor=find('interior-floor'),table=find('coffee-table-base'),top=find('coffee-table-top'),console=find('media-console'),base=find('sofa-base');
   near(bounds(rug).min[1],bounds(floor).max[1],lot.id+' grounded carpet');
   near(bounds(rug).max[1],.122,lot.id+' roof-height rug surface');
   near(bounds(table).min[1],bounds(rug).max[1],lot.id+' table pedestal grounded on rug');
   near(bounds(table).max[1],bounds(top).min[1],lot.id+' table pedestal joins top');
   assert.ok(overlaps(bounds(rug),bounds(console)).some(v=>v<=.00001),lot.id+' carpet overlaps media cabinet');
   for(let i=0;i<sofa.length;i++){
    assert.ok(!competing(sofa[i],rug),sofa[i].id+' carpet flicker');
    assert.ok(overlaps(bounds(sofa[i]),bounds(rug)).some(v=>v<=.00001),sofa[i].id+' carpet penetration');
    for(let j=i+1;j<sofa.length;j++){
      assert.ok(!competing(sofa[i],sofa[j]),sofa[i].id+' / '+sofa[j].id+' competing exposed faces');
      assert.ok(overlaps(bounds(sofa[i]),bounds(sofa[j])).some(v=>v<=.00001),sofa[i].id+' / '+sofa[j].id+' positive-volume overlap');
    }
   }
   for(const p of sofa.filter(p=>p.id.includes('sofa-foot-'))){
     const onRug=[0,2].every(k=>overlaps(bounds(p),bounds(rug))[k]>.001);
     near(bounds(p).min[1],onRug?bounds(rug).max[1]:bounds(floor).max[1],p.id+' grounded');
     near(bounds(p).max[1],bounds(base).min[1],p.id+' supports sofa');
   }
   const seat=w.entities.find(e=>e.id===pre+'interactive.sofa');
   assert.ok(seat?.kind==='seat'&&sofa.every(p=>p.parent===seat.id&&seat.pieces.includes(p.id)),lot.id+' sofa physical ownership');
   for(const p of sofa.filter(p=>p.id.includes('sofa-seat-cushion-')))near(bounds(p).max[1],seat.anchor[1],p.id+' seat anchor');
 }
});
test('Both affected Type C sofas remain reachable, sit and stand using the actual first-person target',t=>{
 const g=makeGame(buildWorld());t.after(()=>g.dispose());
 for(const lot of ESTATE_DETAIL_LOTS.filter(l=>l.type==='C')){
  const seat=g.scene.byId.get('villa.'+lot.id+'.interactive.sofa');
  assert.ok(g.teleport(seat.exit),seat.id+' exit blocked');
  aim(g,g.scene.point(seat));
  assert.equal(g.target?.id,seat.id,seat.id+' no physical ray target');
  assert.ok(g.act('sit').ok);assert.equal(g.player.mode,'seated');
  assert.ok(g.act('stand').ok);assert.equal(g.player.mode,'walk');
 }
});