import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {families,byFamily} from './qa/common.mjs';
import {estateFamilies,estateByFamily} from './qa/estate-families.mjs';
import {familyOf,validateWorld} from './qa/world.mjs';

const expected=[
  {id:'EXT_FACILITY_POOL-01',zone:'EXT_FACILITY_POOL',priority:'P0',entityId:'facility.pool.steps',kind:'pool',required:['enter','exit']},
  {id:'EXT_FACILITY_POOL-02',zone:'EXT_FACILITY_POOL',priority:'P0',entityId:'facility.pool.swim',kind:'pool',required:['swim','dive','surface']},
];

test('estate catalog extends, not replaces, the frozen 159-family catalog',()=>{
  assert.equal(families.length,159);
  assert.equal(byFamily.size,159);
  assert.deepEqual(byFamily.get('EXT_POOL-01').required,['enter','exit']);
  assert.deepEqual(byFamily.get('EXT_POOL-02').required,['swim','dive','surface']);
  assert.equal(estateByFamily.size,2);
  assert.deepEqual(estateFamilies.map(({label,...row})=>row),expected);
  for(const row of expected){
    assert.ok(!byFamily.has(row.id));
    assert.equal(estateByFamily.get(row.id).entityId,row.entityId);
  }
});

test('actual world declares both communal pool identities and the entire inventory validates',()=>{
  const world=buildWorld();
  validateWorld(world);
  for(const row of expected){
    const matches=world.entities.filter(e=>familyOf(e)===row.id);
    assert.equal(matches.length,1);
    const [found]=matches;
    assert.equal(found.id,row.entityId);
    assert.equal(found.kind,row.kind);
    assert.equal(found.zone,row.zone);
    assert.equal(found.family,row.id);
  }
  for(const family of ['EXT_POOL-01','EXT_POOL-02']){
    assert.ok(world.entities.some(e=>familyOf(e)===family),'Private pool family lost: '+family);
  }
});

test('canonical validator rejects unknown, misbound or omitted communal families',()=>{
  const world=buildWorld();
  const change=patch=>({...world,entities:world.entities.map(e=>e.id==='facility.pool.steps'?{...e,...patch}:e)});
  assert.throws(()=>validateWorld(change({family:'EXT_FACILITY_POOL-99'})),/Unknown family: EXT_FACILITY_POOL-99/);
  assert.throws(()=>validateWorld(change({family:'EXT_FACILITY_POOL-02'})),/Wrong estate family entity: EXT_FACILITY_POOL-02/);
  assert.throws(()=>validateWorld(change({zone:'EXT_POOL'})),/Wrong estate family zone: EXT_FACILITY_POOL-01/);
  assert.throws(()=>validateWorld(change({kind:'inspect'})),/Wrong estate family kind: EXT_FACILITY_POOL-01/);
  assert.throws(()=>validateWorld(change({family:undefined})),/Missing estate family: EXT_FACILITY_POOL-01/);
});
