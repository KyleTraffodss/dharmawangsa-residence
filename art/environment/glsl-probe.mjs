// Unit-level only. Expand the three r180 chunks shipped with this game.
// The independent GLES harness compiles and links; it does NOT draw a browser frame.
import * as T from 'three';
import {buildWorld} from '../../src/world/index.ts';
import {setupVisuals} from '../../src/art/visuals.ts';
const scene=new T.Scene(),world=buildWorld();
const visual=setupVisuals(scene,null,world);
const common=`#version 300 es
precision highp float;
precision highp int;
#define HIGH_PRECISION
#define texture2D texture
uniform vec3 cameraPosition;
uniform mat4 viewMatrix;
`;
const vertex=common+`
#define varying out
#define attribute in
uniform mat4 modelMatrix,projectionMatrix,modelViewMatrix;
in vec3 position;
in vec2 uv;
`;
const fragment=common+`
#define varying in
layout(location=0) out highp vec4 pc_fragColor;
#define gl_FragColor pc_fragColor
#define TONE_MAPPING
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
vec3 toneMapping(vec3 color){return ACESFilmicToneMapping(color);}
vec4 linearToOutputTexel(vec4 color){return sRGBTransferOETF(color);}
`;
function expand(text) {
  return text.replace(/#include <([^>]+)>/g,(_,name)=>{
    if(!T.ShaderChunk[name])throw Error(name);
    return expand(T.ShaderChunk[name]);
  });
}
const dedup=new Set(),list=[];
scene.traverse(object=>{
  const m=object.material;
  if(!m||dedup.has(m.uuid))return;
  dedup.add(m.uuid);
  if(m.isShaderMaterial)list.push({name:m.name,vertex:expand(vertex+m.vertexShader),fragment:expand(fragment+m.fragmentShader)});
  if(m.isMeshLambertMaterial&&object.isInstancedMesh){
    // Real leaf insertion with a reduced basic instancing pass, not a full Lambert variant.
    const input={uniforms:{},vertexShader:`
      in mat4 instanceMatrix;
      void main(){
        #include <begin_vertex>
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(transformed,1.);
      }`};
    m.onBeforeCompile(input);
    list.push({name:'Instanced wind injection (minimal vertex harness)',vertex:expand(vertex+input.vertexShader),fragment:expand(fragment+'void main(){gl_FragColor=vec4(1.);}')});
  }
});
visual.dispose();
process.stdout.write(JSON.stringify(list));

