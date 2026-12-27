import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildWorld} from '../src/world/index.ts';
import {ESTATE_LAYOUT} from '../src/world/estate.ts';
import {ESTATE_HOME_ASSIGNMENTS} from '../src/world/estate-homes/index.ts';
import {PREMIUM_VILLA_BAYS} from '../src/world/estate-homes/premium.ts';
import {UPPER_FLOOR, UPPER_ENTRY, UPPER_CORRIDOR, UPPER_STAIR} from '../src/world/estate-homes/upper-access.ts';
import {SceneIndex,HEIGHT,RADIUS,STEP} from '../src/game/scene.ts';
import {Walker} from '../src/game/player.ts';
import {defaults} from '../src/contract.ts';

function nativeTransform(id,facing){
  const [,rect]=ESTATE_LAYOUT.plots.find(([k])=>k===id);
  const cx=(rect[0]+rect[1])/2,cz=(rect[2]+rect[3])/2,s=facing==='west'?1:-1;
  return ([x,y,z])=>[cx-s*z,y,cz+s*x];
}
function advance(walker,scene,target,label){
  const p=walker.player.position,initial=Math.hypot(target[0]-p[0],target[2]-p[2]);
  walker.stop();
  for(let i=0;i<Math.ceil((initial/1.30+2)*60);i++){
    const dx=target[0]-p[0],dz=target[2]-p[2],distance=Math.hypot(dx,dz);
    if(distance<.033)break;
    const scale=Math.min(1,distance/.23)/distance,previous=p[1];
    walker.tick({right:dx*scale,forward:-dz*scale},1/60,defaults,'clear');
    assert.ok(walker.player.grounded,label+' airborne '+p);
    assert.ok(Math.abs(p[1]-previous)<=STEP+.005,label+' step exceeds physical limit '+p);
    assert.ok(scene.portableSafe(p)&&!scene.blocked(p,HEIGHT,RADIUS),label+' invalid capsule '+p);
  }
  assert.ok(Math.hypot(target[0]-p[0],target[2]-p[2])<.055,label+' path did not arrive, '+p+' toward '+target);
}
const world=buildWorld();
for(const [id,,facing] of ESTATE_HOME_ASSIGNMENTS){
  test('Villa '+id+' ascends real side stair, crosses all three furnished upstairs rooms, returns on foot',()=>{
    const local=nativeTransform(id,facing),bays=PREMIUM_VILLA_BAYS[id],prefix='villa.'+id+'.';
    const doors=world.entities.filter(e=>e.id.startsWith(prefix+'door.upper-'));
    assert.equal(doors.length,3,id+' upper door count');
    const ground=local([1,.075,4.2]),closed=new SceneIndex(world,{});
    for(const door of doors){
      const p=[door.position[0],UPPER_FLOOR,door.position[2]];
      assert.ok(closed.blocked(p,HEIGHT,RADIUS),'closed door not solid '+door.id);
    }
    const states=Object.fromEntries(doors.map(e=>[e.id,{value:1,current:1}]));
    const scene=new SceneIndex({...world,spawn:ground,spawnYaw:0},states);
    const walker=new Walker(scene,()=>{}),sx=(UPPER_STAIR.left+UPPER_STAIR.right)/2;
    const march=(x,z,label)=>advance(walker,scene,local([x,0,z]),id+' '+label);
    walker.player.position[1]=scene.support(ground).y;
    march(1,3.8,'arrival');march(3.7,3.8,'side garden');march(sx,3.8,'stair approach');
    for(const z of [3.25,2.5,1.0,-.5,-2.0,-3.05,UPPER_ENTRY])march(sx,z,'stair uphill');
    assert.ok(Math.abs(walker.player.position[1]-UPPER_FLOOR)<.002,id+' wrong upper floor height');
    assert.equal(scene.zoneAt(walker.player.position)?.id,'VILLA_'+id+'_UPPER_LANDING');
    march(bays[2][1]-.60,UPPER_ENTRY,'through upper entry');
    // Turn around the actual far end of the open inward-swinging leaf.
    march(bays[2][1]-1.78,UPPER_ENTRY,'clear open door swing');
    march(bays[2][1]-1.78,UPPER_CORRIDOR,'right suite approach');
    for(const i of [2,1,0]){
      const [l,r]=bays[i],x=(l+r)/2;
      march(x,UPPER_CORRIDOR,'room '+(i+1));
      const p=walker.player.position,zone=scene.zoneAt(p),support=scene.support(p);
      assert.equal(zone?.id,'VILLA_'+id+'_UPPER_ROOM_'+(i+1),id+' room identity '+(i+1));
      assert.ok(zone.floor===UPPER_FLOOR&&support.piece?.surface&&Math.abs(support.y-UPPER_FLOOR)<.002,id+' unsupported room '+(i+1));
      assert.ok(world.pieces.some(part=>part.zone===zone.id&&part.id.includes('-interior-')&&part.collider),id+' empty or nonphysical furnished room '+(i+1));
    }
    for(const i of [1,2]){
      const [l,r]=bays[i];march((l+r)/2,UPPER_CORRIDOR,'return bridge '+i);
    }
    march(bays[2][1]-1.78,UPPER_CORRIDOR,'return right suite');
    march(bays[2][1]-1.78,UPPER_ENTRY,'return clear leaf');march(bays[2][1]-.60,UPPER_ENTRY,'return door');
    march(sx,UPPER_ENTRY,'return landing');march(sx,-3.05,'return stair top');
    for(const z of [-2,-.5,1,2.5,3.25,3.8])march(sx,z,'stair downhill');
    assert.ok(walker.player.position[1]<.20,id+' descent failed');
    march(3.7,3.8,'return garden');march(1,3.8,'return path');march(1,4.2,'original arrival');
    assert.ok(Math.abs(walker.player.position[1]-.075)<.02,id+' return ground changed');
  });
}
