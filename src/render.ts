import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { World, Piece, Entity, V3, ObjectState, Environment, Settings } from './contract.ts';
import { mapSurface, setupVisuals } from './art/visuals.ts';
import { createCanvasFallback } from './software.ts';
import { pieceOwners, piecePose, motion, furnitureTint } from './game/geometry.ts';

export interface ViewFrame { eye:V3; yaw:number; pitch:number; objects:Record<string,ObjectState>; environment:Environment; settings:Settings; dt:number; }
type Transform = {position:V3;rotation:V3};
export type Resolver = (p:Piece, states:Record<string,ObjectState>)=>Transform;

export function dynamicResolver(world:World): {resolve:Resolver; dynamic:Set<string>} {
  const owners=pieceOwners(world);
  const dynamic=new Set([...owners].filter(([,entity])=>motion(entity)).map(([id])=>id));
  return {resolve:(p,states)=>{const e=owners.get(p.id);return piecePose(p,e,e?states[e.id]:undefined);},dynamic};
}

function geometryFor(p:Piece):T.BufferGeometry {
  const [x,y,z]=p.size;
  if(p.shape==='bevel') return new RoundedBoxGeometry(x,y,z,2,Math.min(x,y,z,.28)*.15);
  if(p.shape==='cylinder'||p.shape==='cone'){
    return new T.CylinderGeometry(p.shape==='cone'?0:.5,.5,1,p.smooth?16:10,1).scale(x,y,z);
  }
  if(p.shape==='sphere')return new T.SphereGeometry(.5,p.smooth?16:10,8).scale(x,y,z);
  if(p.shape==='mesh'&&p.vertices?.length&&p.faces?.length){
    const pos=p.vertices.flat(), indices:number[]=[];
    for(const f of p.faces)for(let j=1;j<f.length-1;j++)indices.push(f[0],f[j],f[j+1]);
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));g.setIndex(indices);g.computeVertexNormals();
    if(p.smooth)return g;
    const n=g.toNonIndexed();g.dispose();n.computeVertexNormals();return n;
  }
  return new T.BoxGeometry(x,y,z);
}
const matteFallback=new T.MeshStandardMaterial({color:'#bbb09f',roughness:.86});
type DrawGroup={anchor?:Piece;parts:T.BufferGeometry[];inverse?:T.Matrix4;material:T.MeshStandardMaterial;cast:boolean};

/** Batch each rigid assembly in its first member's rest coordinates. Its
 * run-time transform still comes from piecePose, the same solver used for
 * collisions and aiming. Clear panes and deforming ribs stay separate. */
export function assembleResidence(scene:T.Scene,world:World,materials:Record<string,T.MeshStandardMaterial>,resolve:Resolver,dynamic:Set<string>){
  const owners=pieceOwners(world),groups=new Map<string,DrawGroup>();
  const tintCache=new Map<string,T.MeshStandardMaterial>();
  const moving:{p:Piece;m:T.Mesh;original:T.MeshStandardMaterial;owner?:Entity;current?:string}[]=[];
  const item=new T.Object3D(),matrix=new T.Matrix4();
  let submitted=0,draws=0;
  function place(g:T.BufferGeometry,material:T.MeshStandardMaterial,cast:boolean,anchor?:Piece){
    const m=new T.Mesh(g,material);m.castShadow=cast;m.receiveShadow=!material.transparent;
    if(anchor){
      m.name=anchor.id;
      m.position.fromArray(anchor.position);m.rotation.fromArray([...(anchor.rotation??[0,0,0]),'XYZ']);
      if(dynamic.has(anchor.id))moving.push({p:anchor,m,original:material,owner:owners.get(anchor.id)});
    }
    m.matrixAutoUpdate=false;m.updateMatrix();scene.add(m);draws++;
  }
  for(const p of world.pieces){
    const material=materials[p.material]??matteFallback;
    if(Math.min(...p.size)<=0||!material.visible)continue;
    let g=geometryFor(p);mapSurface(g,p,world);submitted++;
    const cast=!material.transparent&&!['grass','terrain','soil','water'].includes(p.material)&&Math.max(...p.size)>.32;
    const movable=dynamic.has(p.id),owner=movable?owners.get(p.id):undefined;
    if(material.transparent||p.material==='water'||owner?.id==='garden.parasol'){
      place(g,material,cast,p);continue;
    }
    const key=(owner?'mov/'+owner.id:'fix/'+p.zone)+'/'+material.uuid+'/'+cast;
    item.position.fromArray(p.position);item.rotation.fromArray([...(p.rotation??[0,0,0]),'XYZ']);item.updateMatrix();
    const found=groups.get(key);
    const batch=found??{anchor:movable?p:undefined,parts:[],inverse:movable?item.matrix.clone().invert():undefined,material,cast};
    if(!found)groups.set(key,batch);
    if(!movable)g.applyMatrix4(item.matrix);
    else if(found)g.applyMatrix4(matrix.multiplyMatrices(batch.inverse!,item.matrix));
    batch.parts.push(g);
  }
  for(const b of groups.values()){
    const {parts,material,cast,anchor}=b;
    if(parts.length===1){place(parts[0],material,cast,anchor);continue;}
    for(let i=0;i<parts.length;i++)if(parts[i].index){
      const g=parts[i];parts[i]=g.toNonIndexed();g.dispose();
    }
    const merged=mergeGeometries(parts);
    if(!merged){for(const part of parts)place(part,material,cast,anchor);continue;}
    place(merged,material,cast,anchor);for(const part of parts)part.dispose();
  }
  return {
    stats:{submitted,draws,moving:moving.length},
    update(states:Record<string,ObjectState>){
      for(const entry of moving){
        const {p,m,original,owner}=entry;
        const {position:[x,y,z],rotation:[a,b,c]}=resolve(p,states);
        if(x!==m.position.x||y!==m.position.y||z!==m.position.z||a!==m.rotation.x||b!==m.rotation.y||c!==m.rotation.z){
          m.position.set(x,y,z);m.rotation.set(a,b,c,'XYZ');m.updateMatrix();
        }
        const tint=furnitureTint(p,owner,owner?states[owner.id]:undefined);
        if(tint===entry.current)continue;
        entry.current=tint;
        if(!tint){m.material=original;continue;}
        const key=original.uuid+tint;
        let paint=tintCache.get(key);
        if(!paint){
          paint=original.clone();paint.color.set(tint);paint.name=original.name+' '+tint;
          paint.onBeforeCompile=original.onBeforeCompile;paint.customProgramCacheKey=original.customProgramCacheKey;
          tintCache.set(key,paint);
        }
        m.material=paint;
      }
    },
    dispose(){for(const paint of tintCache.values())paint.dispose();tintCache.clear();}
  };
}


