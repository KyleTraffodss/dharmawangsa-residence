/**
 * Per-piece smoke test using real rays, root game state, fixed ticks, save and
 * restore. Pose preparation/warps are intentional, not a claim of manual play.
 */
import {buildWorld} from '../../src/world/index.ts';
import {makeGame} from '../../src/game/index.ts';
import {buildArchitecture} from '../../src/world/architecture.ts';
import {writeFileSync} from 'node:fs';
const shell={zones:[],pieces:[],entities:[],stairs:[],palette:{}};
buildArchitecture(shell);
const w=buildWorld(),game=makeGame(w);
await game.ready;
const report={physics:game.physics,pieces:w.pieces.length,entities:w.entities.length,tests:[],failed:[]};
const L=3.85;
const traces={
 'EXT_STREET-03':[[2.45,0,18.96],[2.46,1.4,17.166]],
 'EXT_STREET-01':[[0,0,19],[0,1.64,16.69],[-.875,1.31,16.69]],
 'EXT_STREET-02':[[10.18,0,18.79],[10.31,1.29,16.7],[10.16,1.28,16.7]],
 'EXT_STREET-04':[[-2.9,0,19.45],[-2.9,1.45,18.03]],
 'EXT_STREET-05':[[1.35,0,18.93],[1.39,1.285,17.231]],
 'GF_LIVING-08':[[-6.9,0,6.89],[-6.7,1.53,8.08],[-7.893,1.12,8.081]],
 'EXT_GARDEN-10':[[-10.68,0,-4.05],[-12.084,1.34,-4],[-12.084,1.13,-2.958]],
 'GF_FOYER-01':[[0,0,8.29],[0,1.54,6.8],[-.878,1.38,6.158],[.86,0,4.469]],
 'GF_FOYER-08':[[-1.489,0,5.2],[-1.71,1.59,6.708],[-2.83,1.59,6.708]],
 'GF_FOYER-09':[[.88,0,8.264],[1.112,1.286,7.096]],
 'GF_SERVICE-01':[[2.59,0,-1.3],[4,1.22,-1.3],[4.484,1.23,-.682]],
 'GF_SERVICE-01.wc':[[5.695,0,-1.46],[5.5,1.31,-3],[4.933,1.38,-3.395]],
 'EXT_GARDEN-10.utility':[[10.561,0,-1.28],[12,1.32,-1.3],[12.412,1.26,-1.893]],
 'GF_SERVICE-01.garage':[[6.056,0,-1.523],[6,1.345,0],[5.407,1.29,.495]],
 'EXT_CARPORT-01':[[7.8,0,9.293],[8,1.43,8],[8,2.725,7.3]],
 'L2_LOUNGE-04':[[-8.35,L,-6.76],[-8.745,5.61,-7.908],[-7.803,5.7,-7.908]],
 'L2_OFFICE-08':[[.669,L,-6.831],[.84,5.61,-7.908],[-.54,5.61,-7.908]],
 'L2_OFFICE-portal':[[0,L,-1.068],[0,5.12,-2.5],[-.618,5.12,-3.07]],
 'L2_MASTER-07':[[6,L,-1.11],[6,5.064,-2.5],[5.402,5.064,-3.041]],
 'L2_BATH-01':[[6.66,L,-1.3],[8,5.092,-1.3],[8.526,5.092,-1.898]],
 'L2_MASTER-portal':[[5.5,L,-1.311],[5.5,5.119,0],[4.882,5.119,.53]],
 'L2_MASTER-05':[[7.382,L,6.744],[7.3,5.402,8.08],[8.397,5.093,8.081]],
 'GF_FOYER-10':[[.364,0,3.551],[1.508,2.387,3.863]],
 'L2_HALL_BALCONY-04':[[7.329,L,8.756],[7.221,4.936,9.928]],
 'L2_HALL_BALCONY-04.inside':[[.393,L,-1.41],[-.614,4.938,-.048]]
};
function point(pos,target){
  if(!game.walker.warp(pos,0,0,.04))throw Error('Unsafe test pose: '+pos.join(','));
  const [x,y,z]=target.map((n,i)=>n-game.eye[i]);
  game.player.yaw=Math.atan2(-x,-z);
  game.player.pitch=Math.atan2(y,Math.hypot(x,z));
  return game.refresh()?.id;
}
function tick(n){for(let i=0;i<n;i++)game.step(1/60,{});}
for(const e of shell.entities){
  const row={id:e.id,rays:[],actions:[]};
  report.tests.push(row);
  try{
    const [pos,target,openTarget,openPos]=traces[e.id];
    const old=game.objects[e.id].value;
    const approach=(isOpen)=>{
      const a=isOpen&&openPos?openPos:pos,b=isOpen&&openTarget?openTarget:target;
      const actual=point(a,b);row.rays.push({from:a,at:b,target:actual});
      if(actual!==e.id)throw Error('Aim '+(isOpen?'open':'closed')+' hit '+(actual??'nothing'));
    };
    const run=(verb)=>{
      const actual=game.act(verb);row.actions.push({verb,ok:actual.ok,sound:actual.sound});
      if(!actual.ok||actual.id!==e.id)throw Error(verb+' '+actual.message);
    };
    approach(old);run('inspect');
    if(e.kind==='appliance'){
      run('press');tick(22);
      if(game.objects[e.id].current<.99)throw Error('No bell pulse');
      tick(70);if(game.objects[e.id].current>.01)throw Error('Pulse stuck');
    }else if(e.kind!=='inspect'){
      for(const dst of [1-old,old]){
        run(dst?'open':'close');tick(87);
        if(Math.abs(game.objects[e.id].current-dst)>.002)throw Error('Motion did not reach end stop '+dst+' '+JSON.stringify(game.drainEvents().slice(-2)));
        const save=game.snapshot();if(!game.restore(save)||Math.abs(game.objects[e.id].current-dst)>.002)throw Error('Restore mismatch');
        row.persisted=true;approach(dst);
      }
    }
    row.ok=true;
  }catch(error){row.ok=false;report.failed.push({id:e.id,message:error.message});}
}
game.dispose();
writeFileSync(new URL('../../docs/architecture/portal-check.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log('A1 in furnished runtime:',report.tests.length,'entity tests;',report.failed);
process.exitCode=report.failed.length?1:0;
