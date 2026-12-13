import * as T from 'three';
import { editableFurniture, piecePose } from '../../game/geometry.ts';
import type { Piece,World,ObjectState,Entity } from '../../contract.ts';

// The shade folds in two stages: first retract overhead, then pleat close to
// the fixed mast. Never sweep the canopy down through the player's eye level.
// Deform only the unmerged moving meshes; no scene graph searches on frames.
type Rib={geometry:T.BufferGeometry;rest:Float32Array;turn:T.Quaternion;invert:T.Quaternion;offset:T.Vector3};
const ribs=new WeakMap<World,Set<Rib>>();
const mast=new T.Vector3(-13.72,0,12.10);
export function retainPleats(world:World,piece:Piece,geometry:T.BufferGeometry){
  if(piece.parent!=='garden.parasol'||piece.shape!=='mesh'&&Math.max(...piece.size)<.8)return;
  const turn=new T.Quaternion().setFromEuler(new T.Euler(...(piece.rotation??[0,0,0])));
  const rib={geometry,rest:new Float32Array(geometry.getAttribute('position').array),turn,invert:turn.clone().invert(),
    offset:new T.Vector3(...piece.position).sub(mast)};
  const set=ribs.get(world)??new Set<Rib>();set.add(rib);ribs.set(world,set);
  geometry.addEventListener('dispose',()=>set.delete(rib));
}
function fold(world:World,t:number){
  const v=new T.Vector3();
  const amount=T.MathUtils.smoothstep(t,.18,1),radius=.117+.883*amount;
  const scale=1.-T.MathUtils.smoothstep(t,0,.267);
  for(const {geometry,rest,turn,invert,offset} of ribs.get(world)??[]){
    const attr=geometry.getAttribute('position');
    for(let i=0;i<attr.count;i++){
      v.fromArray(rest,i*3).applyQuaternion(turn).add(offset);
      const radial=Math.hypot(v.x,v.z);
      v.x*=radius;v.z*=radius;
      v.y-=radial*.64*scale;
      v.sub(offset).applyQuaternion(invert);
      attr.setXYZ(i,v.x,v.y,v.z);
    }
    attr.needsUpdate=true;
    geometry.computeVertexNormals();geometry.computeBoundingSphere();
  }
}
type Footprint={owner?:Entity;part?:Piece;x:number;y:number;z:number;width:number;depth:number;angle:number};
function footprints(world:World){
  const list:Footprint[]=[{x:9.46,y:.007,z:12.22,width:2.75,depth:5.86,angle:0}];
  const byId=new Map(world.pieces.map(p=>[p.id,p]));
  for(const e of world.entities){
    const editable=editableFurniture(e);
    if(!editable&&(e.travel||e.kind==='carry'||e.kind==='hinge'||e.kind==='curtain'))continue;
    if(!editable&&!['seat','lie'].includes(e.kind)&&!/pot|tree|lowTable|lantern|ottoman|plant|sofa/i.test(e.id))continue;
    if(e.effect==='car'||e.id.includes('tub'))continue;
    const ground=e.zone.startsWith('L2_')?3.85:0;
    const pieces=e.pieces?.map(id=>byId.get(id)!).filter(p=>p&&Math.abs(p.position[1]-ground)<.81)??[];
    if(!pieces.length)continue;
    const p=pieces.sort((a,b)=>b.size[0]*b.size[2]-a.size[0]*a.size[2])[0];
    const width=Math.max(.31,p.size[0])*1.42,depth=Math.max(.31,p.size[2])*1.42;
    const x=p.position[0],z=p.position[2];
    const outdoor=e.zone==='EXT_GARDEN'&&z>8;
    list.push({owner:editable?e:undefined,part:editable?p:undefined,x,z,y:outdoor?-.022:ground+.007,width,depth,angle:p.rotation?.[1]??0});
  }
  return list;
}
export function finish(scene:T.Scene,world:World){
  // Hand-authored contact masks, not an all-scene ambient-occlusion claim.
  const n=64,pixels=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=4*(x+y*n),u=(x+.5)/n*2-1,v=(y+.5)/n*2-1;
    const intensity=1-T.MathUtils.smoothstep(Math.pow(u*u*u*u+v*v*v*v,.25),.33,1);
    pixels[i]=pixels[i+1]=pixels[i+2]=255;pixels[i+3]=Math.round(255*intensity);
  }
  const map=new T.DataTexture(pixels,n,n,T.RGBAFormat);
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearFilter;map.needsUpdate=true;
  const floor=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const film=new T.MeshBasicMaterial({name:'Penumbra • kontak',color:0x271c12,opacity:.269,map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const marks=footprints(world),mesh=new T.InstancedMesh(floor,film,marks.length),tmp=new T.Object3D();
  mesh.name='Kontak lantai';
  marks.forEach(({x,y,z,width,depth,angle},i)=>{
    tmp.position.set(x,y,z);tmp.scale.set(width,1,depth);tmp.rotation.y=angle;tmp.updateMatrix();mesh.setMatrixAt(i,tmp.matrix);
  });
  scene.add(mesh);
  const following=marks.flatMap((f,i)=>f.owner&&f.part?[{f,i,owner:f.owner,part:f.part}]:[]);
  let previous=-1;
  return {
    update(states?:Record<string,ObjectState>){
      let dirty=false;
      for(const {f,i,owner,part} of following){
        const {position,rotation}=piecePose(part,owner,states?.[owner.id]);
        const x=position[0],z=position[2],a=rotation[1],y=position[1]-part.position[1];
        if(f.x===x&&f.z===z&&f.angle===a&&Math.abs((mesh.instanceMatrix.array[i*16+13]-f.y)-y)<1e-5)continue;
        f.x=x;f.z=z;f.angle=a;
        tmp.position.set(x,f.y+y,z);tmp.scale.set(f.width,1,f.depth);tmp.rotation.y=a;
        tmp.updateMatrix();mesh.setMatrixAt(i,tmp.matrix);dirty=true;
      }
      if(dirty){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();}
      const t=states?.['garden.parasol']?.current??1;
      if(t===previous)return;previous=t;fold(world,t);
    },
    dispose(){scene.remove(mesh);mesh.dispose();map.dispose();floor.dispose();film.dispose();ribs.delete(world);}
  };
}
