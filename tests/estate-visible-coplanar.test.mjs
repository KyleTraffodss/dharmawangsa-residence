import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {makeCarModel} from '../src/art/vehicles/car.ts';
import {makeMotorModel} from '../src/art/vehicles/motor.ts';
import {contextVillaGeometry} from '../src/art/visuals/estate-context-homes.ts';

const tolerance=1e-5,quant=v=>Math.round(v/tolerance);
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const area=a=>a.reduce((s,p,i)=>s+p[0]*a[(i+1)%a.length][1]-p[1]*a[(i+1)%a.length][0],0)/2;
function intersection(a,b){
 let out=a;const sign=Math.sign(area(b));
 for(let i=0;i<3&&out.length;i++){
  const c=b[i],d=b[(i+1)%3],prev=out;out=[];
  for(let j=0;j<prev.length;j++){
   const p=prev[j],r=prev[(j+1)%prev.length],fp=cross(c,d,p)*sign,fr=cross(c,d,r)*sign;
   const pin=fp>=-1e-9,rin=fr>=-1e-9;
   if(pin)out.push(p);
   if(pin!==rin){const k=fp/(fp-fr);out.push([p[0]+k*(r[0]-p[0]),p[1]+k*(r[1]-p[1])]);}
  }
 }
 return out;
}
/** Compare actual transformed triangles, not merely coincident AABBs.
 * A positive-area coplanar intersection is a defect only if a ray from
 * outside along either normal reaches its overlapping surface first.
 * Internal face contacts between solid volume pieces are harmless here. */
function visibleCoplanar(root){
 root.updateMatrixWorld(true);const planes=new Map(),meshes=[];
 root.traverseVisible(o=>{if(o instanceof T.Mesh)meshes.push(o);});
 for(const m of meshes){
  const g=m.geometry,p=g.attributes.position,ix=g.index?.array;
  for(let i=0;i<(ix?.length??p.count);i+=3){
   const vs=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(p,ix?ix[i+j]:i+j).applyMatrix4(m.matrixWorld));
   const n=vs[1].clone().sub(vs[0]).cross(vs[2].clone().sub(vs[0]));if(n.lengthSq()<1e-15)continue;n.normalize();
   const magn=[Math.abs(n.x),Math.abs(n.y),Math.abs(n.z)],k=magn.indexOf(Math.max(...magn));
   n.multiplyScalar(Math.sign(n.getComponent(k)));const d=n.dot(vs[0]),key=[quant(n.x),quant(n.y),quant(n.z),quant(d)].join(':');
   const xy=vs.map(w=>w.toArray().filter((_,j)=>j!==k));let list=planes.get(key);if(!list)planes.set(key,list=[]);list.push({n,d,k,xy});
  }
 }
 let candidates=0,exposed=0;const ray=new T.Raycaster(),examples=[];
 for(const list of planes.values())for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
  const a=list[i],b=list[j],poly=intersection(a.xy,b.xy);if(poly.length<3||Math.abs(area(poly))<=2e-7)continue;
  candidates++;
  const uv=[poly.reduce((s,p)=>s+p[0],0)/poly.length,poly.reduce((s,p)=>s+p[1],0)/poly.length],xyz=[0,0,0];let ix=0;
  for(let k=0;k<3;k++)if(k!==a.k)xyz[k]=uv[ix++];
  xyz[a.k]=(a.d-a.n.toArray().reduce((sum,n,k)=>sum+(k===a.k?0:n*xyz[k]),0))/a.n.getComponent(a.k);
  const center=new T.Vector3(...xyz);let seen=false;
  for(const s of [-1,1]){
   ray.set(center.clone().addScaledVector(a.n,s*10),a.n.clone().multiplyScalar(-s));
   const hits=ray.intersectObjects(meshes,false);
   if(hits.length&&Math.abs(hits[0].distance-10)<3e-5&&hits.filter(x=>Math.abs(x.distance-10)<3e-5).length>1)seen=true;
  }
  if(seen){exposed++;if(examples.length<4)examples.push(xyz);}
 }
 return {candidates,exposed,examples};
}
test('Coplanar detector rejects overlapping exposed planes and allows separated surfaces',()=>{
 const root=new T.Group(),g=new T.PlaneGeometry(1,1),a=new T.MeshBasicMaterial({color:0xff0000,side:T.DoubleSide}),b=new T.MeshBasicMaterial({color:0x00ff00,side:T.DoubleSide});
 const first=new T.Mesh(g,a),second=new T.Mesh(g,b);root.add(first,second);
 try{assert.ok(visibleCoplanar(root).exposed>0);second.position.z=.002;assert.equal(visibleCoplanar(root).exposed,0);}
 finally{g.dispose();a.dispose();b.dispose();}
});
test('Native vehicle trim and cabin have no exposed coplanar overlap through actual articulated transforms',()=>{
 const state={id:'test',kind:'car',position:[0,0,0],yaw:0,speed:0,steering:0,wheelRotation:0,suspension:0,occupied:true,doors:{driver:0,guest:0,tailgate:0}};
 const car=makeCarModel(),motor=makeMotorModel();
 try{
  car.update(state);let r=visibleCoplanar(car.group);assert.ok(r.candidates>0,'internal closed surface contacts should be detected');
  assert.equal(r.exposed,0,JSON.stringify(r.examples));
  car.update({...state,position:[4,.03,-8],yaw:.7,doors:{driver:1,guest:1,tailgate:1},steering:.38,wheelRotation:.45,suspension:.03});
  r=visibleCoplanar(car.group);assert.equal(r.exposed,0,JSON.stringify(r.examples));
  motor.update({...state,kind:'motor'});r=visibleCoplanar(motor.group);assert.equal(r.exposed,0,JSON.stringify(r.examples));
  motor.update({...state,kind:'motor',position:[18,.02,-7],yaw:1.2,steering:.45,speed:4,wheelRotation:.77,suspension:.02});
  r=visibleCoplanar(motor.group);assert.equal(r.exposed,0,JSON.stringify(r.examples));
 }finally{car.dispose();motor.dispose();}
});
test('All six horizon villa styles have no exposed coplanar roof, plinth, window or furnishing surfaces at either LOD',()=>{
 const styles=['modern','tropical','limestone','urban','courtyard','gallery'],material=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true});
 try{
  for(const [i,style] of styles.entries())for(const layout of [undefined,i%3]){
   const g=contextVillaGeometry(style,layout),root=new T.Group();root.add(new T.Mesh(g.body,material));if(g.glass)root.add(new T.Mesh(g.glass,material));
   try{const r=visibleCoplanar(root);assert.ok(r.candidates>0,'internal wall/floor joins should be detected '+style);assert.equal(r.exposed,0,style+':'+layout+' '+JSON.stringify(r.examples));}
   finally{g.body.dispose();g.glass?.dispose();}
  }
 }finally{material.dispose();}
});
