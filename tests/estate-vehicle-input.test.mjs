import {test} from 'node:test';
import assert from 'node:assert/strict';
import {retainVehicleMovement} from '../src/game/control-transition.ts';
test('Vehicle transition preserves physical WASD, discards held interact/brake and synthetic stale keys',()=>{
 const keys=new Set(['KeyW','KeyD','KeyA','KeyE','Space','ShiftLeft']);
 const physical=new Map([['KeyW','KeyW'],['KeyL','KeyD'],['KeyE','KeyE'],['Space','Space'],['ShiftLeft','ShiftLeft'],['KeyS','KeyS']]);
 retainVehicleMovement(keys,physical);
 assert.deepEqual([...keys],['KeyW','KeyD']);assert.deepEqual([...physical],[['KeyW','KeyW'],['KeyL','KeyD']]);
 // A normal physical keyup clears the retained remapped action without repeat.
 const mapped=physical.get('KeyL');physical.delete('KeyL');keys.delete(mapped);
 assert.deepEqual([...keys],['KeyW']);
});
