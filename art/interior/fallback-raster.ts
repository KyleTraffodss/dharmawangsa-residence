/**
 * Depth pass for the no-WebGL Canvas view. Inputs are convex face vertices
 * already clipped in view space, +Z forward, projected with the camera focal
 * length in pixels. No scan of the canvas or GPU/2D readback is necessary.
 *
 * Inverse depth is affine after perspective projection. A sorted opaque list
 * gets crossings, close doors, rugs, shelf backs and long walls wrong; using
 * the reciprocal plane at each pixel also fixes large clipped faces. Only
 * translucent faces (glass, water) retain an approximate ordering.
 */
import type { V3 } from '../../src/contract.ts';
export type OpaquePass=(pixels:Uint32Array,depth:Float32Array)=>void;
type Layer={v:V3[];rgb:number;alpha:number;z:number};
const little=new Uint8Array(new Uint32Array([1]).buffer)[0]===1;
const clamp=(x:number)=>x<0?0:x>255?255:x|0;
const pack=(r:number,g:number,b:number)=>little?
  (255<<24)|(b<<16)|(g<<8)|r:(r<<24)|(g<<16)|(b<<8)|255;
const backToFront=(a:Layer,b:Layer)=>b.z-a.z;
const skyDay=[139,169,179,205,208,184,109,115,85];
const skyNight=[33,42,50,74,77,69,36,42,33];
const skyCloud=[102,110,112,164,168,158,109,115,85];

export class DepthRaster {
  private w=0; private h=0; private focal=1;
  private image?:ImageData;
  private rgba=new Uint8ClampedArray(0);
  private words=new Uint32Array(0);
  private inverse=new Float32Array(0);
  private layers:Layer[]=[];
  private pool:Layer[]=[];

