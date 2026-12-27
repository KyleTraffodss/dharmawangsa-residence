import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Batch={sources:T.Mesh[];mesh:T.Mesh};

/** Lossless render-only batching for the two authored vehicle models. Their
 * mesh leaves have fixed local transforms, while suspension, lean, steering,
 * wheel spin and driver visibility belong to independent parent groups.
 * Keep those immediate parents and transparent panes untouched. */
export function makeLowVehicleBatch(root:T.Group){
  const buckets=new Map<T.Object3D,Map<string,T.Mesh[]>>();
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||o instanceof T.InstancedMesh||o instanceof T.SkinnedMesh||
      o instanceof T.BatchedMesh||o.children.length||!o.parent||!o.visible||
      Array.isArray(o.material)||!(o.material instanceof T.MeshStandardMaterial)||
      o.material.transparent||o.material.opacity!==1||!o.material.depthWrite||
      o.material.alphaTest!==0||o.material.wireframe||o.material.alphaHash||
      o.material.blending!==T.NormalBlending||!o.material.depthTest||
      o.material.onBeforeCompile!==T.Material.prototype.onBeforeCompile||
      (o.material instanceof T.MeshPhysicalMaterial&&o.material.transmission>0)||
      o.customDepthMaterial||o.customDistanceMaterial||
      o.onBeforeRender!==T.Object3D.prototype.onBeforeRender||
      o.onAfterRender!==T.Object3D.prototype.onAfterRender||
      o.onBeforeShadow!==T.Object3D.prototype.onBeforeShadow||
      o.onAfterShadow!==T.Object3D.prototype.onAfterShadow||
      o.geometry.drawRange.start!==0||o.geometry.drawRange.count!==Infinity||
      Object.values(o.geometry.morphAttributes).some(a=>!Array.isArray(a)||a.length>0))return;
    o.updateMatrix();
    if(o.matrix.determinant()<=1e-10||!o.matrix.elements.every(Number.isFinite))return;
    const names=Object.keys(o.geometry.attributes).sort();
    if(!names.includes('position')||names.some(n=>{
      const a=o.geometry.getAttribute(n);
      return !(a instanceof T.BufferAttribute)||a instanceof T.InstancedBufferAttribute||
        !(a.array instanceof Float32Array)||!['position','normal','uv','color','tangent'].includes(n);
    }))return;
    const attributes=names.map(n=>{
      const a=o.geometry.getAttribute(n) as T.BufferAttribute;
      return [n,a.itemSize,a.normalized,a.gpuType];
    });
    const key=JSON.stringify([o.material.uuid,Boolean(o.geometry.index),attributes,
      o.castShadow,o.receiveShadow,o.renderOrder,o.layers.mask,o.frustumCulled]);
    let parents=buckets.get(o.parent);
    if(!parents)buckets.set(o.parent,parents=new Map());
    let meshes=parents.get(key);
    if(!meshes)parents.set(key,meshes=[]);
    meshes.push(o);
  });
  const batches:Batch[]=[];
  for(const [parent,list] of buckets)for(const sources of list.values()){
    if(sources.length<2)continue;
    const baked=sources.map(m=>m.geometry.clone().applyMatrix4(m.matrix));
    let geometry:T.BufferGeometry|null;
    try {geometry=mergeGeometries(baked,false);}
    finally {for(const g of baked)g.dispose();}
    if(!geometry)continue;
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    const first=sources[0],mesh=new T.Mesh(geometry,first.material);
    mesh.name='vehicle-low-rigid-batch';mesh.visible=false;
    mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;
    mesh.renderOrder=first.renderOrder;mesh.layers.mask=first.layers.mask;
    mesh.frustumCulled=first.frustumCulled;
    mesh.raycast=()=>{};
    parent.add(mesh);
    batches.push({sources,mesh});
  }
  const stats=Object.freeze({
    batches:batches.length,sourceMeshes:batches.reduce((n,b)=>n+b.sources.length,0),
    drawObjectsSaved:batches.reduce((n,b)=>n+b.sources.length-1,0),
  });
  let enabled=false,disposed=false;
  function setEnabled(next:boolean){
    if(disposed||next===enabled)return;
    enabled=next;
    for(const {sources,mesh} of batches){
      mesh.visible=enabled;
      for(const source of sources)source.visible=!enabled;
    }
  }
  return {stats,setEnabled,dispose(){
    if(disposed)return;
    setEnabled(false);disposed=true;
    for(const {mesh} of batches){mesh.removeFromParent();mesh.geometry.dispose();}
    batches.length=0;
  }};
}
