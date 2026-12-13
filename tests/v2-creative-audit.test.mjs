/**
 * Editor behaviour and legacy-save regression suite. All proposals use live
 * game actions, real scene geometry and legal interaction rays. Teleport is
 * used solely to stage a test pose. Save corruption probes mutate deep copies.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {SaveStore,parseSave} from '../src/game/index.ts';
import {editableFurniture,furnitureTint} from '../src/game/geometry.ts';
import {dynamicResolver} from '../src/render.ts';
import {buildWorld} from '../src/world/index.ts';
import {wait,faceObject,rounded} from './qa/play.mjs';
import {
  stage,begin,shift,commit,focus,session,checkPrior,active,geometryHash,snapshot,confirmed,add,transform,
  raw,sha,office,dining,table,wrap,dist,close,yaw
} from './v2-creative-audit-tools.mjs';

const old=JSON.parse(raw),store=new SaveStore();
const chairPaint=2;
const poseOf=(g,id)=>g.scene.boxes.get(id).map(b=>[...b.center,...b.angles]);
const packed=g=>sha(JSON.stringify(snapshot(g)));

test('V2/C01 • genuine v1 held save remains readable, v1 stays creative-free, fixed targets stay fixed',async t=>{
  assert.equal(sha(raw),'26129761ce7b47b7dd4bdaab1043f5705de2f6f4db07c13937f577e3044b39c2');
  assert.equal(Object.keys(old.objects).length,523);
  const g=await session(t,false);
  assert.ok(g.restore(store.import(raw)));checkPrior(g);
  assert.equal(g.creative??null,null);
  assert.equal(g.held.id,'GF_LIVING.int.cup');
  for(const id of ['EXT_STREET-01','GF_LIVING.int.tv','L2_LOUNGE.int.console.0','L2_OFFICE.int.computer']){
    assert.ok(g.objects[id].current>.95,'Lost activated object '+id);
  }
  g.reset();stage(g,office);
  assert.ok(!g.actions.some(a=>a.id==='edit'));
  assert.equal(g.act('edit').ok,false);
  const c=await session(t);
  for(const id of ['EXT_STREET-01','L2_MASTER.int.bed','GF_LIVING.int.long.seat2','L2_OFFICE.int.computer','GF_LIVING.int.cup']){
    stage(c,id);assert.ok(!c.actions.some(a=>a.id==='edit'),'Offered structural or linked edit '+id);
    assert.equal(c.act('edit').ok,false,'Edited '+id);assert.ok(!c.creative.selected);
  }
});

test('V2/C02 • every authorized furnishing has solid geometry, a visible finish, and a legal edit ray',async t=>{
  const g=await session(t),ed=g.creative;
  const list=g.world.entities.filter(editableFurniture);
  assert.deepEqual(ed.available.map(e=>e.id).sort(),list.map(e=>e.id).sort());
  assert.ok(list.length>=15);assert.ok(new Set(list.map(e=>e.zone)).size>=6);
  const resolved=dynamicResolver(g.world);
  const failures=[];
  for(const e of list){
    try{
      g.reset();
      const item=begin(g,e.id);
      const boxes=g.scene.boxes.get(item.id);
      assert.ok(boxes.some(b=>b.piece.collider),'no solid body');
      for(const b of boxes)assert.ok(resolved.dynamic.has(b.piece.id),'renderer merged the assembly');
      assert.ok(ed.valid,ed.reason);
      ed.recolor(1);
      const state=g.renderObjects[item.id];
      const changed=boxes.filter(b=>furnitureTint(b.piece,item,state));
      assert.ok(changed.length,'no visible finish');
      assert.equal(g.objects[e.id].tint??0,0,'preview mutated save');
      assert.ok(ed.valid,ed.reason);
      confirmed(g.act('place'),'paint-only commit');
      assert.equal(g.objects[e.id].tint,1);
      assert.ok(g.restore(store.import(store.export(g.snapshot()))),'cannot restore paint-only save');
    }catch(e2){failures.push([e.id,e2.message]);}
  }
  t.diagnostic('Authorized items: '+list.length+' across '+new Set(list.map(e=>e.zone)).size+' zones');
  assert.deepEqual(failures,[]);
});

test('V2/C03 • preview, cancel, commit, undo, redo and individual reset keep render, collision and save aligned',async t=>{
  const world=buildWorld(),normal=await session(t,false,world),g=await session(t,true,world);
  const hash=geometryHash(normal),fingerprint=packed(normal),ed=g.creative;
  const item=begin(g);
  const before=packed(g),boxes=poseOf(g,office),feet=[...g.player.position];
  const resolver=dynamicResolver(world);
  shift(g,-.62,-.61);ed.rotate(Math.PI/4);ed.recolor(chairPaint);
  assert.ok(ed.valid,ed.reason);
  const preview=structuredClone(g.renderObjects[office]);
  assert.equal(preview.tint,chairPaint);
  assert.ok(dist(preview.position,item.position)>.35);
  assert.ok(Math.abs(wrap(preview.rotation[1]))>.15);
  assert.equal(packed(g),before,'Preview leaked into snapshot');
  assert.deepEqual(poseOf(g,office),boxes,'Preview moved collision before confirmation');
  for(const b of g.scene.boxes.get(office)){
    const visual=resolver.resolve(b.piece,g.renderObjects);
    close(visual.position,transform(b.center,item.position,preview.position,preview.rotation[1]),'Rendered part detached');
  }
  assert.ok(!furnitureTint(g.scene.boxes.get(office)[0].piece,item,preview),'Tint reached wood legs');
  assert.ok(!g.renderObjects['L2_OFFICE.int.guest.far'].tint,'Neighbor finish leaked');
  confirmed(g.act('cancel'),'cancel');assert.equal(packed(g),before);
  close(g.player.position,feet,'Avatar moved during edit');
  const {state}=commit(g);
  for(const b of g.scene.boxes.get(office)){
    const visual=resolver.resolve(b.piece,g.renderObjects);
    close(visual.position,b.center,'Visual and collider disagree');
    close(visual.rotation,b.angles,'Visual and collision angle disagree');
  }
  assert.notDeepEqual(poseOf(g,office),boxes);
  assert.equal(g.objects[office].tint,chairPaint);
  assert.equal(g.scene.blocked([state.position[0],3.85,state.position[2]])?.entity?.id,office,'Moved chair has no collision');
  assert.notEqual(g.scene.blocked([item.position[0],3.85,item.position[2]])?.entity?.id,office,'Phantom collider at old position');
  confirmed(g.act('undo'),'undo');close(active(g,office),item.position);assert.equal(g.objects[office].tint??0,0);
  confirmed(g.act('redo'),'redo');close(active(g,office),state.position);assert.equal(g.objects[office].tint,chairPaint);
  begin(g);confirmed(g.act('reset-placement'),'reset item');
  close(active(g,office),item.position);assert.equal(g.objects[office].tint??0,0);
  assert.equal(geometryHash(g),hash,'Edited shared authored definitions');
  assert.equal(packed(normal),fingerprint,'Creative state leaked to sibling normal game');
});

test('V2/C04 • rotated chair keeps local travel, sits at its new anchor and restores while seated',async t=>{
  const g=await session(t);
  const {e,state}=commit(g,dining),theta=state.rotation[1];
  focus(g,e);confirmed(g.act('move'),'pull out rotated chair');wait(g,1.6);
  assert.ok(g.objects[dining].current>.98);
  const moved=add(state.position,yaw(e.travel,theta));
  close(active(g,dining),moved,'Chair did not slide on its local axis');
  focus(g,e);confirmed(g.act('sit'),'sit on moved chair');
  close(g.player.position,transform(e.anchor,e.position,moved,theta),'Sitting on prior anchor');
  assert.ok(Math.abs(wrap(g.player.yaw-e.angle-theta))<.0001,'Seat view has old orientation');
  assert.ok(!g.scene.blocked(g.eye,.02,.025),'Seated eye inside a surface');
  const fresh=await session(t);
  assert.ok(fresh.restore(store.import(store.export(g.snapshot()))));
  assert.equal(fresh.walker.seat?.id,dining);close(fresh.player.position,g.player.position,'Reopened seated pose');
  confirmed(fresh.act('stand'),'stand up after reload');assert.ok(!fresh.scene.blocked(fresh.player.position));
});

test('V2/C05 • attached table objects follow both transforms and the subsequent ordinary slide',async t=>{
  const g=await session(t),props=Object.entries(g.objects).filter(([,v])=>v.attachedTo===table)
    .map(([id,state])=>[id,structuredClone(state)]);
  assert.equal(props.length,4);
  const {e,state}=commit(g,table),theta=state.rotation[1];
  function verify(game,to,angle){
    for(const [id,initial] of props){
      const expected=transform(initial.position,e.position,to,angle);
      close(active(game,id),expected,'Detached tabletop item: '+id);
      assert.equal(game.objects[id].attachedTo,table);
      assert.ok(Math.abs(wrap((game.objects[id].rotation?.[1]??0)-initial.rotation[1]-angle))<.0001,'Wrong yaw '+id);
    }
  }
  verify(g,state.position,theta);
  confirmed(g.act('undo'),'undo table');verify(g,e.position,0);
  confirmed(g.act('redo'),'redo table');verify(g,state.position,theta);
  focus(g,e);confirmed(g.act('move'),'slide table');wait(g,1.65);
  const moved=add(state.position,yaw(e.travel,theta));
  close(active(g,table),moved,'Moved table travel');verify(g,moved,theta);
  const fresh=await session(t);
  assert.ok(fresh.restore(store.import(store.export(g.snapshot()))));verify(fresh,moved,theta);
});

test('V2/C06 • invalid proposals are rejected without mutating preview-independent state',async t=>{
  const g=await session(t),ed=g.creative;
  const cases=[
    [office,'avatar',()=>[...g.player.position]],
    [office,'other chair',()=>active(g,'L2_OFFICE.int.guest.far')],
    [office,'wall',()=>[1.95,4.344,-2.53]],
    [office,'desk',()=>[-.99,4.344,-5.45]],
    ['pool.chaise.pagi','pool',()=>[-10.6,.39,11.29]],
    ['GF_FOYER.int.bench','entrance',()=>[0,.478,6.79]],
  ];
  for(const [id,why,dest] of cases){
    g.reset();const e=begin(g,id),start=packed(g),to=dest();
    shift(g,to[0]-e.position[0],to[2]-e.position[2]);
    assert.ok(!ed.valid,why+' accepted at '+JSON.stringify(ed.preview));
    assert.ok(ed.reason?.length,'No feedback for '+why);
    assert.equal(g.act('place').ok,false,why+' commit accepted');
    assert.equal(packed(g),start,why+' failure mutated game');
    if(ed.selected)confirmed(g.act('cancel'),'cancel '+why);
    close(active(g,id),e.position,why+' left phantom motion');
  }
});

test('V2/C07 • creative restore is atomic for corrupt or physically impossible layouts',async t=>{
  const g=await session(t);
  commit(g);
  const valid=g.snapshot(),stable=packed(g);
  assert.equal(valid.mode,'creative');assert.equal(valid.version,1);
  const checks=[
    ['normal marker',s=>{delete s.mode;}],
    ['bad marker',s=>{s.mode='other';}],
    ['not a layout item',s=>{s.objects['GF_FOYER-01'].position=[3,2,1];}],
    ['foreign color',s=>{s.objects['GF_FOYER-01'].tint=2;}],
    ['bad color',s=>{s.objects[office].tint=4;}],
    ['fraction color',s=>{s.objects[office].tint=1.1;}],
    ['lost support',s=>{s.objects[office].position[1]+=1.5;}],
    ['through floor',s=>{s.objects[office].position[1]=.494;}],
    ['wall',s=>{s.objects[office].position=[1.9,4.344,-2.511];}],
    ['inside guest',s=>{s.objects[office].position=active(g,'L2_OFFICE.int.guest.far');}],
    ['not finite',s=>{s.objects[office].rotation[1]=NaN;}],
    ['tilted',s=>{s.objects[office].rotation=[.72,0,0];}],
    ['outside',s=>{s.objects[office].position=[75,4.344,-3];}],
  ];
  const wrong=[];
  for(const [label,patch] of checks){
    const candidate=structuredClone(valid);patch(candidate);
    if(g.restore(candidate)||packed(g)!==stable){
      wrong.push(label);assert.ok(g.restore(valid),'Could not restore original after '+label);
    }
  }
  assert.deepEqual(wrong,[]);
  const noMarker=structuredClone(valid);delete noMarker.mode;
  assert.equal(parseSave(noMarker),null);
});

test('V2/C08 • persisted creative layout reopens and clears across native storage processes; main and backup byte-identical',()=>{
  const base=fileURLToPath(new URL('.',import.meta.url));
  const dir=mkdtempSync(join(base,'v2-creative-audit-data-'));
  const run=(phase,...args)=>{
    const result=spawnSync(process.execPath,['--experimental-webstorage','--localstorage-file='+join(dir,'storage.db'),
      '--experimental-strip-types',join(base,'v2-creative-audit-stores.mjs'),phase,...args],{encoding:'utf8',timeout:20000});
    assert.equal(result.status,0,phase+': '+result.stderr);
    return result.stdout.trim();
  };
  try{
    const edited=run('create');assert.ok(JSON.parse(edited).position);
    run('reopen',edited);run('cleared');
  }finally{rmSync(dir,{force:true,recursive:true});}
});

test('V2/C09 • Three.js batch transforms, local contact mask and per-chair material revert without shared palette drift',async t=>{
  const g=await session(t);
  const [{Scene,Matrix4},{assembleResidence},{surfaces},{finish}]=await Promise.all([
    import('three'),import('../src/render.ts'),import('../src/art/visuals/surfaces.ts'),import('../src/art/visuals/finish.ts')
  ]);
  const scene=new Scene();
  const twin='L2_OFFICE.int.guest.far';
  const ids=new Set([office,twin]);
  const w={...g.world,entities:g.world.entities.filter(e=>ids.has(e.id)),
    pieces:g.world.pieces.filter(p=>ids.has(g.scene.owners.get(p.id)?.id))};
  const finishes=surfaces(w,null);
  const {resolve,dynamic}=dynamicResolver(w),batches=assembleResidence(scene,w,finishes.materials,resolve,dynamic);
  const contact=finish(scene,w);
  t.after(()=>{batches.dispose();contact.dispose();finishes.dispose();scene.traverse(o=>o.geometry?.dispose());});
  const draws=()=>{batches.update(g.renderObjects);contact.update(g.renderObjects);scene.updateMatrixWorld(true);};
  const cloth=id=>scene.getObjectByName(g.scene.boxes.get(id).find(b=>b.piece.material==='int.ivory').piece.id);
  const originals=()=>scene.children.filter(o=>o.isMesh&&!o.isInstancedMesh)
    .map(o=>[o.name,o.material.uuid,...o.matrixWorld.elements.map(v=>Math.round(v*1e6))]);
  const mask=scene.children.find(x=>x.isInstancedMesh&&x.material.name.includes('kontak'));
  const prints=()=>Array.from({length:mask.count},(_,i)=>{
    const matrix=new Matrix4();mask.getMatrixAt(i,matrix);return matrix.elements.slice(12,15);
  });
  draws();
  const before=originals(),initialPrints=prints(),paint=cloth(office).material;
  assert.equal(cloth(twin).material,paint);
  const {e,state}=commit(g);
  draws();
  const moved=cloth(office);
  assert.equal(cloth(twin).material,paint,'Sibling altered');
  assert.notEqual(moved.material,paint,'Material not made specific');
  assert.equal(moved.material.color.getHexString(),'b86143');
  assert.equal(moved.material.customProgramCacheKey(),paint.customProgramCacheKey(),'Shader lost after recolor');
  const part=g.scene.boxes.get(office).find(b=>b.piece.id===moved.name);
  close(moved.matrixWorld.elements.slice(12,15),part.center,'Three.js batch drift');
  const after=prints(),diff=after.map((p,i)=>dist(p,initialPrints[i])).filter(d=>d>.01);
  assert.equal(diff.length,1,'Multiple floor shadows moved');
  const i=after.findIndex((p,i)=>dist(p,initialPrints[i])>.01);
  close(after[i],transform(initialPrints[i],e.position,state.position,state.rotation[1]),'Shadow detached');
  confirmed(g.act('undo'),'undo Three.js');draws();
  assert.deepEqual(originals(),before,'Draw batches did not revert');
  assert.deepEqual(prints(),initialPrints,'Shadow did not revert');
});

test('V2/C10 • all 36 walking/contact autosaves reopen at the original pose; actual penetration still rejected',async t=>{
  let contacts=0,reopens=0,unsafe=0;
  for(const id of [office,dining,table]){
    const g=await session(t),fresh=await session(t);
    const {e}=commit(g,id);focus(g,e);
    for(let i=0;i<12;i++){
      wait(g,.16,{forward:1});
      const old=g.snapshot(),pose=old.player.position;
      assert.ok(!g.scene.blocked(pose),'Actual walker stopped inside geometry');
      const solid=g.scene.boxes.get(id).filter(b=>b.piece.collider);
      const distance=b=>Math.sqrt(b.distance2(pose[0],pose[2]));
      const nearest=solid.sort((a,b)=>distance(a)-distance(b))[0];
      assert.ok(fresh.restore(store.import(store.export(old))),id+' valid movement save rejected '+distance(nearest));
      close(fresh.player.position,pose,'Walk save relocated player');
      assert.ok(!fresh.scene.blocked(fresh.player.position));
      reopens++;
      if(distance(nearest)<.293){
        contacts++;
        const broken=structuredClone(old),target=nearest.nearest(pose);
        const d=distance(nearest);
        for(const ax of [0,2])broken.player.position[ax]+=(target[ax]-pose[ax])*.018/d;
        assert.ok(g.scene.blocked(broken.player.position),'Bad-contact control did not penetrate furniture');
        assert.equal(fresh.restore(broken),false,id+' actual penetration accepted');
        close(fresh.player.position,pose,'Bad-contact save mutated valid player');
        unsafe++;
      }
    }
  }
  assert.ok(contacts>=12,'Did not exercise contact tolerance');
  t.diagnostic(reopens+' valid autosaves restored; '+contacts+' at <293 mm; '+unsafe+' penetrating controls rejected');
});

test('V2/C11 • a partial import cannot use the live layout to mask an overlap with a restored default chair',async t=>{
  const g=await session(t),far='L2_OFFICE.int.guest.far';
  const e=begin(g,far);shift(g,-1.42,-.2);confirmed(g.act('place'),'move second armchair');
  const candidate=g.snapshot(),fingerprint=packed(g);
  delete candidate.objects[far];
  Object.assign(candidate.objects[office],{position:[...e.position],rotation:[0,0,0]});
  assert.equal(g.restore(candidate),false,'Restore reconstructed two armchairs on top of each other');
  assert.equal(packed(g),fingerprint);
});

test('V2/C12 • every editable item can actually move 53 cm, turn, recolor, save, undo and redo',async t=>{
  const g=await session(t),fresh=await session(t),rows=[],issues=[];
  const ticks=6,metres=.53,dt=metres/.85/ticks;
  const move=(f,r)=>{for(let i=0;i<ticks;i++)g.step(dt,{forward:f,right:r});};
  for(const e of g.creative.available){
    try{
      g.reset();
      begin(g,e.id);
      const player=[...g.player.position],original=[...e.position],ed=g.creative;
      confirmed(g.act('rotate'),'turn 15°');confirmed(g.act('recolor'),'paint');
      let candidate;
      for(let n=0;n<12;n++){
        // Sweep possible *inputs*, not object properties. Reverse an invalid
        // direction using the same controller and then try the next heading.
        const x=Math.cos(n*Math.PI/6),z=Math.sin(n*Math.PI/6),p=g.player.yaw;
        const f=-Math.sin(p)*x-Math.cos(p)*z,r=Math.cos(p)*x-Math.sin(p)*z;
        move(f,r);
        if(ed.valid){candidate=ed.preview;break;}
        move(-f,-r);
      }
      assert.ok(candidate,'Could not find an unobstructed nudge');
      assert.ok(Math.abs(dist(candidate,original)-metres)<.0001,'Incorrect nudge distance');
      close(g.player.position,player,'Editor moved avatar');
      confirmed(g.act('place'),'place');
      close(active(g,e.id),candidate);
      assert.ok(Math.abs(g.objects[e.id].rotation[1]-Math.PI/12)<.0001);
      assert.equal(g.objects[e.id].tint,1);
      const saved=store.export(g.snapshot());
      assert.ok(fresh.restore(store.import(saved)),'Reload failed');
      close(active(fresh,e.id),candidate);close(fresh.player.position,player);
      const stillTargetable=faceObject(fresh,e,fresh.scene);
      assert.equal(stillTargetable,true,'New pose cannot be retargeted from the edit position');
      confirmed(fresh.act('edit'),'reselect');confirmed(fresh.act('cancel'),'cancel reselect');
      confirmed(g.act('undo'),'undo');close(active(g,e.id),original);
      assert.equal(g.objects[e.id].tint??0,0);
      confirmed(g.act('redo'),'redo');close(active(g,e.id),candidate);assert.equal(g.objects[e.id].tint,1);
      rows.push({id:e.id,zone:e.zone,feet:rounded(player),original:rounded(original),after:rounded(candidate),
        displacementM:metres,rotationDegrees:15,tint:1,loaded:true,retargeted:stillTargetable,undo:true,redo:true});
    }catch(error){issues.push({id:e.id,message:error.message});}
  }
  t.diagnostic(rows.length+'/'+g.creative.available.length+' items across '+new Set(rows.map(row=>row.zone)).size+' zones');
  assert.deepEqual(issues,[]);
  if(process.env.V2_CREATIVE_EVIDENCE==='1'){
    const body={method:'Independent initial worlds. Actual nearest legal rays, real controller input over six frames in 30 degree candidate directions; 0.53 m nudge, one 15 degree rotation and one finish change; validated fresh reload at original player feet and reselect in place. Teleport only for starting each isolated scenario.',rows};
    writeFileSync(new URL('../docs/qa/v2-creative-audit-moves.json',import.meta.url),JSON.stringify(body,null,2)+'\n');
  }
});
