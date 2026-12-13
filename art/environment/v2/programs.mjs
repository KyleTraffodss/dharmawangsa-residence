/**
 * Extract *full* Three r180 program sources, including Three's own UV, fog,
 * lighting, normal, color-management, shadow and physical chunks. These GL
 * hooks only capture text. Real compilation happens in check-programs.py
 * on Linux GLES. This script does not create a browser, GPU or frame.
 */
import * as T from 'three';
import { WebGLPrograms } from 'three/src/renderers/webgl/WebGLPrograms.js';
import { WebGLProgram } from 'three/src/renderers/webgl/WebGLProgram.js';
import assert from 'node:assert/strict';
import { buildWorld } from '../../../src/world/index.ts';
import { setupVisuals } from '../../../src/art/visuals.ts';

const scene=new T.Scene(),world=buildWorld(),look=setupVisuals(scene,null,world);
const list=[];
const gl={
  VERTEX_SHADER:'vertex',FRAGMENT_SHADER:'fragment',createProgram:()=>({}),
  createShader:stage=>({stage}), shaderSource:(s,source)=>{s.source=source;},compileShader(){},
  attachShader:(p,s)=>{p[s.stage]=s.source;},linkProgram(){},bindAttribLocation(){}
};
const renderer={getContext:()=>gl,getRenderTarget:()=>null,state:{buffers:{depth:{getReversed:()=>false}}},
  toneMapping:T.ACESFilmicToneMapping,outputColorSpace:T.SRGBColorSpace,shadowMap:{type:T.PCFSoftShadowMap,enabled:true}};
const maps={get:t=>t};
const programs=WebGLPrograms(renderer,maps,maps,{has:()=>false},{precision:'highp',vertexTextures:true},
   {},{numPlanes:0,numIntersection:0});
function probe(name,object,quality){
  const m=object.material,shadows=quality==='high';
  if(shadows){
    scene.environment=new T.Texture({height:256,width:768});scene.environment.mapping=T.CubeUVReflectionMapping;
  }else scene.environment=null;
  renderer.shadowMap.enabled=shadows;
  const lights={
    directional:[1],point:[1,1,1],hemi:[1],directionalShadowMap:shadows?[1]:[],spot:[],rectArea:[],
    spotLightMap:[],pointShadowMap:[],spotShadowMap:[],numSpotLightShadowsWithMaps:0,numLightProbes:0
  };
  const opts=programs.getParameters(m,lights,lights.directionalShadowMap,scene,object);
  opts.uniforms=programs.getUniforms(m);
  m.onBeforeCompile(opts,renderer);
  if(['PBR wood','Glass','Unmapped plaster'].includes(name)){
    assert(opts.uniforms.uArchField.value.isData3DTexture);
  }
  const program=new WebGLProgram(renderer,name,opts,{});
  list.push({name:name+' / '+quality,...program.program});
}
const box=new T.BoxGeometry(1,1,1),m=look.materials;
m.walnut.map=new T.Texture();m.walnut.normalMap=new T.Texture();m.walnut.roughnessMap=new T.Texture();
for(const quality of ['low','high']){
  probe('PBR wood',new T.Mesh(box,m.walnut),quality);
  probe('Glass',new T.Mesh(box,m.glass),quality);
  probe('Unmapped plaster',new T.Mesh(box,m.plaster),quality);
  probe('Foliage (complete instanced Lambert)',scene.children.find(o=>o.isInstancedMesh&&o.name.startsWith('Kebun')),quality);
}
const seen=new Set();
scene.traverse(o=>{
  if(o.material?.isShaderMaterial&&!seen.has(o.material.uuid)){
    seen.add(o.material.uuid);probe(o.material.name,o,'high');
  }
});
programs.dispose();look.dispose();
process.stdout.write(JSON.stringify(list));

