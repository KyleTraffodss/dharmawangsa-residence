// Narrow structural checker for this project's static, embedded Blender GLBs;
// not a replacement for the Khronos validator, proof of art quality or runtime GPU data.
// https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html §§3.6, 3.7, 4
import assert from 'node:assert/strict';

const widthByType = {SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16};
const componentTypes = {
  5120:[1,'getInt8'],5121:[1,'getUint8'],5122:[2,'getInt16'],5123:[2,'getUint16'],
  5125:[4,'getUint32'],5126:[4,'getFloat32']
};
const index = (list,i,context) => {
  assert.ok(Number.isInteger(i)&&list?.[i]!==undefined,'Invalid '+context+' index '+i);
  return list[i];
};
const nat = n=>Number.isSafeInteger(n)&&n>=0;

export function analyzeGLB(bytes) {
  assert.ok(bytes.length>=28 && bytes.toString('ascii',0,4)==='glTF','Bad GLB signature');
  assert.equal(bytes.readUInt32LE(4),2,'GLB container version');
  assert.equal(bytes.readUInt32LE(8),bytes.length,'Truncated GLB');
  let offset=12;
  const chunks=[];
  while(offset<bytes.length) {
    assert.ok(offset+8<=bytes.length,'Incomplete GLB chunk header');
    const length=bytes.readUInt32LE(offset),type=bytes.readUInt32LE(offset+4);
    offset+=8;
    assert.ok(length%4===0&&offset+length<=bytes.length,'Chunk exceeds file or is not padded');
    chunks.push({type,data:bytes.subarray(offset,offset+length)});
    offset+=length;
  }
  assert.equal(chunks[0]?.type,0x4E4F534A,'Missing JSON');
  assert.equal(chunks[1]?.type,0x004E4942,'Missing embedded BIN');
  const gltf=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(chunks[0].data));
  assert.equal(gltf.asset?.version,'2.0','glTF version');
  assert.equal(gltf.buffers?.length,1,'Project exports must be self-contained');
  const bin=chunks[1].data, bound=gltf.buffers[0].byteLength;
  assert.ok(nat(bound)&&bin.length>=bound&&bin.length-bound<4,'Bad embedded buffer size');
  assert.ok(!gltf.buffers[0].uri,'External GLB buffers forbidden');
  for(const image of gltf.images??[]){
    assert.ok(!image.uri&&image.mimeType,'Image must be embedded in GLB');
    index(gltf.bufferViews,image.bufferView,'image view');
  }
  for (const v of gltf.bufferViews??[]) {
    const start=v.byteOffset??0;
    assert.ok(v.buffer===0&&nat(start)&&nat(v.byteLength)&&start+v.byteLength<=bound,'Bad GLB buffer view');
  }
  const access = (gltf.accessors??[]).map(a=>{
    assert.ok(!a.sparse,'Sparse accessors outside this static export profile');
    const v=index(gltf.bufferViews,a.bufferView,'accessor view');
    const [stride,getter]=componentTypes[a.componentType]??[];
    const channels=widthByType[a.type];
    assert.ok(stride&&channels&&nat(a.count)&&a.count>0,'Unsupported accessor layout');
    const local=a.byteOffset??0,byteStride=v.byteStride??channels*stride;
    const last=local+(a.count-1)*byteStride+channels*stride;
    assert.ok(nat(local)&&nat(byteStride)&&byteStride>=channels*stride&&last<=v.byteLength,'Accessor out of bounds');
    const bytes=new DataView(bin.buffer,bin.byteOffset+(v.byteOffset??0)+local,last-local);
    const read=(i,j=0)=>bytes[getter](i*byteStride+j*stride,true);
    if(a.componentType===5126) {
      for(let i=0;i<a.count;i++)for(let j=0;j<channels;j++)
        if(!Number.isFinite(read(i,j))) assert.fail('Nonfinite GLB vertex data');
    }
    return {...a,read};
  });
  const meshes=(gltf.meshes??[]).map(mesh=>{
    let tris=0;
    const stats={primitives:0,uv0:0,uv1:0,normals:0,material:0};
    assert.ok(mesh.primitives?.length,'Empty GLB mesh');
    for(const part of mesh.primitives){
      const attrs=part.attributes;
      const pos=index(access,attrs.POSITION,'position');
      assert.equal(pos.type,'VEC3','Expected vec3 positions');
      for (const [key,n] of Object.entries(attrs)) {
        const attrib=index(access,n,key);
        assert.equal(attrib.count,pos.count,key+' count mismatch');
      }
      if(part.material!==undefined){index(gltf.materials,part.material,'material');stats.material++;}
      if(attrs.TEXCOORD_0!==undefined)stats.uv0++;
      if(attrs.TEXCOORD_1!==undefined)stats.uv1++;
      if(attrs.NORMAL!==undefined)stats.normals++;
      stats.primitives++;
      let count=pos.count;
      if(part.indices!==undefined){
        const ids=index(access,part.indices,'primitive indices');
        assert.ok(ids.type==='SCALAR'&&[5121,5123,5125].includes(ids.componentType),'Bad GLB indices type');
        count=ids.count;
        for(let i=0;i<count;i++)if(ids.read(i)>=pos.count)assert.fail('GLB index outside vertex array');
      }
      if((part.mode??4)===4){
        assert.equal(count%3,0,'Incomplete triangle');
        tris+=count/3;
      }
    }
    return {tris,...stats};
  });
  const scene=index(gltf.scenes,gltf.scene??0,'scene');
  const seen=new Set();
  let instances=0, sceneTriangles=0, named=0, metadata=0;
  function visit(i){
    assert.ok(!seen.has(i),'Cycle or aliased GLB scene node');
    seen.add(i);
    const n=index(gltf.nodes,i,'node');
    if(n.name)named++;
    if(n.extras&&Object.keys(n.extras).length)metadata++;
    if(n.mesh!==undefined){instances++;sceneTriangles+=index(meshes,n.mesh,'mesh').tris;}
    for(const c of n.children??[])visit(c);
  }
  for(const i of scene.nodes??[])visit(i);
  assert.ok(instances&&sceneTriangles,'No triangles reachable in GLB scene');
  const totals=Object.fromEntries(['primitives','normals','uv0','uv1','material'].map(k=>[k,meshes.reduce((n,m)=>n+m[k],0)]));
  return {sceneNodes:seen.size,named,metadata,uniqueMeshes:meshes.length,instances,sceneTriangles,...totals};
}
