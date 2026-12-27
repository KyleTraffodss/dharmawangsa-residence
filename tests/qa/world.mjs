import assert from 'node:assert/strict';
import {byFamily,zones} from './common.mjs';
import {estateFamilies,estateByFamily} from './estate-families.mjs';
import {pieceOwners} from '../../src/game/geometry.ts';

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
  for(const e of world.entities){
    vec(e.position,e.id);
    for(const name of ['anchor','pivot','travel','exit'])if(e[name])vec(e[name],e.id+' '+name);
    if(e.angle!=null)assert.ok(Number.isFinite(e.angle),'Bad angle: '+e.id);
    if(e.range!=null)assert.ok(e.range>0&&e.range<=5,'Out-of-contract reach: '+e.id);
    assert.ok(e.label?.trim(),'Missing prompt name: '+e.id);
    assert.ok(zoneIds.has(e.zone),'Unknown entity zone: '+e.id+' / '+e.zone);
    const family=familyOf(e);
    if(family)assert.ok(byFamily.has(family)||estateByFamily.has(family)||family===e.zone+'-portal','Unknown family: '+family+' / '+e.id);
    const added=estateByFamily.get(family);
    if(added){
      assert.equal(e.id,added.entityId,'Wrong estate family entity: '+family);
      assert.equal(e.zone,added.zone,'Wrong estate family zone: '+family);
      assert.equal(e.kind,added.kind,'Wrong estate family kind: '+family);
    }
    for(const name of e.pieces??[])assert.ok(pieceIds.has(name)||groupIds.has(name),'Missing piece/group: '+e.id+' / '+name);
    assert.ok(ownerGroups.get(e.id).length,'No physical mesh binding: '+e.id);
    if(e.kind==='slider'||e.kind==='curtain')assert.ok(e.travel?.some(x=>Math.abs(x)>.001),'Slider has zero travel: '+e.id);
    if(e.kind==='hinge')assert.ok(e.pivot,'Missing hinge pivot: '+e.id);
  }
  for(const added of estateFamilies){
    assert.equal(world.entities.filter(e=>e.family===added.id&&e.id===added.entityId).length,1,
      'Missing estate family: '+added.id+' / '+added.entityId);
  }
  return {owners,ownerGroups};
}
