import { poolsOf, type World } from '../../contract.ts';
import type { ViewFrame } from '../../render.ts';
import { buildDaylight } from './daylight.ts';
import { emitters } from './atmosphere.ts';
import { CanvasFaces, canvasMaterials, solarAtlas, SHADOW_N, SHADOW_SCALE, type CameraData } from './canvas-materials.ts';

const little=new Uint8Array(new Uint32Array([1]).buffer)[0]===1;
const byte=(x:number)=>x>255?255:x<0?0:x|0;
function pack(r:number,g:number,b:number){
  return little?(255<<24)|(byte(b)<<16)|(byte(g)<<8)|byte(r):(byte(r)<<24)|(byte(g)<<16)|(byte(b)<<8)|255;
}
const waves=new Float32Array(2048);
for(let i=0;i<2048;i++)waves[i]=Math.sin(i*Math.PI/1024);

/** CPU visibility stage. One world reconstruction per final opaque pixel,
 * not per layer of an overdrawn room. Evaluated before alpha composition. */
export function canvasLight(world:World){
  const field=buildDaylight(world),faces=new CanvasFaces(),source=canvasMaterials(world);
  const fixtures=emitters(world),shadow=solarAtlas(world);
  const pools=poolsOf(world);
  let seal=0;
  function shade(pixels:Uint32Array,inverse:Float32Array,f:ViewFrame,camera:CameraData){
    const {w,h,eye,fl,cs,sn,cp,sp}=camera,[ex,ey,ez]=eye;
    const {hour,weather}=f.environment;
    const sin=Math.sin(Math.PI*(hour-6)/12);
    const day=Math.min(1,Math.max(0,(sin+.135)*2.13));
    const dusk=(1-Math.min(1,Math.abs(sin-.07)*3.9))*(weather==='clear'?1:.26);
    const rain=weather==='rain',cloud=rain?1:weather==='overcast'?.72:0;
    const direct=day*(1-.89*cloud)*(.21+.09*day),air=.009+cloud*.012;
    const data=faces.store,{atlas}=source;
    const {depth,sx,sz}=shadow(hour);
    const dive=pools.some(pool=>ey<pool.surface-.03&&ex>pool.min[0]&&ex<pool.max[0]&&ez>pool.min[2]&&ez<pool.max[2]);
    for(const lamp of fixtures){
      const {x,y,z}=lamp.p;
      lamp.strength=f.objects[lamp.id]?.current??lamp.initial;
      lamp.rank=(x-ex)**2+(y-ey)**2+(z-ez)**2+(lamp.strength<.01?1000:0);
    }
    fixtures.sort((a,b)=>a.rank-b.rank);
    const a=fixtures[0],b=fixtures[1];
    const ax=a?.p.x??0,ay=a?.p.y??0,az=a?.p.z??0,bx=b?.p.x??0,by=b?.p.y??0,bz=b?.p.z??0;
    const lightA=a?.strength?Math.sqrt(a.intensity)*a.strength*(.21-.079*day):0;
    const lightB=b?.strength?Math.sqrt(b.intensity)*b.strength*(.21-.079*day):0;
    const warm=1-.08*cloud,blue=.24+.76*day;
    const fogR=36+day*(156-39*cloud)+dusk*14,fogG=49+day*(162-48*cloud),fogB=64+day*(151-38*cloud);
    const spacing=1/fl,mid=.5*(w-1);
    for(let row=0,i=0;row<h;row++){
      const uy=(.5*(h-1)-row)*spacing;
      const up=sp+cp*uy,forward=cp-sp*uy;
      const xRay0=-sn*forward,zRay0=-cs*forward;
      const sy=Math.min(1,Math.max(0,up*1.36));
      const sky=pack(fogR+11-119*sy*day+18*dusk,fogG+8-49*sy*day,fogB+4+4*sy);
      for(let px=0;px<w;px++,i++){
        const q=inverse[i];
        if(q<=0){pixels[i]=sky;continue;}
        const t=1/q,side=(px-mid)*spacing;
        const x=ex+(xRay0+cs*side)*t,y=ey+up*t,z=ez+(zRay0-sn*side)*t;
        const id=pixels[i];
        const nx=data[id+3],ny=data[id+4],nz=data[id+5],axis=data[id+6];
        // Bilinear slice in the receiving face's plane; the normal offsets
        // the sample by one cell, enough to reject the surface itself.
        const xx=x*4+72+nx,zz=z*4+60+nz,yy=y*4+8+ny;
        let skylight=1,occlusion=0;
        if(xx>=0&&xx<143&&zz>=0&&zz<143&&yy>=0&&yy<47){
          const u=axis===2?zz:xx,v=axis===0?zz:yy;
          const du=u-(u|0),dv=v-(v|0),k=axis===2?288:2,l=axis===0?288:41472;
          const j=axis===2?((xx+.5)|0)*2+(zz|0)*288+(yy|0)*41472:
            (xx|0)*2+((zz+(axis===1?.5:0))|0)*288+((yy+(axis===0?.5:0))|0)*41472;
          const v0=(1-du)*(1-dv),v1=du*(1-dv),v2=(1-du)*dv,v3=du*dv;
          skylight=(field[j]*v0+field[j+k]*v1+field[j+l]*v2+field[j+k+l]*v3)/255;
          occlusion=(field[j+1]*v0+field[j+k+1]*v1+field[j+l+1]*v2+field[j+k+l+1]*v3)/255;
        }
        let shade=1;
        const sunlight=data[id+11];
        if(sunlight>.025&&direct>.01){
          const u=(x+nx*.065-sx*y)*SHADOW_SCALE+SHADOW_N*.5,v=(z+nz*.065-3-sz*y)*SHADOW_SCALE+SHADOW_N*.5;
          if(u>=0&&v>=0&&u<SHADOW_N-1&&v<SHADOW_N-1){
            const p=(u|0)+(v|0)*SHADOW_N,du=u-(u|0),dv=v-(v|0),height=y+.135;
            const a0=depth[p]>height?.12:1,a1=depth[p+1]>height?.12:1;
            const a2=depth[p+SHADOW_N]>height?.12:1,a3=depth[p+SHADOW_N+1]>height?.12:1;
            shade=((1-du)*a0+du*a1)*(1-dv)+((1-du)*a2+du*a3)*dv;
          }
        }
        const sun=direct*sunlight*shade;
        const diff=(.48+.19*Math.sqrt(skylight)+ny*.087+.024*nz-.02*nx)*(1-.29*occlusion);
        let point=0;
        if(t<12){
          if(lightA){
            const u=ax-x,v=ay-y,w=az-z,d=u*u+v*v+w*w;
            if(d<27)point+=lightA*(.57+Math.max(0,u*nx+v*ny+w*nz)*.34)*(1-d/27)/(1.7+d*.40);
          }
          if(lightB){
            const u=bx-x,v=by-y,w=bz-z,d=u*u+v*v+w*w;
            if(d<27)point+=lightB*(.57+Math.max(0,u*nx+v*ny+w*nz)*.34)*(1-d/27)/(1.7+d*.40);
          }
        }
        point=Math.min(.53,point);
        let grain=1;
        const map=data[id+7];
        if(map>=0&&t<24){
          const u=((axis===2?z:x)-data[id+13])*data[id+8];
          const v=((axis===0?z:y)-data[id+14])*data[id+9];
          const col=data[id+10]?(v|0)&255:(u|0)&255;
          const row=data[id+10]?(u|0)&255:(-v|0)&255;
          grain+=(atlas[map+(row<<8)+col]-128)*Math.min(1,6/(t+.05))/128;
        }
        const dark=(1-day),incidence=(.985-.09*cloud);
        const fog=Math.min(.58,Math.max(0,t-9)*air);
        const intensity=diff*incidence;
        const metallic=data[id+15];
        const metal=metallic*(.65+.35*day)*(19+42*Math.abs(nx*nz)+16*ny);
        const glow=data[id+12];
        const tint=grain*(1-fog);
        const r=data[id]*tint*(intensity*(1-.645*dark)*warm+sun*(1.09+.4*dusk)+point*1.22)+fog*fogR+glow+metal;
        const g=data[id+1]*tint*(intensity*(1-.56*dark)+sun+.94*point)+fog*fogG+glow*.83+metal;
        const b=data[id+2]*tint*(intensity*(blue+.27*dark)+sun*(.87-.29*dusk)+point*.59)+fog*fogB+glow*.58+metal;
        if(dive){
          const mist=Math.min(.86,.10+t*.081);
          pixels[i]=pack(r*(1-mist)*.68+mist*30,g*(1-mist)+mist*117,b*(1-mist)+mist*127);
        }else pixels[i]=pack(r,g,b);
      }
    }
    // Planar screen-space approximation: reflect the ray about pool Y and
    // sample the already shaded facade/boundary at the estimated hit depth.
    // No camera or DOM capture; the framebuffer belongs to this raster only.
    if(!pools.length||!little||dive)return;
    seal=(seal+Math.min(.13,f.dt)*(f.settings.reducedMotion?75:230))%2048;
    const phase=seal|0;
    for(const pool of pools){
    const surface=pool.surface,[left,,front]=pool.min,[right,,rear]=pool.max;
    if(ey<=surface||Math.hypot(Math.max(left-ex,0,ex-right),Math.max(front-ez,0,ez-rear))>23)continue;
    const lamp=f.objects[pool.lampId??'pool.lamp']?.current??0,pump=f.objects[pool.pumpId??'pool.pump']?.current??0;
    const legacy=(pool.id??'pool')==='pool';
    const limits=legacy?[-15,1,8.14,16.7]:[left-4,right+4,front-4,rear+4];
    for(let row=0;row<h;row++){
      const uy=(.5*(h-1)-row)*spacing,up=sp+cp*uy,forward=cp-sp*uy;
      if(up>=-.003)continue;
      const t=(surface-ey)/up;if(t>23)continue;
      const x0=ex-sn*t*forward,z0=ez-cs*t*forward;
      if(x0+Math.abs(cs*mid*t*spacing)<left||x0-Math.abs(cs*mid*t*spacing)>right||
         z0+Math.abs(sn*mid*t*spacing)<front||z0-Math.abs(sn*mid*t*spacing)>rear)continue;
      const edge=Math.max(0,1+up),fresnel=.16+.68*edge*edge*edge;
      for(let px=0;px<w;px++){
        const i=row*w+px;
        if(t*inverse[i]>=1)continue;
        const side=(px-mid)*spacing,x=x0+cs*t*side,z=z0-sn*t*side;
        if(x<left||x>right||z<front||z>rear)continue;
        const rx=cs*side-sn*forward,rz=-sn*side-cs*forward;
        const dist=Math.min(rx>0?(limits[1]-ex)/rx:(limits[0]-ex)/rx,rz>0?(limits[3]-ez)/rz:(limits[2]-ez)/rz);
        const dy=2*up*(t-dist),deep=dist+sp*dy;
        const wave=waves[((x*2100+z*1360)|0)+phase&2047]+.68*waves[((z*3988-x*2309)|0)-phase&2047];
        const gleam=waves[((x*3800+z*2200)|0)+phase&2047]*waves[((z*4861-x*2818)|0)-phase&2047];
        const bend=(1.8+pump*1.65+cloud)*wave;
        const sx=(mid+fl*side*dist/deep+bend)|0,sy=(.5*h-fl*(uy*dist+cp*dy)/deep+bend*1.51)|0;
        const c=sx>=0&&sx<w&&sy>=0&&sy<row?pixels[sy*w+sx]:pack(fogR,fogG,fogB);
        const bed=pixels[i],shine=(day+.3*lamp)*Math.max(0,gleam-.41)*39;
        const poolLight=.25+.75*day+.46*lamp,film=1-fresnel;
        const r=film*(16*poolLight+.25*(bed&255))+fresnel*(c&255)+shine;
        const g=film*(99*poolLight+.24*(bed>>8&255))+fresnel*(c>>8&255)+shine;
        const b=film*(113*poolLight+.24*(bed>>16&255))+fresnel*(c>>16&255)+shine;
        pixels[i]=pack(r,g,b);
      }
    }
    }
  }
  return {ready:source.ready,faces,terms:source.terms,shade};
}
