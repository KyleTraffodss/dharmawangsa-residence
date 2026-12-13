/** Load the Blender export in the installed Three revision and compare it to play. */
import assert from 'node:assert/strict';
import { readFileSync,writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildArchitecture } from '../../src/world/architecture.ts';
const path=(name)=>new URL(name,import.meta.url);
const binary=readFileSync(path('../../public/assets/architecture/residence.glb'));
const ab=binary.buffer.slice(binary.byteOffset,binary.byteOffset+binary.byteLength);
const gltf=await new GLTFLoader().parseAsync(ab,'');
const shell={zones:[],stairs:[],pieces:[],entities:[],palette:{}};
buildArchitecture(shell);
const names=new Map(shell.pieces.map(p=>[p.id,p]));
const entities=new Map(shell.entities.map(e=>[e.id,e]));
const report={generator:gltf.asset.generator,three:T.REVISION,glbBytes:binary.length,sha256:createHash('sha256').update(binary).digest('hex'),
  meshes:0,triangles:0,materials:new Set(),colliders:0,pivots:0,uv0:0,uv1:0,uv1AreaZero:0,badNormals:0,maxMetreError:0,maxRadiansError:0};
const center=new T.Vector3(),q=new T.Quaternion(),expected=new T.Quaternion(),size=new T.Vector3();
gltf.scene.updateMatrixWorld(true);
gltf.scene.traverse(o=>{
  const u=o.userData;
  if(u.instanceId){
    assert(entities.has(u.instanceId),'Unknown joint '+u.instanceId);
    const e=entities.get(u.instanceId);const v=e.pivot??e.position;
    assert.ok(o.getWorldPosition(center).distanceTo(new T.Vector3(...v))<1e-4,e.id);
    assert.equal(u.kind,e.kind);
    if(e.travel)assert.ok(u.travel.every((d,i)=>Math.abs(d-e.travel[i])<1e-5));
    if(e.angle)assert.ok(Math.abs(u.angle-e.angle)<1e-4);
    entities.delete(u.instanceId);report.pivots++;
  }
  if(!o.isMesh)return;
  report.meshes++;
  const id=u.pieceId,p=names.get(id);
  assert(p,id);names.delete(id);
  assert.equal(u.classification,p.role,id);assert.equal(u.zoneId,p.zone,id);
  assert.equal(u.collider,p.collider,id);if(u.collider)report.colliders++;
  if(p.parent)assert.equal(o.parent.userData.instanceId,p.parent);
  report.materials.add(o.material.name);assert.equal(o.material.name,p.material,id);
  const geom=o.geometry;
  const attrs=geom.attributes;report.triangles+=(geom.index?.count??attrs.position.count)/3;
  if(attrs.uv)report.uv0++;
  if(attrs.uv1)report.uv1++;
  for(const [attr,a] of Object.entries(attrs))assert.ok(a.array.every(Number.isFinite),attr+' '+id);
  for(let j=0;j<attrs.normal.count;j++){
    if(Math.abs(center.fromBufferAttribute(attrs.normal,j).length()-1)>.001)report.badNormals++;
    for(const v of [attrs.uv1.getX(j),attrs.uv1.getY(j)])assert(v>=0&&v<=1,'UV1 range '+id);
  }
  const n=geom.index?.count??attrs.position.count;
  const u1=attrs.uv1;
  for(let j=0;j<n;j+=3){
    const [a,b,c]=[j,j+1,j+2].map(j=>geom.index?.getX(j)??j);
    const area=(u1.getX(b)-u1.getX(a))*(u1.getY(c)-u1.getY(a))-(u1.getX(c)-u1.getX(a))*(u1.getY(b)-u1.getY(a));
    if(Math.abs(area)<1e-15)report.uv1AreaZero++;
  }
  o.matrixWorld.decompose(center,q,size);
  const m=center.distanceTo(new T.Vector3(...p.position));
  report.maxMetreError=Math.max(m,report.maxMetreError);
  const r=q.angleTo(expected.setFromEuler(new T.Euler(...(p.rotation??[0,0,0]),'XYZ')));
  report.maxRadiansError=Math.max(r,report.maxRadiansError);
  assert(m<1e-4,id+': centre '+m);
  assert(r<1e-4,id+': orientation '+r);
});
assert.equal(names.size,0);assert.equal(entities.size,0);
assert.equal(report.badNormals,0);assert.equal(report.uv1AreaZero,0);
assert.equal(report.uv0,report.meshes);assert.equal(report.uv1,report.meshes);
report.materials=report.materials.size;
writeFileSync(path('../../docs/architecture/glb-check.json'),JSON.stringify(report,null,2)+'\n');
console.log(report);
