import { scan } from './surfaces.ts';
import { seed } from './atmosphere.ts';
import { Box, editableFurniture, motion, pieceOwners } from '../../game/geometry.ts';
import type { World, V3 } from '../../contract.ts';

const TILE=256;
type Tile={index:number;file:string;average:number};
const tiles:Tile[]=[];
for(const [file,,average] of Object.values(scan)){
  if(!tiles.some(t=>t.file===file))tiles.push({file,index:tiles.length,average});
}

/** A scalar colour detail atlas. The albedo is the exact same source WebP
 * as the PBR renderer, downsampled just once. If a decoder isn't available,
 * keep deterministic object-space detail rather than losing the scene. */
export function canvasMaterials(world:World){
  const atlas=new Uint8Array(tiles.length*TILE*TILE),rng=seed(779);
  atlas.fill(128);
  const terms:Record<string,{map:number;u:number;v:number;turn:boolean;metal:number}>={};
  for(const [id,m] of Object.entries(world.palette)){
    const type=m.texture&&scan[m.texture],metal=m.metalness??0;
    if(!type){terms[id]={map:-1,u:1,v:1,turn:false,metal};continue;}
    const [file,scale]=type,[u,v]=m.repeat??[scale,scale];
    terms[id]={map:tiles.find(t=>t.file===file)!.index*TILE*TILE,u:TILE/u,v:TILE/v,turn:m.texture==='teak',metal};
  }
  function decode({index,file,average}:Tile,pixels?:Uint8ClampedArray){
    const start=index*TILE*TILE,wood=file==='walnut',rough=file==='grass'||file==='roof';
    if(pixels){
      const gain=(file==='linen'?1.47:file==='limestone'||file==='travertine'?1.15:.75)*128/average;
      for(let i=0;i<TILE*TILE;i++){
        const o=i*4,l=(pixels[o]*.28+pixels[o+1]*.59+pixels[o+2]*.13);
        atlas[start+i]=Math.max(42,Math.min(173,Math.round(128+(l-average)*gain)));
      }
      return;
    }
    const streak=new Float32Array(256);
    for(let i=0;i<256;i++)streak[i]=(rng()-.5)*23;
    for(let v=0;v<TILE;v++)for(let u=0;u<TILE;u++){
      const pore=(rng()-.5)*(rough?37:8);
      const line=wood?streak[(u+Math.round(1.7*Math.sin(v*.02454+.05*u)))&255]:
        file==='paver'&&(u%64<1||v%64<1)?-35:file==='tile'&&(u%16<1||v%16<1)?-21:0;
      atlas[start+(v<<8)+u]=128+pore+line;
    }
  }
  const ready=Promise.all(tiles.map(tile=>new Promise<void>(resolve=>{
    if(typeof Image==='undefined'){decode(tile);resolve();return;}
    const img=new Image();
    img.onload=()=>{
      try{
        // This is a local decoding surface only. The visible canvas is never read back.
        const surface=document.createElement('canvas');surface.width=TILE;surface.height=TILE;
        const c=surface.getContext('2d',{willReadFrequently:true});
        if(!c)throw Error('2D canvas unavailable');
        c.drawImage(img,0,0,TILE,TILE);
        decode(tile,c.getImageData(0,0,TILE,TILE).data);surface.width=surface.height=1;
      }catch{decode(tile);}
      resolve();
    };
    img.onerror=()=>{decode(tile);resolve();};
    img.src='./assets/environment/'+tile.file+'-color.webp';
  }))).then(()=>{});
  return {terms,atlas,ready};
}

// Auxiliary directional depth atlas for CPU only. Projection is a shear
// along the sun vector onto a horizontal plane; the stored height is the
// highest occluder at that texel. No doors/portable or editable items are
// included, so their starting pose never leaves a stale baked silhouette.
export const SHADOW_N=448,SHADOW_SCALE=10;
export function solarAtlas(world:World){
  const owners=pieceOwners(world);
  const boxes:Box[]=[];
  for(const p of world.pieces){
    const e=owners.get(p.id),s=world.palette[p.material], [a,b,c]=p.size;
    if(e&&(motion(e)||editableFurniture(e))||p.surface==='foliage-proxy'||(s?.opacity??1)<.9||s?.emissive||
       Math.max(a,b,c)<.35||p.position[1]<.04||p.position[1]>10.4||p.shape==='mesh'&&!p.collider||
       p.material==='garden.road'||p.material==='garden.ochre')continue;
    const box=new Box(p);
    if(!box.aligned&&Math.min(a,b,c)<.11)continue;
    boxes.push(box);
  }
  const n=SHADOW_N,scale=SHADOW_SCALE,depth=new Float32Array(n*n);
  let old=-111;
  const shadow={depth,sx:0,sz:0};
  function update(hour:number){
    const slot=Math.round(hour*6);
    if(slot===old)return shadow;
    old=slot;
    const phase=Math.PI*(slot/6-6)/12;
    const elevation=Math.max(.39,Math.sin(phase));
    const sx=shadow.sx=-Math.cos(phase)/elevation,sz=shadow.sz=.42/elevation+.24;
    depth.fill(-4);
    for(const b of boxes){
      const [u,v,w]=b.min,[x,y,z]=b.max;
      const steps=Math.ceil((y-v)*scale*Math.max(Math.abs(sx),Math.abs(sz)));
      for(let i=0;i<=steps;i++){
        const top=v+(y-v)*i/Math.max(1,steps),ox=n*.5-sx*top*scale,oz=n*.5-(3+sz*top)*scale;
        const left=Math.max(0,Math.round(ox+u*scale)),right=Math.min(n-1,Math.round(ox+x*scale));
        const near=Math.max(0,Math.round(oz+w*scale)),far=Math.min(n-1,Math.round(oz+z*scale));
        for(let k=near;k<=far;k++)for(let j=k*n+left;j<=k*n+right;j++)if(top>depth[j])depth[j]=top;
      }
    }
    return shadow;
  }
  return update;
}
export type FrameSurface={map:number;u:number;v:number;turn:boolean;metal:number};
export type CameraData={cs:number;sn:number;cp:number;sp:number;fl:number;eye:V3;w:number;h:number};

/** Flatten key data for the opaque G-buffer. Storing a small index instead
 * of a full colour on each overdraw keeps the shading cost screen-bounded. */
export const STEP=16;
export class CanvasFaces{
  store=new Float32Array(STEP*8192);
  count=0;
  begin(){this.count=0;}
  push(n:V3,rgb:V3,surface:FrameSurface,sun:number,glow:number,dx:number,dy:number,dz:number){
    const start=this.count++*STEP;
    if(start>=this.store.length){const next=new Float32Array(start*2);next.set(this.store);this.store=next;}
    const data=this.store;
    const x=Math.abs(n[0]),y=Math.abs(n[1]),z=Math.abs(n[2]);
    const axis=y>=x&&y>=z?0:x>z?2:1;
    data[start]=rgb[0];data[start+1]=rgb[1];data[start+2]=rgb[2];
    data[start+3]=n[0];data[start+4]=n[1];data[start+5]=n[2];
    data[start+6]=axis;data[start+7]=surface.map;data[start+8]=surface.turn?surface.v:surface.u;
    data[start+9]=surface.turn?surface.u:surface.v;data[start+10]=surface.turn?1:0;
    data[start+11]=sun;data[start+12]=glow;data[start+13]=axis===2?dz:dx;
    data[start+14]=axis===0?dz:dy;data[start+15]=surface.metal;
    return start;
  }
}