  /** Horizon is normalized (CSS-independent) and may fall outside [0,1]. */
  begin(w:number,h:number,focal:number,horizon:number,night:boolean,cloud:boolean){
    if(w!==this.w||h!==this.h){
      this.w=w;this.h=h;
      this.rgba=new Uint8ClampedArray(4*w*h);
      this.words=new Uint32Array(this.rgba.buffer);
      this.inverse=new Float32Array(w*h);
      this.image=undefined;
    }
    this.focal=focal;
    this.layers.length=0;
    this.inverse.fill(0);
    const stops=night?skyNight:cloud?skyCloud:skyDay;
    const mid=Math.min(.96,Math.max(.13,horizon))*h;
    const words=this.words;
    // Match the original three-swatch vertical Canvas gradient one row at
    // a time; the shared array is also the upload buffer for putImageData.
    for(let y=0;y<h;y++){
      const top=y+.5<mid, base=top?0:3;
      const t=top?(y+.5)/mid:(y+.5-mid)/(h-mid);
      const r=Math.round(stops[base]+t*(stops[base+3]-stops[base]));
      const g=Math.round(stops[base+1]+t*(stops[base+4]-stops[base+1]));
      const b=Math.round(stops[base+2]+t*(stops[base+5]-stops[base+2]));
      words.fill(pack(r,g,b),y*w,(y+1)*w);
    }
  }
  /** Accept the numeric RGB channels, never a CSS color string. */
  face(v:V3[],color:number[],alpha:number,depth:number){
    if(v.length<3||alpha<=0)return;
    const rgb=pack(clamp(color[0]),clamp(color[1]),clamp(color[2]));
    if(alpha>=.999){this.polygon(v,rgb,1);return;}
    const i=this.layers.length;
    const layer=this.pool[i]??(this.pool[i]={v,rgb,alpha,z:depth});
    layer.v=v;layer.rgb=rgb;layer.alpha=alpha;layer.z=depth;
    this.layers.push(layer);
  }
  /** In deferred mode, store the material/normal index instead of RGB.
   * Opaque markers have a zero upper byte, unlike the RGBA sky. All IDs are
   * resolved before sorting transparent panes. Depth rules stay identical. */
  mark(v:V3[],id:number){
    if(v.length>=3)this.polygon(v,id,1);
  }
  /** Gives a single pass mutable pixels and reciprocal depth, never the
   * browser surface. Call once after opaque submission, before finish(). */
  shade(pass:OpaquePass){pass(this.words,this.inverse);}
  /** Alpha is composited after all opaque depth writers, regardless of
   * submission order. Useful separately from present() for headless tests. */
  finish():Uint8ClampedArray{
    const layers=this.layers;
    if(layers.length){
      layers.sort(backToFront);
      for(let i=0;i<layers.length;i++){
        const l=layers[i];this.polygon(l.v,l.rgb,l.alpha);
      }
      layers.length=0;
    }
    return this.rgba;
  }
  present(ctx:CanvasRenderingContext2D){
    this.finish();
    this.image??=new ImageData(this.rgba,this.w,this.h);
    ctx.putImageData(this.image,0,0);
  }
  private polygon(p:V3[],color:number,alpha:number){
    // Coordinates shifted by -0.5 so integer (x,y) is a pixel centre.
    const hw=this.w*.5-.5,hh=this.h*.5-.5,f=this.focal;
    const a=p[0],b=p[1],az=1/a[2],ax=hw+a[0]*az*f,ay=hh-a[1]*az*f;
    let bz=1/b[2],bx=hw+b[0]*bz*f,by=hh-b[1]*bz*f;
    for(let i=2;i<p.length;i++){
      const c=p[i],cz=1/c[2],cx=hw+c[0]*cz*f,cy=hh-c[1]*cz*f;
      if(!(ax<0&&bx<0&&cx<0||ax>=this.w&&bx>=this.w&&cx>=this.w||
           ay<0&&by<0&&cy<0||ay>=this.h&&by>=this.h&&cy>=this.h)){
        this.triangle(ax,ay,az,bx,by,bz,cx,cy,cz,color,alpha);
      }
      bx=cx;by=cy;bz=cz;
    }
  }
  private triangle(x0:number,y0:number,z0:number,x1:number,y1:number,z1:number,
                   x2:number,y2:number,z2:number,color:number,alpha:number){
    // Sort only the three corners here. Shared edges use half-open intervals,
    // so a glass quad does not receive two alpha blends across its diagonal.
    let q:number;
    if(y0>y1){q=x0;x0=x1;x1=q;q=y0;y0=y1;y1=q;q=z0;z0=z1;z1=q;}
    if(y1>y2){q=x1;x1=x2;x2=q;q=y1;y1=y2;y2=q;q=z1;z1=z2;z2=q;}
    if(y0>y1){q=x0;x0=x1;x1=q;q=y0;y0=y1;y1=q;q=z0;z0=z1;z1=q;}
    const w=this.w,h=this.h;
    const first=Math.max(0,Math.ceil(y0)),end=Math.min(h,Math.ceil(y2));
    if(first>=end)return;
    const dy1=y1-y0,dy2=y2-y0,dx1=x1-x0,dx2=x2-x0;
    const area=dx1*dy2-dx2*dy1;
    if(!(Math.abs(area)>1e-8))return;
    const zdx=((z1-z0)*dy2-(z2-z0)*dy1)/area;
    const zdy=(dx1*(z2-z0)-dx2*(z1-z0))/area;
    const longSlope=dx2/dy2, mid=Math.ceil(y1);
    const leftSlope=dy1>0?dx1/dy1:0;
    const rightSlope=y2>y1?(x2-x1)/(y2-y1):0;
    const data=this.words,depth=this.inverse,rgba=this.rgba;
    const r=little?color&255:color>>>24,g=little?(color>>>8)&255:(color>>>16)&255;
    const b=little?(color>>>16)&255:(color>>>8)&255;
    for(let y=first;y<end;y++){
      const at=y-y0;
      const u=x0+longSlope*at;
      const v=y<mid?x0+leftSlope*at:x1+rightSlope*(y-y1);
      const x=Math.max(0,Math.ceil(Math.min(u,v)));
      const right=Math.min(w,Math.ceil(Math.max(u,v)));
      if(x>=right)continue;
      let z=z0+zdy*at+zdx*(x-x0);
      let i=y*w+x;const stop=y*w+right;
      if(alpha===1){
        for(;i<stop;i++,z+=zdx){
          if(z>depth[i]){depth[i]=z;data[i]=color;}
        }
      }else{
        for(;i<stop;i++,z+=zdx){
          if(z<=depth[i])continue;
          const a=i*4;
          rgba[a]+=(r-rgba[a])*alpha;
          rgba[a+1]+=(g-rgba[a+1])*alpha;
          rgba[a+2]+=(b-rgba[a+2])*alpha;
        }
      }
    }
  }
}
