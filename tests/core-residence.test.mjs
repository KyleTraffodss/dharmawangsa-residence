/** Regression probes on the integrated house; no state mutation or DOM stubs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWorld } from '../src/world/index.ts';
import { makeGame, SaveStore } from '../src/game/index.ts';
import { dist } from '../src/game/geometry.ts';

const world=buildWorld();
const fresh=t=>{const g=makeGame(world);t.after(()=>g.dispose());return g;};
const wait=(g,n=90,input={})=>{for(let i=0;i<n;i++)g.step(1/60,input);};
function look(g,point){
  const [x,y,z]=point.map((n,i)=>n-g.eye[i]);
  const yaw=Math.atan2(-x,-z),pitch=Math.atan2(y,Math.hypot(x,z));
  g.look((g.player.yaw-yaw)/.0021,(g.player.pitch-pitch)/.0021);g.refresh();
}
test('Q03 · jump at every main stair tread, ascending and descending at walk and sprint',t=>{
  const g=fresh(t),stair=world.stairs[0];
  const center=(stair.min[0]+stair.max[0])*.5;
  let measured=0;
  for(let i=0;i<22;i++)for(const up of [true,false])for(const run of [true,false]){
    const z=stair.min[2]+(i+.5)*(stair.max[2]-stair.min[2])/22;
    const point=[center,g.scene.stairAt(center,z),z];
    assert.ok(g.teleport(point,up?0:Math.PI));assert.ok(dist(point,g.player.position)<.02);
    let jumped=false;
    for(let f=0;f<83;f++){
      g.step(1/60,{forward:f<62?1:0,jump:f<6,run});
      const [x,y,at]=g.player.position;
      const floor=g.scene.stairAt(x,at)??(at<=stair.min[2]?stair.to:stair.from);
      jumped||=g.player.mode==='jump';
      assert.ok(y+1e-4>=floor,'Feet penetrated ramp at '+JSON.stringify({i,up,run,f,y,at,floor}));
      assert.ok(Math.abs(g.eye[1]-y-1.65)<.01);
    }
    assert.ok(jumped&&g.player.grounded);measured++;
  }
  assert.equal(measured,88);
});
test('Q05 · moving actual tables transport supported pieces, detach on pickup and survive import',t=>{
  const g=fresh(t),store=new SaveStore();
  const links=Object.entries(g.objects).filter(([id,s])=>s.attachedTo&&g.scene.byId.get(s.attachedTo).effect==='table');
  const ids=new Set(links.map(([,s])=>s.attachedTo));
  assert.ok(ids.size>=3,'Expected garden, family and main salon tables.');
  for(const id of ids){
    const table=g.scene.byId.get(id),surface=g.scene.boxes.get(id).filter(b=>b.piece.collider).sort((a,b)=>b.max[1]-a.max[1])[0];
    const x=table.position[0],z=table.position[2],y=world.zones.find(d=>d.id===table.zone).floor;
    let found=false;
    for(let i=0;i<24&&!found;i++){
      const a=i*Math.PI/12;
      if(!g.teleport([x+1.37*Math.cos(a),y,z+1.37*Math.sin(a)]))continue;
      for(const dx of [-.16,0,.16])for(const dz of [-.14,0,.14]){
        if(found)break;
        look(g,[x+dx,surface.max[1]-.016,z+dz]);
        if(g.target?.id!==id)continue;
        if(g.scene.nextBoxes(table,{value:1,current:1}).some(b=>b.piece.collider&&b.intersects(g.player.position,1.77,.31)))continue;
        found=true;
      }
    }
    assert.ok(found,'Unreachable table '+id);assert.ok(g.act('move').ok);wait(g);
    assert.equal(g.objects[id].current,1,id+' blocked');
    assert.ok(g.restore(store.import(store.export(g.snapshot()))));
    for(const [item,s] of links.filter(([,s])=>s.attachedTo===id)){
      const origin=g.scene.byId.get(item).position;
      const expected=origin.map((v,i)=>v+table.travel[i]);
      assert.ok(dist(g.objects[item].position,expected)<.001,'Object detached: '+item);
      assert.equal(g.objects[item].attachedTo,s.attachedTo);
    }
  }
  g.reset();
  for(const [id] of links)assert.ok(dist(g.objects[id].position,g.scene.byId.get(id).position)<.001);
});
test('Q09 · pool entry from deck preserves the look vector and offers a physical exit after surfacing',t=>{
  const g=fresh(t),pool=world.pool;
  assert.ok(g.teleport([-6.4,0,pool.max[2]+.69]));
  look(g,[-6.4,pool.surface,pool.max[2]-.6]);assert.equal(g.target?.id,'pool.swim');
  const view=[g.player.yaw,g.player.pitch];assert.ok(g.act('enter').ok);
  assert.equal(g.player.mode,'swim');assert.deepEqual([g.player.yaw,g.player.pitch],view);
  wait(g,58,{crouch:true});assert.ok(g.player.underwater);
  wait(g,66,{jump:true});assert.ok(!g.player.underwater);
  assert.ok(g.actions.some(a=>a.id==='exit'));assert.ok(g.act('exit').ok);
  assert.ok(g.player.position[2]>pool.max[2]&&g.player.grounded);
});
test('Q09 · east coping replay at the exact browser approach, including 128 ms frame submissions',t=>{
  const g=fresh(t);
  for(const dt of [1/120,1/60,.06,.128])for(const run of [false,true]){
    assert.ok(g.teleport([-1.513,0,12.374],Math.PI/2));
    for(let n=0;n<Math.ceil(2/dt);n++)g.step(dt,{forward:1,run});
    assert.equal(g.player.mode,'swim');assert.ok(g.player.position[0]<-4.2);
    assert.ok(Math.abs(g.player.position[2]-12.374)<.01);
    assert.ok(g.player.position[1]<-1.4&&!g.player.underwater);
  }
});
