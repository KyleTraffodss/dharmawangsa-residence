import * as T from 'three';
import { lightField } from './daylight.ts';
import { retainPleats } from './finish.ts';
import type { MaterialSpec, ObjectState, Piece, World } from '../../contract.ts';

// Physical widths of the authored tiles. For the tinted derivatives "color" is
// the intended average paint/stone colour, not the colour of a lighting pass.
export const scan:Record<string,[string,number,number,number]>={
  walnut:['walnut',1.50,212,.75],teak:['walnut',1.50,212,.62],
  limestone:['limestone',2.4,224,.68],travertine:['travertine',2.4,225,.38],
  marble:['marble',1.2,239,.22],linen:['linen',.5,226,.56],rug:['linen',.86,226,1.1],
  asphalt:['asphalt',2.1,212,.78],grass:['grass',2,209,.82],
  roof:['roof',8,190,.84],paver:['paver',1.8,217,.73],tile:['tile',.8,207,.52]
};
export const palette:Record<string,MaterialSpec>={
  limestone:{color:'#d2c3ad',texture:'limestone',roughness:.76},
  travertine:{color:'#d5c8b1',texture:'travertine',roughness:.52},
  walnut:{color:'#805740',texture:'walnut',roughness:.56},
  oak:{color:'#9e7955',texture:'teak',roughness:.59},
  teak:{color:'#987152',texture:'teak',roughness:.61},
  marble:{color:'#e7e2d7',texture:'marble',roughness:.33},
  linen:{color:'#d2c5ae',texture:'linen',roughness:.96},
  rug:{color:'#b6a58b',texture:'rug',roughness:1},
  roof:{color:'#595955',texture:'roof',roughness:.82},
  tile:{color:'#65a3a9',texture:'tile',roughness:.27},
  paver:{color:'#afaaa1',texture:'paver',roughness:.84},
  grass:{color:'#768c45',texture:'grass',roughness:.98},
  asphalt:{color:'#575956',texture:'asphalt',roughness:.93},
  plaster:{color:'#e6e0d3',roughness:.91},
  glass:{color:'#a7bec2',roughness:.1,opacity:.15,metalness:.16},
  bronze:{color:'#745b43',metalness:.62,roughness:.32},
  darkMetal:{color:'#363533',metalness:.63,roughness:.43},
  glow:{color:'#efe1c7',emissive:'#ffdba1',roughness:.46},
  poolFallbackWater:{color:'#49929c',opacity:.62,roughness:.15},
};

/** Meter-based axis projection baked into geometry before batching. Offset is
 * fixed in the rest pose: the grain never swims when a door/drawer is moved.
 * The horizontal face of a walnut cut follows depth; teak follows width. */
export function mapSurface(geometry:T.BufferGeometry,piece:Piece,world:World){
  retainPleats(world,piece,geometry);
  const spec=world.palette[piece.material], name=spec?.texture;
  if(!name||!scan[name])return;
  const pos=geometry.getAttribute('position'),n=geometry.getAttribute('normal');
  if(!n||!pos)return;
  const uv=geometry.getAttribute('uv')??new T.BufferAttribute(new Float32Array(pos.count*2),2);
  const span=scan[name][1], [uSpan,vSpan]=spec.repeat??[span,span];
  const [ox,oy,oz]=piece.position;
  const round=piece.shape==='sphere'||piece.shape==='cylinder'||piece.shape==='cone';
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)+ox, y=pos.getY(i)+oy, z=pos.getZ(i)+oz;
    const nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i);
    let u:number,v:number;
    if(round&&Math.abs(ny)<.99){
      u=uv.getX(i)*Math.PI*(piece.size[0]+piece.size[2])*.5+ox; v=y;
    } else if(name==='roof'&&ny>.3) {
      // On hipped faces the long course must run level relative to the eave.
      const l=Math.hypot(nx,nz);
      u=l<.01?x:(x*nz-z*nx)/l;
      v=l<.01?-z:-(x*nx+z*nz)/(l*ny);
    } else if(Math.abs(ny)>=Math.max(Math.abs(nx),Math.abs(nz))){
      u=x; v=ny>=0?-z:z;
    } else if(Math.abs(nx)>Math.abs(nz)){
      u=nx>=0?-z:z; v=y;
    } else { u=nz>=0?x:-x; v=y; }
    if(name==='teak'){const before=u;u=v;v=-before;}
    uv.setXY(i,u/uSpan,v/vSpan);
  }
  if(!geometry.hasAttribute('uv'))geometry.setAttribute('uv',uv);
  uv.needsUpdate=true;
}

