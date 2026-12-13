// Blender input comes from the exact same world-space metre definitions as play.
import { buildArchitecture } from '../../src/world/architecture.ts';
import { palette } from '../../src/art/visuals/surfaces.ts';
const shell={zones:[],entities:[],pieces:[],stairs:[],palette:{...palette}};
buildArchitecture(shell);
if (process.argv.includes('--furnished')) {
  const { buildWorld }=await import('../../src/world/index.ts');
  const game=buildWorld(), own=new Set(shell.pieces.map(p=>p.id));
  const extras=game.pieces.filter(p=>!own.has(p.id));
  const materialNames = new Set([...Object.keys(game.palette)]);
  for(const p of extras)if(!materialNames.has(p.material))throw Error('missing: '+p.material);
  const {pieceOwners,piecePose}=await import('../../src/game/geometry.ts');
  const owners=pieceOwners(game);
  for(const p of extras){
    const e=owners.get(p.id);
    if(e)Object.assign(p,piecePose(p,e,{current:e.initial??0,value:e.initial??0}));
    delete p.parent;delete p.lod;
  }
  Object.assign(shell.palette,game.palette);
  shell.extras=extras;
  if(process.argv.includes('--leaves')){
    const T=await import('three');
    const {planting}=await import('../../src/art/visuals/planting.ts');
    const stage=new T.Scene(),branches=planting(stage,{});
    stage.updateMatrixWorld(true);
    const foliage=[],library=[],known=new Map(),m=new T.Matrix4();
    stage.traverse(obj=>{
      if(!obj.isInstancedMesh)return;
      const g=obj.geometry;
      if(!known.has(g)){
        const {position,color}=g.attributes;
        const index=g.index?.array??Array.from({length:position.count},(_,k)=>k);
        known.set(g,library.length);
        library.push({position:Array.from(position.array),rgb:Array.from(color.array),index:Array.from(index)});
      }
      const matrix=[];
      for(let i=0;i<obj.count;i++){
        obj.getMatrixAt(i,m);matrix.push(m.premultiply(obj.matrixWorld).toArray());
      }
      foliage.push({name:obj.name,geometry:known.get(g),matrix});
    });
    shell.canopy={library,foliage};branches.dispose();
  }
}
for(const p of shell.pieces)if(!shell.palette[p.material])throw Error('Missing A1 material: '+p.material);
process.stdout.write(JSON.stringify(shell));
