import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {makeGame} from '../src/game/index.ts';
import {emitters} from '../src/art/visuals/atmosphere.ts';
import {HEIGHT,RADIUS} from '../src/game/scene.ts';
import {wait,aim} from './qa/play.mjs';
function reachUpper(g,e){
  const points=[e.position,...g.scene.boxes.get(e.id).map(b=>b.center)];
  for(const r of [.65,.95,1.3,1.7,2.1])for(let i=0;i<24;i++){
    const a=i*Math.PI/12,x=e.position[0]+Math.cos(a)*r,z=e.position[2]+Math.sin(a)*r;
    const p=[x,3.72,z];if(Math.abs(g.scene.support(p).y-3.72)>.02||g.scene.blocked(p,HEIGHT,RADIUS))continue;
    if(g.scene.zoneAt(p)?.id!==e.zone||!g.teleport(p))continue;
    for(const point of points){aim(g,point);if(g.target?.id===e.id&&g.actions.length)return true;}
  }
  return false;
}

test('Native villa distinct exposed trim faces no longer occupy same planes',()=>{
  const w=buildWorld();
  for(const id of ['01','02','03','04','05','06']){
    const boxes=w.pieces.filter(p=>p.id.startsWith('villa.'+id+'.')&&!p.rotation&&(!p.shape||p.shape==='box'))
      .map(p=>({...p,lo:p.position.map((v,i)=>v-p.size[i]/2),hi:p.position.map((v,i)=>v+p.size[i]/2)}));
    for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
      const a=boxes[i],b=boxes[j];if(a.material===b.material)continue;
      const names=a.id+' '+b.id;
      const pair=(names.includes('roof-slab')&&names.includes('roof-fascia'))||
        (names.includes('upper-')&&names.includes('-shell-')&&names.includes('-masonry')&&names.includes('-plinth'))||
        (names.includes('portal-jamb')&&names.includes('bridge-wall'))||
        (names.includes('stair-tread')&&(names.includes('rail-panel')||names.includes('stair-nosing')))||
        (names.includes('veranda-canopy')&&names.includes('canopy-edge'))||
        (names.includes('balcony-deck')&&names.includes('balcony-soffit'));
      if(!pair)continue;
      for(let axis=0;axis<3;axis++)for(const face of ['lo','hi']){
        if(Math.abs(a[face][axis]-b[face][axis])>.00005)continue;
        const area=[0,1,2].filter(k=>k!==axis).reduce((m,k)=>m*Math.max(0,Math.min(a.hi[k],b.hi[k])-Math.max(a.lo[k],b.lo[k])),1);
        assert.ok(area<=.001,a.id+' coplanar with '+b.id+' overlap '+area);
      }
    }
  }
});

test('All 18 upper furnishing seats and independent real light circuits support native player actions',async t=>{
  const w=buildWorld(),g=makeGame(w);t.after(()=>g.dispose());await g.ready;
  const upper=w.entities.filter(e=>/^villa\.\d+\.upper-\d+-/.test(e.id));
  const lights=upper.filter(e=>e.kind==='light'),seats=upper.filter(e=>e.kind==='seat'||e.kind==='lie');
  assert.equal(lights.length,18);assert.equal(seats.length,18);
  const circuits=emitters(w),materials=new Set();
  for(const e of lights){
    const bulb=e.pieces.map(id=>w.pieces.find(p=>p.id===id)).find(p=>w.palette[p.material]?.emissive);
    assert.ok(bulb&&circuits.some(c=>c.id===e.id),e.id+' missing actual render circuit');
    assert.ok(!materials.has(bulb.material),e.id+' shared switch material');materials.add(bulb.material);
    assert.ok(reachUpper(g,e),e.id+' no legal interaction ray');
    const before=g.objects[e.id].value;
    assert.ok(g.act('toggle').ok,e.id+' toggle failed');wait(g,.2);
    assert.notEqual(g.objects[e.id].value,before,e.id+' did not change circuit');
  }
  for(const e of seats){
    assert.ok(reachUpper(g,e),e.id+' no legal interaction ray');
    assert.ok(g.act(e.kind==='lie'?'lie':'sit').ok,e.id+' failed to use');
    assert.equal(g.walker.seat?.id,e.id);
    assert.ok(g.act('stand').ok,e.id+' stand failed');
    assert.equal(g.player.mode,'walk');
    assert.ok(g.player.position[1]>3.6&&!g.scene.blocked(g.player.position),e.id+' unsafe stand or fell floors');
  }
});
