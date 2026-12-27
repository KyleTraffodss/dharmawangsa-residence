import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type { Piece, Quality, World, GraphicsOverrides } from '../../contract.ts';

export const ESTATE_LOD_NEAR = 20;
export const ESTATE_LOD_FAR = 28;

type Entry = {detail:T.Group; proxy:T.Group; bounds:T.Box3; far:boolean};

// Select only the authored envelope. In particular, the courtyard villa
// retains the open court and three separate roof masses, not a solid box.
function envelope(key:string,p:Piece):boolean {
  if(key.startsWith('legacy-')){
    // These houses have authored facades, apertures and roof masses. Keep
    // the whole exterior shell (including closed door shapes), not furnishings
    // or interior partitions. Glass becomes muted opaque only in the proxy.
    return p.id.startsWith('legacyvilla.'+key.slice(7)+'.')&&
      /^garden\.neighbor\./.test(p.material)&&p.material!=='garden.neighbor.interior';
  }
  const prefix=key==='clubhouse'?'facility.clubhouse.':'villa.'+key+'.';
  if(!p.id.startsWith(prefix))return false;
  const name=p.id.slice(prefix.length).replace(/\.\d+$/,'');
  // Keep the new upper storeys and their architectural silhouette in every
  // Low-distance proxy; omit interior furniture, screens, and fine joinery.
  if(/^upper-(?:\d+|access)-shell-/.test(name)||/^door-upper-/.test(name)||/^detail-premium-carport-(?:roof|column-\d+-\d+)$/.test(name))return true;
  if(key==='clubhouse')return /^(foundation|roof|soffit|fascia-east|porch-pier|west-masonry|north-masonry|south-masonry|(?:north-glass|lounge-left|lounge-right|restroom)-(?:masonry|plinth|glazing|mullion)|entry-header|utama clubhouse-leaf)$/.test(name);
  if(key==='01'||key==='04')return /^(foundation|roof-slab|roof-fascia-(?:front|west|east|rear)|soffit-front|(?:west|east|rear)-wall(?:-glass)?|entry-canopy|front-lintel|sill-(?:left|right)|glass-(?:left|right)|facade-pier-(?:left|right)|door-entry)$/.test(name);
  if(key==='02'||key==='05')return /^(living-floor|suite-floor|dining-floor|rear-service-floor|court-pavers|court-threshold|rear-wall(?:-left|-right)?|rear-window-(?:sill|glass|lintel)|rear-exit-head|living-(?:left|right)(?:-return)?|(?:suite|dining)-outer(?:-return)?|side-window-(?:sill|glass|lintel)|front-jamb-[ab]|front-window-(?:sill|glass|lintel)|court-pier-[ab]|inner-window-(?:sill|glass|lintel)|entry-flank-[ab]|entry-head|wing-jamb-[ab]|wing-door-head|door-(?:court-entry|interior-suite|interior-dining|rear-exit)|pavilion-roof|pavilion-fascia|wing-roof|wing-front-fascia|wing-court-eave|entry-canopy)$/.test(name);
  if(key==='03'||key==='06')return /^(interior-floor|veranda-floor|roof-main|roof-raised-band|veranda-canopy|canopy-edge|veranda-post-(?:left|right)|(?:west|east)-picture-(?:sill|header|glass)|entry-lintel|door-masuk|back-wall|side-base|side-top|side-glass|side-pier|side-solid)$/.test(name);
  return false;
}

/** Authored legacy shell meshes must not be approximated as solid boxes: that
 * would erase the custom roof silhouette and produce false facade mass.
 * Use exact triangles merged by coarse material, and omit only interior layers. */
function legacyShellGeometry(p:Piece):T.BufferGeometry{
  let g:T.BufferGeometry;
  if(p.shape==='mesh'&&p.vertices?.length&&p.faces?.length){
    g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p.vertices.flat(),3));
    const indices:number[]=[];
    for(const face of p.faces)for(let i=1;i<face.length-1;i++)indices.push(face[0],face[i],face[i+1]);
    g.setIndex(indices);g.computeVertexNormals();
  }else{
    g=new T.BoxGeometry(...p.size);g.deleteAttribute('uv');
  }
  const pose=new T.Object3D();pose.position.fromArray(p.position);
  pose.rotation.set(...(p.rotation??[0,0,0]));pose.updateMatrix();
  return g.applyMatrix4(pose.matrix);
}