/** Isolate emitters per circuit; shared furniture & glass remain batchable. */
export function splitCircuits(world:World){
  const byId=new Map(world.pieces.map(p=>[p.id,p]));
  for(const e of world.entities){
    if(['inspect','carry','seat','lie','curtain','slider'].includes(e.kind))continue;
    for(const key of e.pieces??[]){
      const p=byId.get(key);if(!p)continue;
      const spec=world.palette[p.material];
      if(!spec||p.material.includes('@')||(!spec.emissive&&!(p.material==='int.screen'&&(e.kind==='screen'||e.effect==='clock'))))continue;
      const id=p.material+'@'+e.id;
      world.palette[id]={...spec};p.material=id;
    }
  }
}
export function surfaces(world:World,renderer:T.WebGLRenderer|null){
  const materials:Record<string,T.MeshStandardMaterial>={};
  const textures=new Map<string,T.Texture>(),promises:Promise<void>[]=[];
  const loader=renderer?new T.TextureLoader():null;
  const film:{material:T.MeshStandardMaterial;rough:number;tint:T.Color}[]=[];
  const lights:{material:T.MeshStandardMaterial;id:string;initial:number}[]=[];
  const initial=new Map(world.entities.map(e=>[e.id,e.initial??0]));
  const anisotropy=renderer?Math.min(4,renderer.capabilities.getMaxAnisotropy()):1;
  const map=(name:string,channel:'color'|'normal'|'rough')=>{
    const file=name+'-'+channel;
    const existing=textures.get(file);if(existing)return existing;
    const url='./assets/environment/'+file+'.webp';
    // No network outside the site. If the browser cannot decode WebP, remove
    // all references to this map to keep its material readable, not black.
    let tex:T.Texture;
    promises.push(new Promise<void>(resolve=>{
      tex=loader!.load(url,()=>resolve(),undefined,()=>{
        for(const mat of Object.values(materials)){
          if(mat.map===tex)mat.map=null;
          if(mat.normalMap===tex)mat.normalMap=null;
          if(mat.roughnessMap===tex)mat.roughnessMap=null;
          mat.needsUpdate=true;
        }
        console.warn('Peta bahan tidak terbaca: '+file);
        resolve();
      });
    }));
    tex!.name='Dharmawangsa/'+file;
    tex!.colorSpace=channel==='color'?T.SRGBColorSpace:T.NoColorSpace;
    tex!.wrapS=tex!.wrapT=T.RepeatWrapping;
    tex!.anisotropy=channel==='rough'?1:anisotropy;
    textures.set(file,tex!);return tex!;
  };
  for(const [key,spec] of Object.entries(world.palette)){
    const alpha=spec.opacity??1;
    const m=new T.MeshStandardMaterial({
      name:key,color:spec.color,roughness:spec.roughness??.7,metalness:spec.metalness??0,
      emissive:spec.emissive??'#000000',opacity:alpha,transparent:alpha<1,depthWrite:alpha>=1,
    });
    if(key==='poolFallbackWater')m.visible=false;
    const texture=spec.texture&&scan[spec.texture];
    if(texture&&loader){
      const [file,,average,amplitude]=texture;
      m.map=map(file,'color');m.normalMap=map(file,'normal');m.roughnessMap=map(file,'rough');
      m.color.multiplyScalar(Math.pow(255/average,2.05));
      m.roughness=Math.min(1,m.roughness*1.13);m.normalScale.setScalar(amplitude);
      if(['paver','asphalt','roof','grass'].includes(file))film.push({material:m,rough:m.roughness,tint:m.color.clone()});
    }
    if(spec.emissive&&key.includes('@')){
      const id=key.split('@')[1];
      lights.push({material:m,id,initial:initial.get(id)??0});
    }
    materials[key]=m;
  }
  const volume=lightField(world,materials);
  return {materials,ready:Promise.all(promises).then(()=>{}),
    update(wet:number,states?:Record<string,ObjectState>){
      for(const {material,rough,tint} of film){
        material.roughness=rough*(1-.59*wet);
        material.color.copy(tint).multiplyScalar(1-wet*.23);
      }
      for(const {material,id,initial} of lights){
        const state=states?.[id];
        const value=state?.timer&&/oven|washer|microwave|dishwasher/.test(id)?1:state?.current??initial;
        material.emissiveIntensity=Math.min(1,Math.max(value,0))*1.72;
      }
    },
    dispose(){volume.dispose();for(const m of Object.values(materials))m.dispose();for(const t of textures.values())t.dispose();}
  };
}