export function createView(host:HTMLElement,world:World) {
  const {resolve,dynamic}=dynamicResolver(world);
  let renderer:T.WebGLRenderer;
  const canvas=document.createElement('canvas');
  const graphics=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:false});
  if(!graphics)return createCanvasFallback(host,world,resolve);
  try {renderer=new T.WebGLRenderer({canvas,context:graphics});}catch{return createCanvasFallback(host,world,resolve);}
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  host.append(renderer.domElement);
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(55,1,.055,95);
  camera.rotation.order='YXZ';
  const visuals=setupVisuals(scene,renderer,world);
  const materials=visuals.materials??{};
  const batches=assembleResidence(scene,world,materials,resolve,dynamic);
  let quality='',width=0,height=0,last:ViewFrame|undefined; let lost=false; let alternative:ReturnType<typeof createCanvasFallback>|undefined;
  canvas.addEventListener('webglcontextlost',ev=>{ev.preventDefault();lost=true;canvas.hidden=true;alternative=createCanvasFallback(host,world,resolve);if(last)alternative.render(last);});
  canvas.addEventListener('webglcontextrestored',()=>{alternative?.dispose();alternative=undefined;lost=false;canvas.hidden=false;quality='';});
  function render(f:ViewFrame){
    last=f;if(lost){alternative?.render(f);return;}
    const requested=f.settings.quality==='auto'?(matchMedia('(pointer: coarse)').matches?'low':'high'):f.settings.quality;
    const w=Math.max(1,host.clientWidth), h=Math.max(1,host.clientHeight);
    if(requested!==quality||width!==w||height!==h){
      quality=requested;width=w;height=h;
      renderer.setPixelRatio(Math.min(devicePixelRatio,requested==='ultra'?2:requested==='high'?1.45:requested==='medium'?1.13:.85));
      renderer.setSize(width,height,false);renderer.shadowMap.enabled=quality!=='low';
    }
    camera.aspect=w/h;camera.fov=2*Math.atan(Math.tan(f.settings.fov*Math.PI/360)/camera.aspect)*180/Math.PI;camera.updateProjectionMatrix();
    camera.position.fromArray(f.eye);camera.rotation.set(f.pitch,f.yaw,0);
    batches.update(f.objects);
    visuals.update(f.environment,f.dt,camera,requested,f.objects);
    renderer.render(scene,camera);
  }
  return { ready:visuals.ready, get mode(){return lost?'canvas':'webgl';},get canvas(){return alternative?.canvas??canvas;},render, screenshot(){
    if(alternative)return alternative.screenshot();if(last)render(last);return canvas.toDataURL('image/png');
  }, dispose(){alternative?.dispose();batches.dispose();visuals.dispose?.();renderer.dispose();scene.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});canvas.remove();} };
}
