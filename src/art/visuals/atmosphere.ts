import * as T from 'three';
import { buildDaylight, fieldGrid } from './daylight.ts';
import type { Environment, GraphicsOverrides, ObjectState, Quality, V3, World } from '../../contract.ts';
import { poolsOf } from '../../contract.ts';

export function seed(value:number){return ()=>{value=(Math.imul(value,1664525)+1013904223)>>>0;return value/4294967296;};}

// Compact local light probe. The live sky and reflection probe are independent:
// changing weather does not rebake the BRDF convolution during a walk.
function horizonProbe(){
  const w=256,h=128;
  const data=new Uint8Array(w*h*4);
  const green=new T.Color('#58624c'),sky=new T.Color('#c1d8e9'),ground=new T.Color('#827363');
  const zenith=new T.Color('#79a6cd'),pale=new T.Color('#ffeed4');
  const c=new T.Color(),rand=seed(538);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const a=(x/w)*Math.PI*2,v=y/h-.5;
    const yTree=.045+.032*Math.cos(11*a)+.011*Math.cos(39*a)+rand()*.015;
    if(v>yTree)c.copy(sky).lerp(zenith,Math.min(1,v*2));
    else if(v<-.03)c.copy(ground).multiplyScalar(1-.2*Math.cos(a)*Math.abs(v)*2);
    else c.copy(green).multiplyScalar(.6+rand());
    if(Math.cos(a*3)>.3&&v>-.018&&v<.105)c.copy(pale).multiplyScalar(x%10===0?.18:.95);
    const i=(x+y*w)*4;
    data[i]=Math.round(c.r*255);data[i+1]=Math.round(c.g*255);data[i+2]=Math.round(c.b*255);data[i+3]=255;
  }
  const map=new T.DataTexture(data,w,h,T.RGBAFormat);
  map.mapping=T.EquirectangularReflectionMapping;map.colorSpace=T.LinearSRGBColorSpace;
  map.name='Dharmawangsa • probe taman';map.needsUpdate=true;
  return map;
}
function skyDome(){
  const sky=new T.ShaderMaterial({
    name:'Langit tropis',side:T.BackSide,depthWrite:false,
    uniforms:{top:{value:new T.Color()},edge:{value:new T.Color()},sun:{value:new T.Vector3()},sunColor:{value:new T.Color()},cloud:{value:0},time:{value:0},day:{value:0}},
    vertexShader:`
      varying vec3 dir;
      void main(){
        dir=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w*.999999;
      }`,
    fragmentShader:`
      varying vec3 dir;
      uniform vec3 edge,top,sun,sunColor;
      uniform float cloud,time,day;
      float h(vec2 v){return fract(sin(dot(v,vec2(18.17,71.31)))*4138.529);}
      float n(vec2 q) {
        vec2 i=floor(q),f=fract(q);
        f=f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(dir);
        float up=max(d.y,0.);
        float l=max(dot(d,sun),0.);
        vec3 c=mix(edge,top,pow(up,.58));
        vec2 p=1.8*d.xz/(.13+up)+vec2(time*.003,0.);
        float f=.54*n(p)+.25*n(p*2.22)+.14*n(p*4.51)+.07*n(p*10.7);
        float cover=smoothstep(.48-cloud*.22,.76-cloud*.18,f)*smoothstep(.0,.22,up);
        c=mix(c,edge*(1.06+.46*f-.65*cloud),cover*.85);
        c+=sunColor*(.19*pow(l,16.)+.7*pow(l,192.)+3.*smoothstep(.99945,.99987,l))*(1.-cover*.94);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const dome=new T.Mesh(new T.SphereGeometry(70,28,16),sky);
  dome.name='Langit tropis';dome.frustumCulled=false;
  dome.renderOrder=-100;return dome;
}
function rainfall(){
  const n=4700,points=new Float32Array(n*6),segments=new Float32Array(n*2),rng=seed(261);
  let i=0;
  while(i<n){
    const x=48*rng()-24,z=46*rng()-18;
    // Roof volumes and canopy, not a screen overlay. Drops behind a wall
    // remain hidden; the street is still visible through a closed window.
    if((Math.abs(x)<12.75&&Math.abs(z)<8.78)||(x>3.7&&x<12.3&&z>7&&z<16.85))continue;
    const y=12*rng();points.set([x,y,z,x+.037,y,z+.005],i*6);segments[i*2+1]=.16+rng()*.13;i++;
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(points,3));
  g.setAttribute('offset',new T.BufferAttribute(segments,1));
  const m=new T.ShaderMaterial({
    name:'Gerimis',transparent:true,depthWrite:false,uniforms:{t:{value:0},alpha:{value:0}},
    vertexShader:`
      attribute float offset; uniform float t;
      varying float falloff;
      void main(){
        float dy=mod(position.y-t*7.4,12.);
        vec3 p=vec3(position.x,dy+offset,position.z);
        falloff=(1.-smoothstep(12.,30.,distance(cameraPosition,p)))*step(.35,dy);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float alpha;varying float falloff;
      void main(){
        gl_FragColor=vec4(.61,.74,.83,alpha*falloff);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const lines=new T.LineSegments(g,m);lines.frustumCulled=false;lines.name='Hujan';
  return lines;
}
const tmpPoint=new T.Vector3();
export function emitters(world:World){
  const pieces=new Map(world.pieces.map(p=>[p.id,p]));
  const poolLamps=new Map(poolsOf(world).map(p=>[p.lampId??'pool.lamp',p.surface]));
  const automatic=(id:string)=>id.startsWith('facility.park.lamp.inspect.')||id.startsWith('estate.streetlamp.inspect.');
  return world.entities.filter(e=>e.kind==='light'||e.kind==='dimmer'||e.effect==='headlight'||e.effect==='fireplace'||automatic(e.id)).map(e=>{
    const exterior=e.zone.startsWith('EXT_'),pool=poolLamps.has(e.id),street=automatic(e.id);
    const bulbs=(e.pieces??[]).map(id=>pieces.get(id)).filter(p=>p&&(street?p.id.endsWith('.diffuser'):world.palette[p.material]?.emissive)&&
      (!p.material.startsWith('int.pilot')||e.effect==='fireplace')&&(!pool||p.position[1]<(poolLamps.get(e.id)??0))&&
      (!['garage.light','carport.light'].includes(e.id)||p.position[1]>2));
    // A point per circuit. Average its active diffusers, never a wall switch.
    const p=new T.Vector3();
    for(const bulb of bulbs)p.add(tmpPoint.fromArray(bulb!.position));
    if(bulbs.length)p.multiplyScalar(1/bulbs.length);else p.fromArray(e.anchor??e.position);
    const lamp=pool?0x82effa:e.effect==='headlight'?0xe6f2ff:e.effect==='fireplace'?0xff772b:0xffd6a1;
    const double=e.zone==='GF_LIVING'||e.zone==='GF_FOYER';
    const overhead=(p.y%3.85>2.2||p.y>3.6&&double)&&!pool;
    const intensity=street?32:pool?9:e.effect==='headlight'?15:e.effect==='fireplace'?3.6:
      overhead?(double?34:13.4):bulbs.length>2?8.2:exterior?2.9:3.35;
    if(overhead)p.y-=double?.43:.22;
    if(pool)p.z+=.1;
    return {id:e.id,p,initial:e.initial??0,lamp,intensity,distance:0,rank:0,strength:0,exterior,double,street,upper:e.zone.startsWith('L2_')};
  });
}
function interpolate(target:T.Color,first:number,second:number,k:number,temp:T.Color){
  target.setHex(first).lerp(temp.setHex(second),k);
  return target;
}
/** The original residence keeps its authored shadow frame; estate receivers
 * use a snapped local frame. One existing light/map, not a second render pass.
 * The 8m grid limits recentering while the player walks or drives. */
export function estateShadowAnchor(x:number,z:number):readonly [number,number]{
  if(Math.abs(x)<=17&&Math.abs(z-3)<=17)return [0,3];
  return [Math.round(x/8)*8,Math.round(z/8)*8];
}

export function atmosphere(scene:T.Scene,renderer:T.WebGLRenderer|null,world:World){
  const fog=new T.FogExp2(0xe8e2d2,.01),key=new T.DirectionalLight(0xffedd1,2.2);
  const bounce=new T.HemisphereLight(0xe0ecf5,0xc8ab8e,1.8);
  const dome=skyDome(),rain=rainfall(),probe=horizonProbe(),fixtures=emitters(world);
  const lights=Array.from({length:3},()=>new T.PointLight(0xffc987,0,7.8,2));
  key.name='Matahari';bounce.name='Pantulan langit';
  key.castShadow=true;
  key.position.set(-19,26,18);key.target.position.set(0,0,3);
  Object.assign(key.shadow.camera,{left:-23,right:23,bottom:-23,top:23,near:.5,far:80});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias=.018;key.shadow.bias=-.00022;
  key.shadow.mapSize.set(2048,2048);key.shadow.radius=2;
  key.shadow.autoUpdate=false;key.shadow.needsUpdate=true;
  scene.fog=fog;
  scene.add(key,key.target,bounce,dome,rain,...lights);
  const sun=new T.Vector3(),tmp=new T.Color();
  const canProbe=!!renderer?.extensions.has('EXT_color_buffer_float');
  let cloud=0,downpour=0,wet=0,previous='',shadowClock=-1;
  let started=false,exposure=1;
  const field=buildDaylight(world),grid=fieldGrid;
  const assigned=['','',''];
  return {
    update(env:Environment,dt:number,time:number,cam:T.PerspectiveCamera,quality:Quality,states?:Record<string,ObjectState>,graphics?:GraphicsOverrides){
      const {hour,weather}=env;
      const blend=started?1-Math.exp(-dt*2.2):1;
      const shadowMode=graphics?.enabled?graphics.shadows:undefined;
      const visualKey=quality+'/'+(shadowMode??'preset');
      if(visualKey!==previous){
        const n=shadowMode==='low'?1024:shadowMode==='high'?2048:quality==='ultra'?3072:quality==='high'||quality==='auto'?2048:1024;
        key.castShadow=shadowMode===undefined?quality!=='low':shadowMode!=='off';
        if(key.shadow.mapSize.x!==n){
          key.shadow.map?.dispose();key.shadow.map=null;key.shadow.mapSize.set(n,n);
        }
        scene.environment=canProbe&&quality!=='low'?probe:null;
        rain.geometry.setDrawRange(0,quality==='low'?3800:9400);
        previous=visualKey;key.shadow.needsUpdate=key.castShadow;
      }
      cloud=T.MathUtils.lerp(cloud,weather==='clear'?0:weather==='overcast'?.71:1,blend);
      downpour=T.MathUtils.lerp(downpour,weather==='rain'?1:0,blend);
      wet=T.MathUtils.lerp(wet,weather==='rain'?1:0,started?1-Math.exp(-dt*(weather==='rain'?.78:.08)):1);
      started=true;
      const phase=Math.PI*(hour-6)/12;
      const elevation=Math.sin(phase);
      const day=T.MathUtils.smoothstep(elevation,-.14,.45);
      const dusk=(1-T.MathUtils.smoothstep(Math.abs(elevation-.055),.02,.36))*(1-cloud*.7);
      const power=T.MathUtils.smoothstep(elevation,-.065,.24);
      sun.set(-Math.cos(phase),Math.max(.085,elevation),.42+.24*elevation).normalize();
      if(day<.05)sun.set(.44,.65,-.74).normalize();
      const [shadowX,shadowZ]=estateShadowAnchor(cam.position.x,cam.position.z);
      if(key.target.position.x!==shadowX||key.target.position.z!==shadowZ){
        key.target.position.set(shadowX,0,shadowZ);
        // Recenter on the camera neighbourhood before rendering this frame,
        // otherwise the old shadow projection leaves the road ungrounded.
        key.shadow.needsUpdate=key.castShadow;
        shadowClock=time;
      }
      key.position.copy(sun).multiplyScalar(38).add(key.target.position);
      interpolate(key.color,0xffb16a,0xfff2e1,T.MathUtils.smoothstep(elevation,.09,.9),tmp);
      if(day<.05)key.color.setHex(0x9bbbea);
      key.intensity=(.055+power*2.68)*(1-cloud*.88)*(quality==='low'?.46:1);
      interpolate(bounce.color,0x9baed3,0xe0ebf5,day,tmp).lerp(tmp.setHex(0xffccac),dusk*.45);
      // Moderately neutral pavement/soil bounce rather than a universal amber
      // wash. Existing PBR/AO handles surface contacts; no claimed ray-traced GI.
      interpolate(bounce.groundColor,0x81756b,0xcbb9a6,day,tmp);
      bounce.intensity=.39+day*(1.39-cloud*.05)+(quality==='low'?.38:0);
      scene.environmentIntensity=.12+.43*day;
      const u=dome.material.uniforms;
      interpolate(u.top.value,0x0e192b,0x67a5d6,day,tmp).lerp(tmp.setHex(0x8094a3),cloud*day);
      interpolate(u.edge.value,0x263751,0xdde4df,day,tmp).lerp(tmp.setHex(0xffb77d),dusk*.8).lerp(tmp.setHex(0xb4bdc1),cloud*day);
      u.sun.value.copy(sun);u.sunColor.value.copy(key.color).multiplyScalar((.04+.96*day)*(1-cloud));
      u.time.value=time;u.day.value=day;u.cloud.value=cloud;
      fog.color.copy(u.edge.value);fog.density=.008+cloud*.004+downpour*.013;
      rain.visible=downpour>.015;rain.material.uniforms.t.value=time;
      rain.material.uniforms.alpha.value=downpour*(.11+.18*day);
      if(renderer){
        const x=Math.round(cam.position.x*grid.scale+grid.x),z=Math.round(cam.position.z*grid.scale+grid.z);
        const y=Math.round(cam.position.y*grid.scale+grid.y);
        const skyAccess=x<0||x>=grid.width||z<0||z>=grid.depth||y<0||y>=grid.height?255:
          field[2*(x+grid.width*(z+grid.depth*y))];
        const ev=.93+.12*cloud+.19*(1-day)+.26*(1-skyAccess/255);
        exposure=T.MathUtils.lerp(exposure,ev,blend);
        renderer.toneMappingExposure=exposure;
      }
      if(key.castShadow&&time-shadowClock>(shadowMode==='low'?.24:quality==='ultra'?.05:.16)){
        key.shadow.needsUpdate=true;shadowClock=time;
      }
      // Fixed, small light pool prevents shader churn when switching rooms.
      const indoors=Math.abs(cam.position.x)<12&&Math.abs(cam.position.z)<8;
      for(const f of fixtures){
        f.strength=f.street?1-T.MathUtils.smoothstep(elevation,-.16,.04):Math.max(0,Math.min(1,states?.[f.id]?.current??f.initial));
        f.distance=f.p.distanceToSquared(cam.position);
        const throughFloor=indoors&&!f.double&&!f.exterior&&((cam.position.y>=3.85)!==f.upper);
        f.rank=f.distance*(assigned.includes(f.id)?.8:1)+(throughFloor?110:indoors===f.exterior?24:0)+(f.strength<.01?1e5:0);
      }
      fixtures.sort((a,b)=>a.rank-b.rank);
      for(let i=0;i<lights.length;i++){
        const f=fixtures[i],l=lights[i];
        if(!f||f.rank>=(f.street?196:110)||(quality==='low'&&i>0)){assigned[i]='';l.intensity=0;continue;}
        // Preserve relative light ranking without a one-frame flash on a tie.
        const index=assigned.indexOf(f.id);
        if(index>i){const a=assigned[i];assigned[i]=f.id;assigned[index]=a;
          const tmp=lights[i];lights[i]=lights[index];lights[index]=tmp;}
        const handle=lights[i];
        if(assigned[i]!==f.id){assigned[i]=f.id;handle.intensity=0;}
        handle.position.copy(f.p);
        const watts=f.intensity*f.strength*(1-T.MathUtils.smoothstep(f.distance,f.street?100:51,f.street?196:110));
        handle.intensity=T.MathUtils.lerp(handle.intensity,watts,blend===1?1:1-Math.exp(-dt*16));
        handle.color.setHex(f.lamp);handle.distance=f.street?14:f.intensity>10?8.5:5.4;
      }
      return {day,wet,downpour,sun};
    },
    underwater(){fog.color.setHex(0x29747d);fog.density=.22;},
    dispose(){
      scene.remove(dome,key,key.target,bounce,rain,...lights);
      if(scene.environment===probe)scene.environment=null;
      key.shadow.dispose();probe.dispose();rain.geometry.dispose();rain.material.dispose();
      dome.geometry.dispose();dome.material.dispose();scene.fog=null;
    }
  };
}
