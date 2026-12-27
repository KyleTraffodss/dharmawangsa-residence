import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import type { GraphicsOverrides, ObjectState, Pool, Quality } from '../../contract.ts';

const shader={
  name:'Kolam • pancaran air',
  uniforms:{
    textureMatrix:{value:new T.Matrix4()},color:{value:new T.Color()},tDiffuse:{value:null},
    elapsed:{value:0},day:{value:1},rain:{value:0},pump:{value:0},lamp:{value:0},
    hasReflection:{value:0},disturbance:{value:new T.Vector3()},sunVec:{value:new T.Vector3()},
  },
  vertexShader:`
    uniform mat4 textureMatrix;
    varying vec3 world;
    varying vec4 reflection;
    varying vec2 pool;
    void main(){
      pool=uv;
      world=(modelMatrix*vec4(position,1.)).xyz;
      reflection=textureMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader:`
    varying vec3 world;
    varying vec4 reflection;
    varying vec2 pool;
    uniform sampler2D tDiffuse;
    uniform float elapsed,day,rain,pump,lamp,hasReflection;
    uniform vec3 disturbance,sunVec;
    float hash(vec2 p) {return fract(sin(dot(p,vec2(127.1,311.7)))*43758.53);}
    vec2 drops(vec2 p) {
      vec2 grid=p*3.1;
      float seed=hash(floor(grid));
      float phase=fract(elapsed*1.8+seed);
      vec2 delta=fract(grid)-.5+vec2(seed-.5,fract(seed*17.)-.5)*.32;
      float radius=length(delta);
      float d=radius-.4*phase;
      return delta*(sin(70.*d)*exp(-160.*d*d))*(1.-phase)*(1.-smoothstep(.29,.42,radius));
    }
    void main(){
      vec2 p=world.xz;
      float t=elapsed;
      vec2 ripple=vec2(
        sin(8.8*p.x+6.7*p.y+t*1.1)+.44*cos(p.y*22.+p.x*14.-t*2.),
        cos(5.5*p.y-10.5*p.x-.95*t)+.42*sin(17.*p.y-16.*p.x+t*1.6));
      vec2 wave=ripple*(.021+.011*pump)+.014*vec2(sin(p.y*3.+.73*t),cos(p.x*5.+t*.8));
      if(rain>.01)wave+=.58*rain*(drops(p)+drops(p*.78+.6));
      vec2 q=p-disturbance.xz;
      float d=length(q);
      wave+=disturbance.y*q/max(d,.01)*cos(23.*d-5.8*t)*.12*exp(-d*1.55);
      vec3 N=normalize(vec3(wave.x,1.,wave.y));
      vec3 V=normalize(cameraPosition-world);
      float fresnel=pow(1.-clamp(abs(dot(N,V)),0.,1.),3.);
      vec3 R=reflect(-V,N);
      vec3 reflected=mix(vec3(.6,.78,.82),vec3(.24,.53,.8),smoothstep(.15,.9,R.y))*(.12+.85*day);
      if(hasReflection>.5&&V.y>.0&&reflection.w>.001) {
        vec2 uv=reflection.xy/reflection.w+wave*.102;
        float mask=smoothstep(.0,.04,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
        reflected=mix(reflected,texture2D(tDiffuse,clamp(uv,.005,.995)).rgb,mask);
      }
      float glint=pow(max(dot(R,sunVec),0.),480.)*day*(1.-.95*rain);
      float caustic=pow(max(0.,1.-abs(sin(10.*p.x+t*.78+ripple.y)+cos(12.*p.y-.6*t+ripple.x))),5.);
      vec3 body=vec3(.018,.27,.318)*(.17+.82*day)+vec3(.03,.16,.18)*caustic*day;
      body+=lamp*vec3(.035,.36,.40)*(.55+.65*cos(12.57*pool.x)*cos(12.57*pool.x))*exp(-pool.y*2.4);
      float r=.15+fresnel*.80;
      vec3 result=mix(body,reflected,r)+glint*vec3(1.8,1.55,1.28);
      gl_FragColor=vec4(result,.42+.53*fresnel+.09*rain+.08*lamp);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
};
export function makePool(scene:T.Scene,renderer:T.WebGLRenderer|null,p:Pool){
  const [x0,,z0]=p.min,[x1,,z1]=p.max;
  const geometry=new T.PlaneGeometry(x1-x0,z1-z0);
  const surface=new Reflector(geometry,{shader,textureWidth:512,textureHeight:320,clipBias:.002,multisample:0});
  const material=surface.material as T.ShaderMaterial;
  const uniforms=material.uniforms;
  material.transparent=true;material.depthWrite=false;material.side=T.DoubleSide;material.forceSinglePass=true;
  surface.position.set((x0+x1)*.5,p.surface,(z0+z1)*.5);
  surface.rotation.x=-Math.PI/2;
  surface.name='Kolam • permukaan reflektif';
  surface.renderOrder=1;
  scene.add(surface);
  let next=0,valid=false,quality:Quality='auto';
  let activeCamera:T.PerspectiveCamera|null=null,reflectionSelected=false,reflectionEnabled=false;
  const lampId=p.lampId??'pool.lamp',pumpId=p.pumpId??'pool.pump';
  const supportsFloat=!!renderer?.extensions.has('EXT_color_buffer_float');
  const reflect=surface.onBeforeRender.bind(surface);
  surface.onBeforeRender=(...args)=>{
    const camera=args[2];
    const possible=reflectionSelected&&camera===activeCamera&&supportsFloat&&reflectionEnabled
      &&camera.position.y>p.surface+.07&&camera.position.distanceToSquared(surface.position)<320;
    if(possible&&performance.now()>=next){
      next=performance.now()+(quality==='ultra'?67:quality==='low'?180:120);
      reflect(...args);valid=true;
    }
    uniforms.hasReflection.value=possible&&valid?1:0;
  };
  let lastX=0,lastZ=0;
  return {
    update(time:number,day:number,rain:number,sun:T.Vector3,camera:T.PerspectiveCamera,q:Quality,states?:Record<string,ObjectState>,selected=true,graphics?:GraphicsOverrides){
      const {x,y,z}=camera.position;
      const wet=x>x0&&x<x1&&z>z0&&z<z1&&y<p.surface+1.5;
      const speed=Math.min(1,Math.hypot(x-lastX,z-lastZ)*68);
      const wake=uniforms.disturbance.value as T.Vector3;
      wake.set(x,T.MathUtils.lerp(wake.y,wet?.23+.77*speed:0,.14),z);
      lastX=x;lastZ=z;
      const enabled=(graphics?.enabled&&graphics.reflections!==undefined)?graphics.reflections:q==='ultra'||q==='high';
      if(enabled!==reflectionEnabled){valid=false;next=0;}
      reflectionEnabled=enabled;quality=q;activeCamera=camera;reflectionSelected=selected;
      uniforms.elapsed.value=time;uniforms.day.value=day;uniforms.rain.value=rain;
      uniforms.lamp.value=states?.[lampId]?.current??0;
      uniforms.pump.value=states?.[pumpId]?.current??0;
      uniforms.sunVec.value.copy(sun);
      return wet&&y<p.surface-.035;
    },
    dispose(){scene.remove(surface);geometry.dispose();surface.dispose();}
  };
}
