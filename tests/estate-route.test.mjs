import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {defaults} from '../src/contract.ts';
import {SceneIndex, RADIUS, STEP} from '../src/game/scene.ts';
import {Walker} from '../src/game/player.ts';
import {stepVehicle,parkedPoseSafe} from '../src/game/vehicles.ts';

test('Actual spawn can continuously walk east through the connector, gate and plot, then return home',()=>{
  const world=buildWorld();
  // SceneIndex intentionally accepts raw object-state overrides; initialize
  // the authored normally-open villa gate leaves just as actual Game does.
  // This preserves the full original continuous route, never bypassing a
  // closed collider or teleporting the player.
  const gates=Object.fromEntries(world.entities.filter(e=>e.effect==='villa-drive-gate'||e.effect==='villa-ped-gate').map(e=>[e.id,{value:e.initial,current:e.initial}]));
  const scene=new SceneIndex(world,gates);
  const walker=new Walker(scene,()=>{});
  const pos=walker.player.position;
  assert.deepEqual(pos,[0,0,19]);
  assert.equal(walker.player.yaw,0);
  assert.ok(world.entities.some(e=>e.id==='EXT_STREET-01'));
  const dt=1/60;

  // Reproduce the browser attempt: hold east (D) from the original spawn,
  // at its real z=19 instead of testing only the road centre at z=22.
  for(let i=0;i<12*60;i++)walker.tick({right:1,run:true},dt,defaults,'clear');
  assert.ok(pos[0]>=42 && pos[0]<=49, 'spawn-to-west-road stopped at '+pos);
  assert.ok(Math.abs(pos[2]-19)<.01,'east input drifted from original spawn line '+pos);
  assert.equal(scene.zoneAt(pos)?.id,'EXT_ESTATE_ROAD_WEST');

  // Navigate using continuous player ticks, never warp or directly set pose.
  // Each short route is bounded by a travel-time budget, allowing acceleration
  // and braking but not permitting a stuck player to silently pass.
  function advance(x,z,zone){
    const start=Math.hypot(x-pos[0],z-pos[2]);
    walker.stop();
    const limit=Math.ceil((start/1.78+3)*60);
    for(let i=0;i<limit;i++){
      const dx=x-pos[0],dz=z-pos[2],d=Math.hypot(dx,dz);
      if(d<.065)break;
      const scale=Math.min(1,d/.25)/d;
      const previousY=pos[1];
      walker.tick({right:dx*scale,forward:-dz*scale},dt,defaults,'clear');
      assert.ok(scene.portableSafe(pos),'outside site '+pos);
      assert.ok(walker.player.grounded,'lost ground '+pos);
      assert.ok(Math.abs(pos[1]-previousY)<=STEP+.006,'excessive step '+pos);
      assert.ok(!scene.blocked(pos,undefined,RADIUS),'inside collider '+pos);
    }
    assert.ok(Math.hypot(pos[0]-x,pos[2]-z)<.08,'unreachable ['+x+','+z+'] from '+pos);
    if(zone)assert.equal(scene.zoneAt(pos)?.id,zone,'wrong zone at '+pos);
  }
  advance(45.5,22,'EXT_ESTATE_ROAD_WEST');
  advance(45.5,-28.5,'EXT_ESTATE_ROAD_WEST');
  advance(102.5,-28.5,'EXT_ESTATE_ROAD_EAST');
  advance(102.5,22,'EXT_ESTATE_ROAD_EAST');
  advance(112.5,22,'EXT_ESTATE_ROAD_GATE');
  const gate=world.zones.find(z=>z.id==='EXT_ESTATE_GATE');
  assert.ok(gate && pos[0]>=gate.min[0] && pos[0]<=gate.max[0] && pos[2]>=gate.min[2] && pos[2]<=gate.max[2], 'gate opening not reached');
  advance(130,22,'EXT_ESTATE_EXIT');
  advance(150.5,22,'EXT_ESTATE_EXIT_T');
  advance(150.5,34,'EXT_ESTATE_EXIT_T');
  for(let i=0;i<240;i++)walker.tick({forward:-1},dt,defaults,'clear');
  assert.ok(pos[2]<36.7 && pos[2]>36,'visible exit barrier failed '+pos);
  assert.ok(walker.player.grounded);
  advance(150.5,22,'EXT_ESTATE_EXIT_T');
  advance(112.5,22,'EXT_ESTATE_ROAD_GATE');
  advance(102.5,22,'EXT_ESTATE_ROAD_EAST');
  advance(102.5,-28.5,'EXT_ESTATE_ROAD_EAST');
  advance(61.5,-28.5,'EXT_ESTATE_ROAD_NORTH');
  advance(45.5,-28.5,'EXT_ESTATE_ROAD_WEST');
  advance(45.5,-15.5,'EXT_ESTATE_ROAD_WEST');
  advance(58.985,-14.392,'EXT_ESTATE_PLOT_01');
  advance(45.5,-15.5,'EXT_ESTATE_ROAD_WEST');
  advance(45.5,22,'EXT_ESTATE_ROAD_WEST');
  advance(0,22,'EXT_STREET');
  advance(0,19,'EXT_STREET');
});


test('Car and motor use the exit asphalt and steer at the T, while unsupported scenery remains outside',()=>{
  const world=buildWorld(), scene=new SceneIndex(world,{});
  assert.ok(!scene.portableSafe([135,0,32]));
  assert.ok(!scene.portableSafe([153,0,40]));
  for(const kind of ['car','motor']){
    const vehicle={id:'exit-'+kind,kind,position:[110,0,22],yaw:-Math.PI/2,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:true};
    assert.ok(parkedPoseSafe(vehicle,scene,[]));
    const tick=(input)=>{stepVehicle(vehicle,input,1/60,scene,[]);assert.ok(parkedPoseSafe(vehicle,scene,[]),'invalid hull '+vehicle.position);};
    const turnAt=kind==="motor"?148:145.8;
    for(let i=0;i<1200&&vehicle.position[0]<turnAt;i++)tick({forward:.28});
    assert.ok(vehicle.position[0]>=turnAt, "connector blocked "+vehicle.position);
    for(let i=0;i<240&&vehicle.yaw>-3.10;i++)tick({forward:.21,right:1});
    for(let i=0;i<120;i++)tick({jump:true});
    assert.ok(vehicle.position[0]>148&&vehicle.position[0]<153,kind+' turn x '+vehicle.position);
    assert.ok(vehicle.position[2]>24&&vehicle.position[2]<30,kind+' turn z '+vehicle.position);
    assert.ok(Math.abs(vehicle.speed)<.01);
    for(let i=0;i<600;i++)tick({forward:.25});
    assert.ok(vehicle.position[2]>33&&vehicle.position[2]<36.7,'end guard failed '+vehicle.position);
    assert.ok(Math.abs(vehicle.speed)<.1);
  }
});