export function createEstateLOD(scene:T.Scene,world:World,materials:Record<string,T.MeshStandardMaterial>,details:ReadonlyMap<string,T.Group>){
  const entries:Entry[]=[];
  const geometry=new T.BoxGeometry(1,1,1);
  const coarseMaterials=new Map<string,T.MeshLambertMaterial>();
  const dummy=new T.Object3D();
  const root=new T.Group();root.name='Estate far proxies (render only)';scene.add(root);
  const materialFor=(id:string)=>{
    let material=coarseMaterials.get(id);
    if(!material){
      const spec=world.palette[id];
      // Opaque muted glazing avoids showing the absent distant interior.
      const color=(spec?.opacity??1)<1?'#546a70':spec?.color??materials[id]?.color??'#9c988d';
      material=new T.MeshLambertMaterial({color});
      coarseMaterials.set(id,material);
    }
    return material;
  };
  for(const [key,detail] of details){
    const shell=world.pieces.filter(p=>envelope(key,p));
    // Fail open: unrecognized buildings stay full-detail at all qualities.
    if(!shell.length)continue;
    const proxy=new T.Group();proxy.name='Estate LOD '+key;proxy.visible=false;root.add(proxy);
    const buckets=new Map<string,Piece[]>();
    for(const p of shell){
      const bucket=buckets.get(p.material);
      if(bucket)bucket.push(p);else buckets.set(p.material,[p]);
    }
    const bounds=new T.Box3();
    for(const [id,pieces] of buckets){
      if(key.startsWith('legacy-')){
        const parts=pieces.map(legacyShellGeometry),merged=mergeGeometries(parts);
        // A failed merge keeps individual authored shell geometry rather than
        // hiding a building. No draw has a live interaction or collider.
        const batchParts=merged?[merged]:parts;
        if(merged)for(const p of parts)p.dispose();
        for(const g of batchParts){
          g.computeBoundingBox();g.computeBoundingSphere();
          const mesh=new T.Mesh(g,materialFor(id));
          mesh.name=key+' coarse '+id;mesh.castShadow=false;mesh.receiveShadow=false;
          if(g.boundingBox)bounds.union(g.boundingBox);
          proxy.add(mesh);
        }
        continue;
      }
      const batch=new T.InstancedMesh(geometry,materialFor(id),pieces.length);
      batch.name=key+' coarse '+id;
      batch.castShadow=false;batch.receiveShadow=false;
      for(let i=0;i<pieces.length;i++){
        const p=pieces[i];
        dummy.position.fromArray(p.position);
        dummy.scale.fromArray(p.size);
        dummy.rotation.set(...(p.rotation??[0,0,0]));
        dummy.updateMatrix();
        batch.setMatrixAt(i,dummy.matrix);
      }
      batch.instanceMatrix.needsUpdate=true;
      batch.computeBoundingBox();batch.computeBoundingSphere();
      if(batch.boundingBox)bounds.union(batch.boundingBox);
      proxy.add(batch);
    }
    if(bounds.isEmpty()){root.remove(proxy);continue;}
    entries.push({detail,proxy,bounds,far:false});
  }
  const stats={near:entries.length,far:0};
  return {
    stats,
    update(camera:T.PerspectiveCamera,quality:Quality,override?:GraphicsOverrides['lodDistance']){
      const multiplier=override==='near'?.7:override==='far'?1.5:1;
      const useProxy=override!==undefined?override!=='off':quality==='low';
      const {x,z}=camera.position;
      stats.near=0;stats.far=0;
      for(const entry of entries){
        // Horizontal distance to actual envelope, not the plot centre.
        const {min,max}=entry.bounds;
        const dx=Math.max(min.x-x,0,x-max.x),dz=Math.max(min.z-z,0,z-max.z);
        const distance2=dx*dx+dz*dz;
        const threshold=(entry.far?ESTATE_LOD_NEAR:ESTATE_LOD_FAR)*multiplier;
        entry.far=useProxy&&distance2>threshold*threshold;
        entry.detail.visible=!entry.far;
        entry.proxy.visible=entry.far;
        if(entry.far)stats.far++;else stats.near++;
      }
    },
    dispose(){
      for(const e of entries){
        e.detail.visible=true;
        for(const child of e.proxy.children){if(child instanceof T.InstancedMesh)child.dispose();else if(child instanceof T.Mesh)child.geometry.dispose();}
      }
      root.removeFromParent();root.clear();
      geometry.dispose();for(const material of coarseMaterials.values())material.dispose();
      entries.length=0;coarseMaterials.clear();stats.near=stats.far=0;
    },
  };
}
