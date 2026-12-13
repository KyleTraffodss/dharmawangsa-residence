// Portal clearances against fitted structure and furnished rest-state solids.
// Runtime handles moving player and carried items separately.
import { buildArchitecture } from '../../src/world/architecture.ts';
import { buildWorld } from '../../src/world/index.ts';
import { Box, pieceOwners } from '../../src/game/geometry.ts';
import { writeFileSync } from 'node:fs';
const shell={zones:[],entities:[],pieces:[],palette:{},stairs:[]};
buildArchitecture(shell);
const w=buildWorld(),owners=pieceOwners(w),n=60;
const solids=w.pieces.filter(p=>p.collider).map(p=>{
  const e=owners.get(p.id);
  return new Box(p,e,e?{current:e.initial??0,value:e.initial??0}:undefined);
});
const tests=[];
for(const e of shell.entities){
  if(!['slider','hinge'].includes(e.kind))continue;
  const leaves=solids.filter(b=>b.entity?.id===e.id);
  if(!leaves.length)throw Error('Missing portal collider '+e.id);
  const hits=new Map();
  for(let k=0;k<=n;k++){
    for(const b of leaves){
      const pose=new Box(b.piece,e,{current:k/n,value:k/n});
      for(const item of solids){
        if(item.entity?.id===e.id||!pose.overlaps(item,.002))continue;
        const id=item.piece.id,hit=hits.get(id)??{id,from:k/n,to:k/n};
        hit.to=k/n;hits.set(id,hit);
      }
    }
  }
  tests.push({id:e.id,colliderCount:leaves.length,intersections:[...hits.values()]});
}
const failures=tests.filter(t=>t.intersections.length);
const result={samples:n+1,restSolids:solids.length,toleranceM:.002,tests,failures:failures.length};
writeFileSync(new URL('../../docs/architecture/sweep.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.log(tests.length,'articulations against',solids.length,'solids.',JSON.stringify(failures,null,2));
process.exitCode=failures.length?1:0;
