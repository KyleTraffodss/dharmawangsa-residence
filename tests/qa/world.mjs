import assert from 'node:assert/strict';
import * as T from 'three';
import {makeCarModel} from '../../src/art/vehicles/car.ts';
import {byFamily,zones} from './common.mjs';
import {estateFamilies,estateByFamily,estateGateFamilies,estateGateByFamily} from './estate-families.mjs';
import {pieceOwners,piecePose,transformPoint} from '../../src/game/geometry.ts';

export const familyOf = e=>e.family || (byFamily.has(e.id)?e.id:null);
const vec=(a,desc)=>{
  assert.ok(Array.isArray(a)&&a.length===3&&a.every(Number.isFinite),'Not a finite XYZ vector: '+desc);
};
const validateIds=(rows,label)=>{
  const seen=new Set();
  for(const item of rows){
    assert.ok(item.id&&typeof item.id==='string'&&!['constructor','prototype','__proto__'].includes(item.id),'Bad '+label+' ID');
    assert.ok(!seen.has(item.id),'Duplicate '+label+': '+item.id);
    seen.add(item.id);
  }
  return seen;
};
// Historical native vehicle interactions now belong to a moving Three.js
// rig, not the static World.pieces collection. Prove their actual physical
// mesh ownership and transforms with the production model, not fake Pieces.
const heroKinds=new Map([
  ['car.door.driver','hinge'],['car.door.guest','hinge'],['car.tailgate','hinge'],
  ['car.seat.driver','seat'],['car.seat.guest','seat'],
  ['car.start','vehicle'],['car.headlights','vehicle'],['car.horn','vehicle']
]);
function proveHeroBindings(world,ownerGroups){
  const aliases=world.entities.filter(e=>heroKinds.has(e.id)&&!ownerGroups.get(e.id).length);
  if(!aliases.length)return new Set();
  assert.equal(aliases.length,heroKinds.size,'Incomplete native dynamic SUV bindings');
  const model=makeCarModel();
  const parked={id:'estate.hero-car',kind:'car',position:[9.46,.003,12.22],yaw:Math.PI,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:false,doors:{driver:0,guest:0,tailgate:0}};
  const records=[];
  try{
    model.update(parked);model.group.updateMatrixWorld(true);
    for(const e of aliases){
      assert.equal(e.kind,heroKinds.get(e.id),e.id+' unexpected dynamic component kind');
      assert.equal(e.zone,'EXT_CARPORT',e.id+' unexpected dynamic component zone');
      const binding=model.group.getObjectByName(e.id);
      assert.ok(binding,'No physical dynamic mesh binding: '+e.id);
      let meshCount=0;binding.traverse(n=>{
        if(n.isMesh&&n.geometry?.getAttribute('position')?.count>=3)meshCount++;
      });
      assert.ok(meshCount,'No physical dynamic mesh geometry: '+e.id);
      const bounds=new T.Box3().setFromObject(binding);
      assert.ok(!bounds.isEmpty()&&[...bounds.min.toArray(),...bounds.max.toArray()].every(Number.isFinite),'Empty dynamic mesh bounds: '+e.id);
      assert.ok(bounds.distanceToPoint(new T.Vector3(...e.position))<.001,'Misaligned dynamic interaction: '+e.id);
      const pose=binding.getWorldPosition(new T.Vector3()),rotation=binding.getWorldQuaternion(new T.Quaternion());
      if(e.kind==='hinge')assert.ok(pose.distanceTo(new T.Vector3(...e.pivot))<.001,'Dynamic hinge pivot differs from native interaction: '+e.id);
      records.push({e,binding,pose,rotation});
    }
    model.update({...parked,doors:{driver:1,guest:1,tailgate:1}});model.group.updateMatrixWorld(true);
    for(const {e,binding,pose,rotation} of records.filter(r=>r.e.kind==='hinge')){
      assert.ok(binding.getWorldPosition(new T.Vector3()).distanceTo(pose)<.001,'Dynamic hinge moved its pivot: '+e.id);
      assert.ok(Math.abs(binding.getWorldQuaternion(new T.Quaternion()).angleTo(rotation)-Math.abs(e.angle))<.001,'Dynamic hinge did not obey native angle: '+e.id);
      const point=new T.Vector3(...transformPoint(e.position,e,{value:1,current:1}));
      assert.ok(new T.Box3().setFromObject(binding).distanceToPoint(point)<.001,'Opened mesh not at the native target: '+e.id);
    }
    const translated={...parked,position:[14,1.2,20],yaw:parked.yaw+.55};
    model.update(translated);model.group.updateMatrixWorld(true);
    const from=new T.Vector3(...parked.position),to=new T.Vector3(...translated.position);
    for(const {e,binding,pose} of records){
      const expected=pose.clone().sub(from).applyAxisAngle(new T.Vector3(0,1,0),translated.yaw-parked.yaw).add(to);
      assert.ok(binding.getWorldPosition(new T.Vector3()).distanceTo(expected)<.001,'Dynamic mesh not following vehicle transform: '+e.id);
    }
    return new Set(aliases.map(e=>e.id));
  }finally{model.dispose();}
}
export function validateWorld(world){
  const required=zones;
  const zoneIds=validateIds(world.zones,'zone');
  const pieceIds=validateIds(world.pieces,'piece');
  validateIds(world.entities,'entity');
  assert.deepEqual(required.filter(id=>!zoneIds.has(id)),[],'Missing physical zones');
  for(const zone of world.zones){
    vec(zone.min,zone.id);vec(zone.max,zone.id);vec(zone.anchor,zone.id);
    assert.ok(zone.min.every((x,i)=>x<zone.max[i]),'Inverted/empty zone: '+zone.id);
  }
  vec(world.spawn,'spawn');
  assert.ok(Number.isFinite(world.spawnYaw),'Spawn yaw is not finite');
  assert.ok(world.pool&&world.stairs.length,'Missing pool or stairs');
  vec(world.pool.min,'pool.min');vec(world.pool.max,'pool.max');vec(world.pool.exit,'pool.exit');
  assert.ok(world.pool.min[1]<world.pool.surface&&world.pool.surface<.1,'Invalid water volume');
  for(const s of world.stairs){
    vec(s.min,'stair start');vec(s.max,'stair end');
    const a=s.direction[0]==='x'?0:2;
    assert.ok(s.max[a]-s.min[a]>Math.abs(s.to-s.from),'Stair run shorter than rise');
  }
  for(const p of world.pieces){
    vec(p.position,p.id);vec(p.size,p.id);
    assert.ok(p.size.every(x=>x>0),'Non-rendering size: '+p.id);
    if(p.rotation)vec(p.rotation,p.id);
    assert.ok(Object.hasOwn(world.palette,p.material),'Missing material: '+p.id+' / '+p.material);
    assert.ok(zoneIds.has(p.zone),'Unknown piece zone: '+p.id+' / '+p.zone);
    if(p.shape==='mesh'){
      assert.ok(p.vertices?.length&&p.faces?.length,'Empty mesh: '+p.id);
      for(const v of p.vertices)vec(v,p.id);
      for(const face of p.faces){
        assert.ok(face.length>=3&&face.every(i=>Number.isInteger(i)&&i>=0&&i<p.vertices.length),'Mesh face index: '+p.id);
      }
    }
  }
  const owners=pieceOwners(world);
  const ownerGroups=new Map(world.entities.map(e=>[e.id,[]]));
  for(const p of world.pieces){
    const owner=owners.get(p.id);
    if(owner)ownerGroups.get(owner.id).push(p);
    if(p.role==='FUNCTIONAL'||p.role==='INSPECT')assert.ok(owner,'Unbound interactive piece: '+p.id);
  }
  const groupIds=new Set(world.pieces.map(p=>p.parent).filter(Boolean));
  const dynamicHeroBindings=proveHeroBindings(world,ownerGroups);
  for(const e of world.entities){
    vec(e.position,e.id);
    for(const name of ['anchor','pivot','travel','exit'])if(e[name])vec(e[name],e.id+' '+name);
    if(e.angle!=null)assert.ok(Number.isFinite(e.angle),'Bad angle: '+e.id);
    if(e.range!=null)assert.ok(e.range>0&&e.range<=5,'Out-of-contract reach: '+e.id);
    assert.ok(e.label?.trim(),'Missing prompt name: '+e.id);
    assert.ok(zoneIds.has(e.zone),'Unknown entity zone: '+e.id+' / '+e.zone);
    const family=familyOf(e);
    if(family)assert.ok(byFamily.has(family)||estateByFamily.has(family)||estateGateByFamily.has(family)||family===e.zone+'-portal','Unknown family: '+family+' / '+e.id);
    const added=estateByFamily.get(family);
    if(added){
      assert.equal(e.id,added.entityId,'Wrong estate family entity: '+family);
      assert.equal(e.zone,added.zone,'Wrong estate family zone: '+family);
      assert.equal(e.kind,added.kind,'Wrong estate family kind: '+family);
    }
    for(const name of e.pieces??[])assert.ok(pieceIds.has(name)||groupIds.has(name),'Missing piece/group: '+e.id+' / '+name);
    assert.ok(ownerGroups.get(e.id).length||dynamicHeroBindings.has(e.id),'No physical mesh binding: '+e.id);
    if(e.kind==='slider'||e.kind==='curtain')assert.ok(e.travel?.some(x=>Math.abs(x)>.001),'Slider has zero travel: '+e.id);
    if(e.kind==='hinge')assert.ok(e.pivot,'Missing hinge pivot: '+e.id);
  }
  // Paired drive gates are a concrete two-member family, never a wildcard.
  // Verify their authored open state, owned collision leaf and translated
  // pose so metadata alone cannot masquerade as a functioning assembly.
  for(const family of estateGateFamilies){
    const members=world.entities.filter(e=>familyOf(e)===family.id);
    assert.deepEqual(members.map(e=>e.id).sort(),[...family.entityIds].sort(),'Wrong paired gate members: '+family.id);
    const panels=members.map(e=>{
      assert.equal(e.zone,family.zone,'Wrong paired gate zone: '+e.id);
      assert.equal(e.kind,family.kind,'Wrong paired gate kind: '+e.id);
      assert.equal(e.effect,family.effect,'Wrong paired gate effect: '+e.id);
      assert.equal(e.initial,family.initial,'Wrong paired gate initial state: '+e.id);
      const leaf=ownerGroups.get(e.id).filter(p=>p.collider&&p.parent===e.id&&e.pieces?.includes(p.id));
      assert.equal(leaf.length,1,'Missing/duplicate owned gate collider: '+e.id);
      const [p]=leaf;
      assert.deepEqual(p.position,e.position,'Gate collider mismatches interaction: '+e.id);
      assert.ok(e.travel[0]===0&&e.travel[1]===0&&Math.abs(e.travel[2])>.001,'Gate travel not horizontal along track: '+e.id);
      const open=piecePose(p,e,{value:1,current:1});
      assert.ok(Math.abs(open.position[2]-p.position[2]-e.travel[2])<1e-6,'Gate collider did not translate: '+e.id);
      return {p,e,open};
    });
    const [a,b]=panels;
    assert.ok(Math.abs(a.p.position[0]-b.p.position[0])>.05,'Paired gates occupy the same track: '+family.id);
    assert.ok(Math.abs(a.open.position[2]-b.open.position[2])<1e-6,'Paired gate leaves do not meet at parked position: '+family.id);
    assert.ok(a.e.travel[2]*b.e.travel[2]>0,'Paired gate leaves slide in opposite directions: '+family.id);
  }
  for(const added of estateFamilies){
    assert.equal(world.entities.filter(e=>e.family===added.id&&e.id===added.entityId).length,1,
      'Missing estate family: '+added.id+' / '+added.entityId);
  }
  return {owners,ownerGroups};
}
