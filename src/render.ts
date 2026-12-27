import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { World, Piece, Entity, V3, ObjectState, Environment, Settings, GraphicsOverrides, Zone } from './contract.ts';
import { activeGraphics } from './contract.ts';
import { mapSurface, setupVisuals } from './art/visuals.ts';
import { staticSectorKey, setSurfaceQuality, estateSurfaceKey } from './art/visuals/surfaces.ts';
import { LowRenderBudget, parsePerfScale } from './art/visuals/low-budget.ts';
import { createEstateLOD } from './art/visuals/estate-lod.ts';
import { createCanvasFallback } from './software.ts';
import { makeVehicleVisuals } from './art/vehicles/index.ts';
import type { VehicleState } from './game/types.ts';
import { pieceOwners, piecePose, motion, furnitureTint, editableFurniture } from './game/geometry.ts';

export interface ViewFrame { eye:V3; yaw:number; pitch:number; objects:Record<string,ObjectState>; environment:Environment; settings:Settings; dt:number; vehicles?:readonly VehicleState[]; playing?:boolean; frameTime?:number; }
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
type DrawGroup={anchor?:Piece;detail?:string;parts:T.BufferGeometry[];inverse?:T.Matrix4;material:T.MeshStandardMaterial;cast:boolean};
export function estateDetailKey(p:Piece):string|undefined{
  const legacy=/^legacyvilla\.(\d{2})\./.exec(p.id);
  if(legacy)return 'legacy-'+legacy[1];
  const villa=/^villa\.(\d{2})\.(?!arrival\.)/.exec(p.id);
  if(villa)return villa[1];
  if(p.id.startsWith("facility.clubhouse."))return "clubhouse";
  return undefined;
}

/** A complete native estate detail group is already a bounded geographic
 * island. Merge its opaque fixed geometry across semantic room/storey
 * sectors, only when the authored transformed footprint fits one 24m cell.
 * A future sprawling building falls back to the ordinary sector policy. */
export function compactEstateDetailKeys(world:World):Set<string>{
  const bounds=new Map<string,T.Box3>(),box=new T.Box3(),item=new T.Object3D(),vec=new T.Vector3();
  for(const p of world.pieces){
    const key=estateDetailKey(p);
    if(!key)continue;
    let group=bounds.get(key);if(!group)bounds.set(key,group=new T.Box3());
    if(p.shape==='mesh'&&p.vertices?.length){
      box.makeEmpty();for(const v of p.vertices)box.expandByPoint(vec.fromArray(v));
    }else box.setFromCenterAndSize(vec.set(0,0,0),new T.Vector3().fromArray(p.size));
    item.position.fromArray(p.position);item.rotation.set(...(p.rotation??[0,0,0]));item.updateMatrix();
    group.union(box.applyMatrix4(item.matrix));
  }
  return new Set([...bounds].filter(([,b])=>{
    b.getSize(vec);return !b.isEmpty()&&vec.x<=24&&vec.z<=24;
  }).map(([key])=>key));
}

// Pure render-budget policy: only small original-home belongings and furniture
// that can be removed or moved without changing the building envelope.
// Windows, hinges, curtains, entrances and unknown sliders always keep detail.
export const MOVING_DETAIL_NEAR=24;
export const MOVING_DETAIL_FAR=30;
// Only carry assemblies whose complete rendered rest bounds fit within this
// volume may use the tighter Low budget. Full furnishings never qualify.
export const SMALL_ACCESSORY_MAX_EXTENT=.7;
export const SMALL_ACCESSORY_NEAR=16;
export const SMALL_ACCESSORY_FAR=20;
export function isDistantDecorativeMotion(p:Piece,owner?:Entity):boolean {
  if(!owner||!motion(owner))return false;
  const interior=(zone:string)=>zone.startsWith('GF_')||zone.startsWith('L2_');
  if(!interior(p.zone)||!interior(owner.zone))return false;
  return owner.kind==='carry'||editableFurniture(owner)||
    owner.kind==='slider'&&['drawer','blanket','table'].includes(owner.effect??'');
}

