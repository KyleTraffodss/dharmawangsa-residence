import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildWorld} from '../src/world/index.ts';
import {planting} from '../src/art/visuals/planting.ts';
const EPS=1e-5;
function pieceBounds(piece){
 const rotation=new T.Quaternion().setFromEuler(new T.Euler(...(piece.rotation??[0,0,0])));
 const transform=new T.Matrix4().compose(new T.Vector3(...piece.position),rotation,new T.Vector3(1,1,1));
 const b=new T.Box3();
 if(piece.vertices&&piece.faces){for(const p of piece.vertices)b.expandByPoint(new T.Vector3(...p).applyMatrix4(transform));}
 else b.set(new T.Vector3(...piece.size.map(v=>-v*.5)),new T.Vector3(...piece.size.map(v=>v*.5))).applyMatrix4(transform);
 return b;
}
const overlap=(a,b)=>[0,1,2].every(i=>Math.min(a.max.getComponent(i),b.max.getComponent(i))-Math.max(a.min.getComponent(i),b.min.getComponent(i))>EPS);
function houseEnvelopes(w){
 const result=[];
 const grouped=(id,where)=>{
  const b=new T.Box3();const pieces=w.pieces.filter(where);assert.ok(pieces.length,id+' has no actual geometry');
  for(const p of pieces)b.union(pieceBounds(p));
  result.push([id,b]);
 };
 // Include the actual authored envelope (walls, projecting roof and canopy),
 // rather than just the plot boundary or a collision radius at ground level.
 for(let i=1;i<=10;i++){const id='legacyvilla.'+String(i).padStart(2,'0');grouped(id,p=>p.id.startsWith(id+'.'));}
 for(let i=1;i<=6;i++){const id=String(i).padStart(2,'0');grouped('villa.'+id,p=>p.id.startsWith('villa.'+id+'.')&&p.zone.startsWith('VILLA_'+id+'_'));}
 for(const z of w.zones.filter(z=>/^GF_|^L2_/.test(z.id)))result.push([z.id,new T.Box3(new T.Vector3(...z.min),new T.Vector3(...z.max))]);
 for(const p of w.pieces.filter(p=>p.id.startsWith('A1.')&&/\.hip-roof\.|\.fascia\.|\.teak-soffit\.|\.flashing\.|\.ridge-cap\.|\.hip-cap\./.test(p.id)))result.push([p.id,pieceBounds(p)]);
 grouped('A1.carport',p=>p.id.startsWith('A1.EXT_CARPORT.')&&p.position[1]+p.size[1]*.5>2);
 return result;
}
function circulationEnvelopes(w){
 const roads=w.pieces.filter(p=>p.size[0]>.4&&p.size[2]>.4&&p.position[1]+p.size[1]*.5<.3&&(
  p.material==='asphalt'||/\.perimeter-walk\.|\.approach\.|\.entry-pad\.|\.gate-pad\.|\.cross-walk\.|\.timber-deck\.|\.opposite-pavement\.|\.verge\.|\.walk\.|\.arrival\.(walk|drive)|facility\.park\.(promenade|entry\.)/.test(p.id)));
 const result=roads.map(p=>{const b=pieceBounds(p);b.max.y=p.material==='asphalt'||p.id.includes('.drive')?4.5:2.2;return [p.id,b];});
 for(const p of w.pieces.filter(p=>p.collider&&/\.garden-wall\.|\.rear-wall\.|\.side-wall\.|\.fence|\.opposite-wall\.|\.edge-planter\.|\.west-boundary\.|^estate\.boundary/.test(p.id)))result.push([p.id,pieceBounds(p)]);
 // All 31 connector infill pieces are protected, including the rest decks,
 // benches, planter rims, shrubs and their own tree crowns. Keep walk/rest/
 // turn volumes clear to pedestrian height, not only the thin paving.
 const connector=w.pieces.filter(p=>p.id.startsWith('connector.greenway.'));
 assert.equal(connector.length,31,'complete authored greenway geometry');
 for(const p of connector){
  const b=pieceBounds(p);
  if(/\.(walk|rest|turn)(\.|$)/.test(p.id))b.max.y=2.2;
  result.push([p.id,b]);
 }
 return result;
}
test('All 50 original actual rendered tree crowns, branch geometry, trunks and fallback meshes clear every hero, legacy and native villa plus finite road/walk volumes',()=>{
 const w=buildWorld(),scene=new T.Scene(),live=planting(scene,{}),trunks=w.pieces.filter(p=>p.material==='garden.trunk'&&!p.id.startsWith('connector.greenway.'));
 const houses=houseEnvelopes(w),circulation=circulationEnvelopes(w),seen=new Set(),seenProxy=new Set(),matrix=new T.Matrix4(),center=new T.Vector3(),point=new T.Vector3();
 assert.equal(trunks.length,50);assert.equal(houses.filter(([id])=>id.startsWith('legacyvilla.')).length,10);assert.equal(houses.filter(([id])=>id.startsWith('villa.')).length,6);
 let checks=0;
 const check=(id,b)=>{
  for(const [name,protectedBox] of [...houses,...circulation]){
   assert.ok(!overlap(b,protectedBox),id+' intersects '+name+' '+JSON.stringify({tree:[b.min.toArray(),b.max.toArray()],building:[protectedBox.min.toArray(),protectedBox.max.toArray()]}));checks++;
  }
  assert.ok(b.min.x>=-35.01&&b.max.x<=35.01&&b.min.z>=-42.01&&b.max.z<=70.01,id+' outside supported native neighborhood');
 };
 try{
  for(const mesh of scene.children.filter(o=>o instanceof T.InstancedMesh&&/kelapa|kamboja/.test(o.name))){
   const vertices=mesh.geometry.getAttribute('position');assert.ok(vertices.count>20);
   for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix);center.setFromMatrixPosition(matrix);
    const matches=trunks.filter(p=>Math.abs(p.position[0]-center.x)<EPS&&Math.abs(p.position[2]-center.z)<EPS);
    assert.equal(matches.length,1,'actual canopy has one matching authored trunk at '+center.toArray());
    const trunk=matches[0];assert.ok(!seen.has(trunk.id));seen.add(trunk.id);
    check(trunk.id+' actual trunk',pieceBounds(trunk));
    // Use every transformed actual renderer vertex, not the wider rotated
    // local-AABB approximation. .25 m is a conservative authored shader
    // motion guard, not a measured animation amplitude or live FPS claim.
    const b=new T.Box3();for(let j=0;j<vertices.count;j++)b.expandByPoint(point.fromBufferAttribute(vertices,j).applyMatrix4(matrix));
    check(trunk.id+' canopy (+.25m conservative wind guard)',b.expandByScalar(.25));
    // Exact immutable geometry identity, not an insertion-range assumption:
    // each fallback's first world vertex is its canopy anchor. The independent
    // shrubs that follow tree10 have root vertex y=-.024 on the ground,
    // unlike its actual fallback anchor y=1.08015. Match and check all 50
    // unique tree proxies; no tree/fence overlap is exempted.
    const proxies=w.pieces.filter(p=>p.material==='garden.canopy'&&p.vertices?.length&&
      p.vertices[0].every((v,k)=>Math.abs(v+p.position[k]-center.getComponent(k))<EPS));
    assert.equal(proxies.length,1,trunk.id+' unique seeded tree fallback anchor');
    assert.ok(!seenProxy.has(proxies[0].id),trunk.id+' fallback proxy reused');seenProxy.add(proxies[0].id);
    check(trunk.id+' actual fallback '+proxies[0].id,pieceBounds(proxies[0]));
    const start=w.pieces.indexOf(trunk)+1;let count=0;
    for(let j=start;j<w.pieces.length&&w.pieces[j].material==='garden.bark';j++){
     const part=w.pieces[j];check(trunk.id+' actual bark '+part.id,pieceBounds(part));count++;
    }
    assert.equal(count,mesh.name.includes('kelapa')?2:4,trunk.id+' authored branch/collar count');
   }
  }
  assert.equal(seen.size,50,'every original tree instance must be checked once');assert.equal(seenProxy.size,50,'all 50 exact matching fallback meshes must be checked once');
  assert.ok(checks>5000,'clearance must exhaust actual building and route pairs');
 }finally{live.dispose();}
 assert.equal(scene.children.length,0);
});
