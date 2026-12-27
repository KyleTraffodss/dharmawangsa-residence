import type { Piece, World, V3 } from './contract.ts';
import type { Resolver, ViewFrame } from './render.ts';
import { DepthRaster } from '../art/interior/fallback-raster.ts';
import { canvasLight } from './art/visuals/canvas-light.ts';
import { pieceOwners, motion, furnitureTint, zero } from './game/geometry.ts';

interface MeshData { vertices:V3[]; faces:number[][]; }
function box(x:number,y:number,z:number):MeshData {
  x*=.5;y*=.5;z*=.5;
  return {vertices:[[-x,-y,-z],[x,-y,-z],[x,y,-z],[-x,y,-z],[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]],faces:[[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2]]};
}
function mesh(p:Piece):MeshData{
  if(p.lod)return p.lod;
  const [x,y,z]=p.size;
  if(p.shape==='mesh'&&p.vertices&&p.faces&&p.faces.length<230)return {vertices:p.vertices,faces:p.faces};
  if(['sphere','cylinder','cone'].includes(p.shape??'')){
    const count=8, vs:V3[]=[], fs:number[][]=[];
    if(p.shape==='sphere'){
      vs.push([0,y*.5,0],[0,-y*.5,0]);
      for(let i=0;i<count;i++){const a=i*Math.PI*2/count;vs.push([Math.cos(a)*x*.5,0,Math.sin(a)*z*.5]);}
      for(let i=0;i<count;i++){const next=2+(i+1)%count;fs.push([0,next,2+i],[1,2+i,next]);}
      return {vertices:vs,faces:fs};
    }
    for(let i=0;i<count;i++){const a=i*Math.PI*2/count;const u=Math.cos(a)*x*.5,v=Math.sin(a)*z*.5;vs.push([u,-y*.5,v],[p.shape==='cone'?0:u,y*.5,p.shape==='cone'?0:v]);}
    for(let i=0;i<count;i++){const j=(i+1)%count;fs.push([i*2,i*2+1,j*2+1,j*2]);}
    fs.push([...Array(count)].map((_,i)=>i*2),[...Array(count)].map((_,i)=>(count-i-1)*2+1));
    return {vertices:vs,faces:fs};
  }
  return box(x,y,z);
}
function worldVerts(vertices:V3[],position:V3,rotation:V3):V3[]{
  const [ax,ay,az]=rotation, [cx,cy,cz]=rotation.map(Math.cos),[sx,sy,sz]=rotation.map(Math.sin);
  if(!ax&&!ay&&!az)return vertices.map(([x,y,z])=>[x+position[0],y+position[1],z+position[2]]);
  return vertices.map(([x,y,z])=>{
    const u=x*cz-y*sz, v=x*sz+y*cz, a=u*cy+z*sy,b=z*cy-u*sy;
    return [a+position[0],v*cx-b*sx+position[1],v*sx+b*cx+position[2]];
  });
}
const near=.095;
function clip(v:V3[]):V3[]{
  const out:V3[]=[];
  for(let i=0;i<v.length;i++){
    const s=v[i],e=v[(i+1)%v.length],a=s[2]>=near,b=e[2]>=near;
    if(a)out.push(s);
    if(a!==b){
      const u=(near-s[2])/(e[2]-s[2]);out.push([s[0]+(e[0]-s[0])*u,s[1]+(e[1]-s[1])*u,near]);
    }
  }
  return out;
}
const norm=(v:V3,w:V3,u:V3):V3=>{
  const x=w[0]-v[0],y=w[1]-v[1],z=w[2]-v[2],a=u[0]-v[0],b=u[1]-v[1],c=u[2]-v[2];let i=y*c-z*b,j=z*a-x*c,k=x*b-y*a;
  const length=Math.hypot(i,j,k)||1;return [i/length,j/length,k/length];
};
function colorRGB(c:string):V3{
  const s=c.replace('#','');const v=s.length===3?s.split('').map(x=>x+x).join(''):s;
  return /^[0-9a-f]{6}$/i.test(v)?[parseInt(v.slice(0,2),16),parseInt(v.slice(2,4),16),parseInt(v.slice(4,6),16)]:[162,148,127];
}
const equal=(a:V3,b:V3)=>a===b||a[0]===b[0]&&a[1]===b[1]&&a[2]===b[2];
export function createCanvasFallback(host:HTMLElement,world:World,resolve:Resolver){
  const canvas=document.createElement('canvas');canvas.dataset.renderer='canvas-3d';host.append(canvas);
  const ctx=canvas.getContext('2d',{alpha:false})!,raster=new DepthRaster(),light=canvasLight(world);
  const owners=pieceOwners(world),colors=new Map<string,V3>();
  const entry=(p:Piece)=>{
    const m=mesh(p),material=world.palette[p.material],owner=owners.get(p.id);
    const rgb=colorRGB(material?.color??'#a99d88');
    const rotation=p.rotation??zero;
    const vertices=worldVerts(m.vertices,p.position,rotation);
    const normals=m.faces.map(a=>norm(vertices[a[0]],vertices[a[1]],vertices[a[2]]));
    const circuit=p.material.includes('@')?p.material.split('@')[1]:null;
    const surface=light.terms[p.material]??{map:-1,u:1,v:1,turn:false,metal:0};
    return {p,m,rgb,normals,circuit,alpha:material?.opacity??1,vertices,size:Math.hypot(...p.size)*.5,
      owner,movable:!!owner&&motion(owner),position:p.position,rotation,surface,lit:!!material?.emissive};
  };
  const pieces=world.pieces.filter(p=>p.size.every(x=>x>0)&&p.material!=='poolFallbackWater').map(entry);
  // Compatibility mode displays coarse, correctly positioned solids for movable vehicles.
  function vehiclePieces(f:ViewFrame){
    const result:ReturnType<typeof entry>[]=[];
    for(const v of f.vehicles??[]){
      const c=Math.cos(v.yaw),s=Math.sin(v.yaw),car=v.kind==='car';
      const add=(name:string,local:V3,size:V3,material:string,shape:Piece['shape']='box',roll=0)=>{
        const p:Piece={id:v.id+'.'+name,zone:'',position:[v.position[0]+c*local[0]+s*local[2],v.position[1]+local[1]+v.suspension*.04,v.position[2]-s*local[0]+c*local[2]],size,material,shape,rotation:[0,v.yaw,roll]};
        result.push(entry(p));
      };
      if(car){
        add('body',[0,.57,0],[1.76,.55,4.15],'dark');add('cabin',[0,1.07,.05],[1.52,.55,2.15],'bronze');
        for(const x of [-.88,.88])for(const z of [-1.2,1.2])add('wheel-'+x+'-'+z,[x,.32,z],[.64,.23,.64],'dark','cylinder',Math.PI/2);
      }else{
        add('body',[0,.64,.05],[.56,.51,1.5],'bronze');add('seat',[0,.89,.19],[.4,.14,.73],'dark');
        for(const z of [-.68,.68])add('wheel-'+z,[0,.3,z],[.6,.14,.6],'dark','cylinder',Math.PI/2);
        add('fork',[0,.67,-.65],[.15,.7,.15],'dark');
      }
      if(v.occupied){add('driver',[car?-.4:0,car?1.12:1.08,.05],[.3,.5,.26],'linen');add('driver-head',[car?-.4:0,car?1.4:1.49,.05],[.23,.24,.23],'dark','sphere');}
    }
    return result;
  }
  const cv:V3[]=[],flags:number[]=[],raw:V3[]=[];
  let prev=0,cost=10,last:ViewFrame|undefined;
  let px=NaN,py=0,pz=0,yaw=0,pitch=0,steady=3;
  function render(f:ViewFrame,force=false,photo=false){
    last=f;const now=performance.now();
    if(!force&&now-prev<Math.max(33,Math.min(112,cost*1.25)))return;
    prev=now;
    const width=host.clientWidth||576,height=host.clientHeight||396;
    // Keep gesture input and simulation at their own cadence. Only the
    // compatibility buffer drops while moving; CSS dimensions and FOV do not.
    // Two consecutive still frames restore the full inspection resolution.
    const delta=Math.abs(px-f.eye[0])+Math.abs(py-f.eye[1])+Math.abs(pz-f.eye[2])+
      Math.abs(yaw-f.yaw)+Math.abs(pitch-f.pitch);
    steady=delta>.00025?0:Math.min(steady+1,3);
    [px,py,pz]=f.eye;yaw=f.yaw;pitch=f.pitch;
    const moving=steady<2&&!photo;
    const limit=photo?864:moving?464:576;
    const area=photo?560000:moving?(f.settings.quality==='low'?86016:105984):230400;
    const output=Math.min(1,limit/width,Math.sqrt(area/(width*height)));
    const w=Math.max(2,Math.floor(width*output)),h=Math.max(2,Math.floor(height*output));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    const hour=f.environment.hour,phase=Math.PI*(hour-6)/12;
    const day=Math.min(1,Math.max(0,(Math.sin(phase)+.135)*2.13));
    const rain=f.environment.weather==='rain',cloud=f.environment.weather==='overcast';
    const cs=Math.cos(f.yaw),sn=Math.sin(f.yaw),cp=Math.cos(f.pitch),sp=Math.sin(f.pitch);
    const [ex,ey,ez]=f.eye,fl=w/(2*Math.tan(f.settings.fov*Math.PI/360));
    const horizontal=w/(2*fl),vertical=h/(2*fl);
    const sx=-Math.cos(phase),sy=Math.max(.39,Math.sin(phase)),sz=.42+sy*.24;
    const power=1/Math.hypot(sx,sy,sz);
    const xRadius=Math.hypot(1,horizontal),yRadius=Math.hypot(1,vertical);
    raster.begin(w,h,fl,.5+sp*.54,day<.45,rain||cloud);
    light.faces.begin();
    for(const o of [...pieces,...vehiclePieces(f)]){
      if(o.alpha<.09)continue;
      const p=o.p,pose=o.movable?resolve(p,f.objects):o;
      const [x,y,z]=pose.position;
      const dx=x-ex,dy=y-ey,dz=z-ez;
      const forward=-sn*dx-cs*dz,F=sp*dy+cp*forward;
      if(F+o.size<near||F-o.size>36||Math.abs(cs*dx-sn*dz)>F*horizontal+o.size*xRadius||
        Math.abs(cp*dy-sp*forward)>F*vertical+o.size*yRadius)continue;
      if(F>8&&o.size*fl/F<(photo?1:1.46))continue;
      if(o.movable&&(!equal(o.position,pose.position)||!equal(o.rotation,pose.rotation))){
        o.vertices=worldVerts(o.m.vertices,pose.position,pose.rotation);
        o.normals=o.m.faces.map(a=>norm(o.vertices[a[0]],o.vertices[a[1]],o.vertices[a[2]]));
        o.position=pose.position;o.rotation=pose.rotation;
      }
      const wv=o.vertices;
      let mask=31;
      for(let i=0;i<wv.length;i++){
        const v=wv[i],u=v[0]-ex,e=v[1]-ey,s=v[2]-ez,d=-sn*u-cs*s;
        const pt=cv[i]??(cv[i]=[0,0,0]);
        const a=pt[0]=cs*u-sn*s,b=pt[1]=cp*e-sp*d,c=pt[2]=sp*e+cp*d;
        const bits=(c<near?1:0)|(a< -c*horizontal?2:0)|(a>c*horizontal?4:0)|
          (b< -c*vertical?8:0)|(b>c*vertical?16:0);
        flags[i]=bits;mask&=bits;
      }
      if(mask)continue;
      const tint=o.movable?furnitureTint(p,o.owner,o.owner?f.objects[o.owner.id]:undefined):undefined;
      let rgb=o.rgb;
      if(tint){let swatch=colors.get(tint);if(!swatch){swatch=colorRGB(tint);colors.set(tint,swatch);}rgb=swatch;}
      const glow=o.circuit?Math.min(1,f.objects[o.circuit]?.current??0)*(o.lit?127:61):o.lit?51:0;
      for(let i=0;i<o.m.faces.length;i++){
        const fi=o.m.faces[i],n=o.normals[i],corner=wv[fi[0]];
        const front=(ex-corner[0])*n[0]+(ey-corner[1])*n[1]+(ez-corner[2])*n[2];
        if(front<=0)continue;
        let reject=31,bits=0;
        raw.length=fi.length;
        for(let j=0;j<fi.length;j++){const k=fi[j];raw[j]=cv[k];bits|=flags[k];reject&=flags[k];}
        if(reject)continue;
        const v=bits&1?clip(raw):raw;
        if(v.length<3)continue;
        const sun=Math.max(0,(n[0]*sx+n[1]*sy+n[2]*sz)*power);
        if(o.alpha<.999){
          // Alpha depth sorting outlives the per-object vertex scratchpad.
          const copy=v.map(q=>[q[0],q[1],q[2]] as V3);
          const depth=copy.reduce((a,b)=>a+b[2],0)/copy.length;
          const k=(.18+.72*day)*(.84+.14*sun);
          const edge=Math.max(0,1-front/Math.max(.05,depth));
          raster.face(copy,[rgb[0]*k,rgb[1]*k,rgb[2]*k+7],Math.min(.52,o.alpha+.26*edge**3),depth);
        }else{
          const id=light.faces.push(n,rgb,o.surface,sun,glow,x-p.position[0],y-p.position[1],z-p.position[2]);
          raster.mark(v,id);
        }
      }
    }
    raster.shade((pixels,inverse)=>light.shade(pixels,inverse,f,{w,h,cs,sn,cp,sp,fl,eye:f.eye}));
    raster.present(ctx);
    const covered=ex>-12&&ex<12&&ez>-8&&ez<7.8||ex>4&&ex<12&&ez>8&&ez<16.5;
    if(rain&&!covered&&!f.settings.reducedMotion){
      ctx.strokeStyle='rgba(198,220,219,.23)';ctx.lineWidth=.6;ctx.beginPath();
      for(let i=0;i<58;i++){
        const x=(i*173.453+now*.084)%w,y=(i*81.23+now*(.64+(i%7)*.02))%h;
        ctx.moveTo(x,y);ctx.lineTo(x-4,y+13+(i%5));
      }
      ctx.stroke();
    }
    if(!photo)cost=.87*cost+.13*(performance.now()-now);
  }
  return {ready:light.ready,mode:'canvas',canvas,render,
    screenshot(){if(last)render(last,true,true);return canvas.toDataURL('image/png');},
    dispose(){canvas.remove();}};
}