/** Batch each rigid assembly in its first member's rest coordinates. Its
 * run-time transform still comes from piecePose, the same solver used for
 * collisions and aiming. Clear panes and deforming ribs stay separate. */
export function assembleResidence(scene:T.Scene,world:World,materials:Record<string,T.MeshStandardMaterial>,resolve:Resolver,dynamic:Set<string>){
  const owners=pieceOwners(world),groups=new Map<string,DrawGroup>(),compact=compactEstateDetailKeys(world);
  const tintCache=new Map<string,T.MeshStandardMaterial>();
  const details=new Map<string,T.Group>();
  function parent(detail?:string):T.Scene|T.Group {
    if(!detail)return scene;
    let group=details.get(detail);
    if(!group){group=new T.Group();group.name="ESTATE_DETAIL_"+detail;details.set(detail,group);scene.add(group);}
    return group;
  }
  const moving:{p:Piece;m:T.Mesh;original:T.MeshStandardMaterial;owner?:Entity;current?:string;bounds?:T.Box3;smallAccessory?:boolean}[]=[];
  const item=new T.Object3D(),matrix=new T.Matrix4();
  let submitted=0,draws=0,fixedDraws=0,rigidDraws=0,separateDraws=0,eligibleDistanceDraws=0;
  function place(g:T.BufferGeometry,material:T.MeshStandardMaterial,cast:boolean,anchor?:Piece,detail?:string,separate=false){
    const m=new T.Mesh(g,material);m.castShadow=cast;m.receiveShadow=!material.transparent;
    if(anchor){
      m.name=anchor.id;
      m.position.fromArray(anchor.position);m.rotation.fromArray([...(anchor.rotation??[0,0,0]),'XYZ']);
    }
    m.matrixAutoUpdate=false;m.updateMatrix();parent(detail).add(m);draws++;
    const isMoving=!!anchor&&dynamic.has(anchor.id);
    if(separate)separateDraws++;else if(isMoving)rigidDraws++;else fixedDraws++;
    if(anchor&&isMoving){
      const owner=owners.get(anchor.id);
      let bounds:T.Box3|undefined;
      if(isDistantDecorativeMotion(anchor,owner)){
        g.computeBoundingBox();
        if(g.boundingBox){bounds=g.boundingBox.clone().applyMatrix4(m.matrix);eligibleDistanceDraws++;}
      }
      moving.push({p:anchor,m,original:material,owner,bounds});
    }
  }
  for(const p of world.pieces){
    const material=materials[estateSurfaceKey(p)]??materials[p.material]??matteFallback;
    if(Math.min(...p.size)<=0||!material.visible)continue;
    let g=geometryFor(p);mapSurface(g,p,world);submitted++;
    const cast=!material.transparent&&!['grass','terrain','soil','water'].includes(p.material)&&Math.max(...p.size)>.32;
    const movable=dynamic.has(p.id),owner=movable?owners.get(p.id):undefined;
    const detail=estateDetailKey(p);
    if(material.transparent||p.material==='water'||owner?.id==='garden.parasol'){
      place(g,material,cast,p,detail,true);continue;
    }
    const sector=detail&&compact.has(detail)?'compact-detail':staticSectorKey(p,world);
    const key=(detail??"always")+"/"+(owner?"mov/"+owner.id:"fix/"+sector)+"/"+material.uuid+"/"+cast;
    item.position.fromArray(p.position);item.rotation.fromArray([...(p.rotation??[0,0,0]),'XYZ']);item.updateMatrix();
    const found=groups.get(key);
    const batch=found??{anchor:movable?p:undefined,parts:[],inverse:movable?item.matrix.clone().invert():undefined,material,cast,detail};
    if(!found)groups.set(key,batch);
    if(!movable)g.applyMatrix4(item.matrix);
    else if(found)g.applyMatrix4(matrix.multiplyMatrices(batch.inverse!,item.matrix));
    batch.parts.push(g);
  }
  for(const b of groups.values()){
    const {parts,material,cast,anchor,detail}=b;
    if(parts.length===1){place(parts[0],material,cast,anchor,detail);continue;}
    // Keep index reuse when all sources are indexed; only homogenize mixed
    // index layouts. This preserves the authored triangles and UV/light data.
    if(parts.some(g=>!g.index))for(let i=0;i<parts.length;i++)if(parts[i].index){
      const g=parts[i];parts[i]=g.toNonIndexed();g.dispose();
    }
    const merged=mergeGeometries(parts);
    if(!merged){for(const part of parts)place(part,material,cast,anchor,detail);continue;}
    place(merged,material,cast,anchor,detail);for(const part of parts)part.dispose();
  }
  // Classify the whole authored carry assembly, not individual material leaves.
  // If any leaf is not eligible (e.g. outdoors), preserve the original budget.
  const carryGroups=new Map<Entity,typeof moving>();
  for(const entry of moving)if(entry.owner?.kind==='carry'){
    let group=carryGroups.get(entry.owner);
    if(!group)carryGroups.set(entry.owner,group=[]);
    group.push(entry);
  }
  let smallAccessoryDraws=0;
  const completeBounds=new T.Box3(),extent=new T.Vector3();
  for(const group of carryGroups.values()){
    if(group.some(entry=>!entry.bounds))continue;
    completeBounds.makeEmpty();
    for(const entry of group)completeBounds.union(entry.bounds!);
    completeBounds.getSize(extent);
    const largestSide=Math.max(extent.x,extent.y,extent.z);
    if(completeBounds.isEmpty()||!Number.isFinite(largestSide)||largestSide>SMALL_ACCESSORY_MAX_EXTENT)continue;
    for(const entry of group){entry.smallAccessory=true;smallAccessoryDraws++;}
  }
  let movingDistanceHidden=0,smallAccessoryDistanceHidden=0,movingHierarchySkipped=0;
  const stats={submitted,draws,moving:moving.length,fixedDraws,rigidDraws,separateDraws,eligibleDistanceDraws,smallAccessoryDraws,
    get movingDistanceHidden(){return movingDistanceHidden;},
    get movingHierarchySkipped(){return movingHierarchySkipped;},
    get smallAccessoryDistanceHidden(){return smallAccessoryDistanceHidden;},
    get movingDistanceVisible(){return moving.length-movingDistanceHidden;},
    // Visibility flags only; renderer.info.render.calls is still the actual
    // submission count (frustum, material and pass selection can differ).
    get movingHierarchyVisible(){let count=0;for(const {m} of moving)if(m.visible&&m.parent?.visible!==false)count++;return count;}
  };
  return {
    stats,
    details,
    update(states:Record<string,ObjectState>,camera?:T.PerspectiveCamera,quality?:string,override?:GraphicsOverrides['lodDistance']){
      const cull=camera!==undefined&&quality==='low'&&override!=='off';
      const multiplier=override==='near'?.7:override==='far'?1.5:1;
      movingDistanceHidden=0;smallAccessoryDistanceHidden=0;movingHierarchySkipped=0;
      for(const entry of moving){
        const {p,m,original,owner,bounds}=entry;
        // LOD runs before this update. A hidden parent will not submit
        // any descendant draw; resolve and tint it only when it becomes
        // visible again. Native gameplay/collision state is independent.
        if(m.parent?.visible===false){movingHierarchySkipped++;continue;}
        const {position:[x,y,z],rotation:[a,b,c]}=resolve(p,states);
        if(x!==m.position.x||y!==m.position.y||z!==m.position.z||a!==m.rotation.x||b!==m.rotation.y||c!==m.rotation.z){
          m.position.set(x,y,z);m.rotation.set(a,b,c,'XYZ');m.updateMatrix();
          if(bounds&&m.geometry.boundingBox)bounds.copy(m.geometry.boundingBox).applyMatrix4(m.matrix);
        }
        if(bounds){
          if(cull&&camera){
            const {min,max}=bounds,{x,z}=camera.position;
            const dx=Math.max(min.x-x,0,x-max.x),dz=Math.max(min.z-z,0,z-max.z);
            // Preserve the explicit Far preference and all larger movable
            // furnishings. Even custom Near restores small details >11m
            // away, well beyond the gameplay interaction reach (max 5m).
            const tight=entry.smallAccessory&&override!=='far';
            const distance=(tight?(m.visible?SMALL_ACCESSORY_FAR:SMALL_ACCESSORY_NEAR):
              (m.visible?MOVING_DETAIL_FAR:MOVING_DETAIL_NEAR))*multiplier;
            m.visible=dx*dx+dz*dz<=distance*distance;
          }else m.visible=true;
          if(!m.visible){movingDistanceHidden++;if(entry.smallAccessory)smallAccessoryDistanceHidden++;}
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


/** A one-shot frame capture, not a persistent WebGL drawing buffer. Encoding
 * starts inside the render call while the presented pixels still exist. */
export const SNAPSHOT_TIMEOUT_MS=8000;
export function createSnapshotCapture(canvas:HTMLCanvasElement){
  type Request={resolve:(blob:Blob)=>void;reject:(error:Error)=>void;timer:ReturnType<typeof setTimeout>;started:boolean};
  let pending:Request|undefined,closed=false;
  function settle(request:Request,blob:Blob|null,error?:Error){
    if(pending!==request)return;
    pending=undefined;clearTimeout(request.timer);
    if(error)request.reject(error);
    else if(!blob||blob.size===0||blob.type.toLowerCase()!=='image/png')request.reject(new Error('Foto PNG tidak berhasil dibuat.'));
    else request.resolve(blob);
  }
  function cancel(reason:string){
    if(pending)settle(pending,null,new Error(reason));
  }
  return {
    get needsFrame(){return !!pending&&!pending.started;},
    request():Promise<Blob>{
      if(closed)return Promise.reject(new Error('Kamera sudah ditutup.'));
      if(pending)return Promise.reject(new Error('Foto sebelumnya masih diproses.'));
      return new Promise<Blob>((resolve,reject)=>{
        const request:Request={resolve,reject,started:false,timer:setTimeout(()=>{
          settle(request,null,new Error(request.started?'Waktu tunggu enkode PNG habis.':'Waktu tunggu frame kamera habis.'));
        },SNAPSHOT_TIMEOUT_MS)};
        pending=request;
      });
    },
    rendered(){
      const request=pending;if(!request||request.started)return;
      request.started=true;
      if(!canvas.width||!canvas.height){settle(request,null,new Error('Kamera belum siap.'));return;}
      try{canvas.toBlob(blob=>settle(request,blob),'image/png');}
      catch(error){settle(request,null,error instanceof Error?error:new Error('Foto PNG tidak berhasil dibuat.'));}
    },
    cancel,
    dispose(){closed=true;cancel('Kamera sudah ditutup.');}
  };
}

/** Compatibility renderer can throttle its drawing; force just the requested
 * capture frame so encoding also starts immediately after its software render. */
function createSnapshotFallback(host:HTMLElement,world:World,resolve:Resolver){
  const fallback=createCanvasFallback(host,world,resolve);
  const snapshot=createSnapshotCapture(fallback.canvas);
  return {...fallback,
    render(f:ViewFrame,force=false,photo=false){
      try{fallback.render(f,force||snapshot.needsFrame,photo);snapshot.rendered();}
      catch(error){snapshot.cancel('Frame foto gagal digambar.');throw error;}
    },
    get needsSnapshotFrame(){return snapshot.needsFrame;},
    captureSnapshot:()=>snapshot.request(),
    cancelSnapshot:(reason:string)=>snapshot.cancel(reason),
    dispose(){snapshot.dispose();fallback.dispose();}
  };
}
/** Preserve near-field interaction while avoiding an unnecessarily tiny
 * depth range. Walking capsule radius is .285m and chase camera barrier
 * clearance .16m; .12m is below both but more than doubles conventional
 * depth precision compared with the old .055m near plane. */
export const CAMERA_NEAR=.12;
export const CAMERA_CLOSE_NEAR=.055;
/** Preserve the established short clip plane near interiors, doorways,
 * pool/carport detail, and the vehicle cabin. Outdoor street views gain
 * depth precision; no material offset is forced on coplanar geometry. */
export function nearPlaneFor(eye:V3,zones:readonly Zone[],vehicles:readonly VehicleState[]=[]):number{
  if(zones.some(z=>eye.every((n,i)=>n>=z.min[i]-.4&&n<=z.max[i]+.4)))return CAMERA_CLOSE_NEAR;
  if(vehicles.some(v=>Math.hypot(eye[0]-v.position[0],eye[1]-v.position[1]-.9,eye[2]-v.position[2])<2.8))return CAMERA_CLOSE_NEAR;
  return CAMERA_NEAR;
}
export function createView(host:HTMLElement,world:World,initialSettings?:Settings) {
  const {resolve,dynamic}=dynamicResolver(world);
  let renderer:T.WebGLRenderer;
  const canvas=document.createElement('canvas');
  const initialAA=initialSettings?activeGraphics(initialSettings)?.antialias??true:true;
  const graphics=canvas.getContext('webgl2',{alpha:false,antialias:initialAA,powerPreference:'high-performance',preserveDrawingBuffer:false});
  if(!graphics)return createSnapshotFallback(host,world,resolve);
  try {renderer=new T.WebGLRenderer({canvas,context:graphics});}catch{return createSnapshotFallback(host,world,resolve);}
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  host.append(renderer.domElement);
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(55,1,CAMERA_NEAR,95);
  camera.rotation.order='YXZ';
  const closeZones=world.zones.filter(z=>!z.id.startsWith('EXT_')||/CARPORT|POOL|CLUBHOUSE/.test(z.id));
  const visuals=setupVisuals(scene,renderer,world);
  const materials=visuals.materials??{};
  const batches=assembleResidence(scene,world,materials,resolve,dynamic);
  const vehicleVisuals=makeVehicleVisuals(scene);
  const lod=createEstateLOD(scene,world,materials,batches.details);
  const lowBudget=new LowRenderBudget();
  const perfSearch=globalThis.location?.search; const fixedLowScale=perfSearch?parsePerfScale(perfSearch):undefined;
  let quality='',budgetKey='',visualKey='',width=0,height=0,last:ViewFrame|undefined,appliedPixelRatio:number|undefined;
  let lost=false,disposed=false;let alternative:ReturnType<typeof createSnapshotFallback>|undefined;
  const snapshot=createSnapshotCapture(canvas);
  canvas.addEventListener('webglcontextlost',ev=>{
    if(disposed)return;ev.preventDefault();snapshot.cancel('Konteks grafis terputus. Coba lagi setelah kamera siap.');
    lost=true;canvas.hidden=true;alternative?.dispose();alternative=createSnapshotFallback(host,world,resolve);if(last)alternative.render(last);
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    if(disposed)return;alternative?.dispose();alternative=undefined;lost=false;canvas.hidden=false;quality='';budgetKey='';visualKey='';appliedPixelRatio=undefined;
  });
  function render(f:ViewFrame){
    if(disposed)return;last=f;if(lost){alternative?.render(f);return;}
    const requested=f.settings.quality==='auto'?(matchMedia('(pointer: coarse)').matches?'low':'high'):f.settings.quality;
    const w=Math.max(1,host.clientWidth), h=Math.max(1,host.clientHeight);
    const overrides=activeGraphics(f.settings);
    const resized=width!==w||height!==h;
    const presetDistance=requested==='high'||requested==='ultra'?180:95;
    const nominal=requested==='low'?.85:requested==='ultra'?2:requested==='high'?1.45:1.13;
    const adaptive=overrides?.adaptiveResolution??requested==='low';
    const maximum=overrides?.renderScale??nominal;
    const nextBudgetKey=[requested,adaptive,maximum].join('/');
    if(nextBudgetKey!==budgetKey){
      budgetKey=nextBudgetKey;lowBudget.reset(maximum,overrides?.renderScale===undefined?.55:Math.min(.55,maximum),requested==='low'?Math.min(.65,maximum):maximum);
    }
    const nextVisualKey=[requested,overrides?.textureQuality,overrides?.shadows].join('/');
    if(nextVisualKey!==visualKey){
      visualKey=nextVisualKey;setSurfaceQuality(materials,requested,overrides);
      renderer.shadowMap.enabled=overrides?.shadows===undefined?requested!=='low':overrides.shadows!=='off';
    }
    quality=requested;const far=overrides?.viewDistance??presetDistance;
    const scale=requested==='low'&&fixedLowScale!==undefined?fixedLowScale:
      adaptive?lowBudget.sample(f.frameTime,f.playing===true&&!document.hidden&&document.hasFocus?.()===true):maximum;
    const ratio=overrides?.renderScale!==undefined?scale:Math.min(devicePixelRatio,scale);
    if(appliedPixelRatio!==ratio){renderer.setPixelRatio(ratio);appliedPixelRatio=ratio;}
    if(resized){width=w;height=h;renderer.setSize(width,height,false);}
    const aspect=w/h,fov=2*Math.atan(Math.tan(f.settings.fov*Math.PI/360)/aspect)*180/Math.PI,near=nearPlaneFor(f.eye,closeZones,f.vehicles);
    if(camera.aspect!==aspect||camera.fov!==fov||camera.far!==far||camera.near!==near){
      camera.aspect=aspect;camera.fov=fov;camera.far=far;camera.near=near;camera.updateProjectionMatrix();
    }
    camera.position.fromArray(f.eye);camera.rotation.set(f.pitch,f.yaw,0);
    lod.update(camera,requested,overrides?.lodDistance);
    batches.update(f.objects,camera,requested,overrides?.lodDistance);
    vehicleVisuals.update(f.vehicles??[],camera.position,requested,overrides?.lodDistance);
    visuals.update(f.environment,f.dt,camera,requested,f.objects,overrides);
    if(overrides?.viewDistance!==undefined&&scene.fog instanceof T.FogExp2&&scene.fog.density<.1)scene.fog.density*=presetDistance/camera.far;
    try{renderer.render(scene,camera);snapshot.rendered();}catch(error){snapshot.cancel('Frame foto gagal digambar.');throw error;}
  }
  return { ready:visuals.ready, get stats(){return { ...batches.stats, ...lod.stats, calls:renderer.info.render.calls, triangles:renderer.info.render.triangles, geometries:renderer.info.memory.geometries, renderScale:appliedPixelRatio??1, pixelWidth:canvas.width, pixelHeight:canvas.height, requestedQuality:quality, antialias:graphics.getContextAttributes?.()?.antialias??initialAA, viewDistance:camera.far, fixedLowScale:quality==='low'?(fixedLowScale??null):null };}, get mode(){return lost?'canvas':'webgl';},get canvas(){return alternative?.canvas??canvas;},render, screenshot(){
    if(alternative)return alternative.screenshot();if(last)render(last);return canvas.toDataURL('image/png');
  }, get needsSnapshotFrame(){return lost?!!alternative?.needsSnapshotFrame:snapshot.needsFrame;}, cancelSnapshot(reason:string){if(lost)alternative?.cancelSnapshot(reason);else snapshot.cancel(reason);}, captureSnapshot():Promise<Blob>{
    if(disposed)return Promise.reject(new Error('Kamera sudah ditutup.'));
    if(lost)return alternative?alternative.captureSnapshot():Promise.reject(new Error('Kamera belum siap.'));
    return snapshot.request();
  }, dispose(){if(disposed)return;disposed=true;snapshot.dispose();alternative?.dispose();lod.dispose();batches.dispose();vehicleVisuals.dispose();visuals.dispose?.();renderer.dispose();scene.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});canvas.remove();} };
}
