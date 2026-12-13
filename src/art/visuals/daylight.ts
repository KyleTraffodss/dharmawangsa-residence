import * as T from 'three';
import type { World } from '../../contract.ts';
import { Box, motion, pieceOwners } from '../../game/geometry.ts';

/**
 * A small, world-locked two-channel light volume shared by both renderers.
 * X,Z,Y order keeps each room's floor contiguous. Channel 0 = accessibility
 * of the sky, 1 = proximity of solid neighbours (ambient occlusion). This
 * is an approximation, not ray traced GI. No camera-dependent halos, extra
 * geometry draws, framebuffers or downloads. Never bakes a movable object.
 */
export const fieldGrid={width:144,depth:144,height:48,scale:4,x:72,z:60,y:8} as const;
const {width:W,depth:D,height:H,scale:S,x:X,z:Z,y:Y}=fieldGrid;
const plane=W*D,count=plane*H;
const cache=new WeakMap<World,Uint8Array>();

// Horizontal propagation lets overcast light enter through actual openings.
// Stop at solid voxels, attenuate over distance. Downward propagation and
// two horizontal sweeps are intentionally independent of light switches.
function spill(a:Uint8Array,solid:Uint8Array,i:number,end:number,step:number){
  let prior=0;
  for(;i!==end;i+=step){
    if(solid[i])prior=0;
    else {
      prior=Math.max(a[i],(prior*239)>>8);
      a[i]=prior;
    }
  }
}
export function buildDaylight(world:World){
  const known=cache.get(world);if(known)return known;
  const data=new Uint8Array(count*2),solid=new Uint8Array(count),sky=new Uint8Array(count);
  const owners=pieceOwners(world);
  for(const p of world.pieces){
    const m=world.palette[p.material],owner=owners.get(p.id);
    if((owner&&motion(owner))||(m?.opacity??1)<.9||m?.emissive||p.surface==='foliage-proxy')continue;
    const [a,b,c]=p.size;
    if(Math.max(a,b,c)<.28||a*b+a*c+b*c<.106)continue;
    if(p.shape==='mesh'&&(p.material==='roof'||p.material==='garden.ochre'||!p.collider))continue;
    const box=new Box(p);
    const x0=Math.max(0,Math.ceil(box.min[0]*S+X-.23)),x1=Math.min(W-1,Math.floor(box.max[0]*S+X+.23));
    const z0=Math.max(0,Math.ceil(box.min[2]*S+Z-.23)),z1=Math.min(D-1,Math.floor(box.max[2]*S+Z+.23));
    const y0=Math.max(0,Math.ceil(box.min[1]*S+Y-.23)),y1=Math.min(H-1,Math.floor(box.max[1]*S+Y+.23));
    if(x0>x1||z0>z1||y0>y1)continue;
    // The expanded AABB is appropriate for the structural massing but not
    // diagonal strings/rods, where a large filled box would darken the room.
    if(!box.aligned&&Math.min(a,b,c)<.08&&Math.max(a,b,c)>1.35)continue;
    for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++){
      const row=plane*y+W*z;
      if(box.aligned)solid.fill(1,row+x0,row+x1+1);
      else for(let x=x0;x<=x1;x++){
        const u=(x-X)/S-box.center[0],v=(y-Y)/S-box.center[1],w=(z-Z)/S-box.center[2],r=box.matrix;
        if(Math.abs(u*r[0][0]+v*r[1][0]+w*r[2][0])<box.half[0]+.064&&
           Math.abs(u*r[0][1]+v*r[1][1]+w*r[2][1])<box.half[1]+.064&&
           Math.abs(u*r[0][2]+v*r[1][2]+w*r[2][2])<box.half[2]+.064)solid[row+x]=1;
      }
    }
  }
  // The sky narrows under soffits and broadens toward the garden. A second
  // layer carries a short-range visibility estimate even inside dark rooms.
  for(let y=H-1;y>=0;y--){
    const row=y*plane;
    for(let z=0;z<D;z++){
      let i=row+z*W;
      for(let x=0;x<W;x++,i++){
        if(solid[i])continue;
        if(y===H-1||x===0||z===0||x===W-1||z===D-1){sky[i]=255;continue;}
        const u=i+plane;
        sky[i]=(sky[u]*4+sky[u+1]+sky[u-1]+sky[u+W]+sky[u-W]+4)>>3;
      }
    }
  }
  for(let y=0;y<H;y++){
    const row=y*plane;
    for(let z=0;z<D;z++){
      const i=row+z*W;
      spill(sky,solid,i,i+W,1);spill(sky,solid,i+W-1,i-1,-1);
    }
    for(let x=0;x<W;x++){
      const i=row+x;
      spill(sky,solid,i,i+plane,W);spill(sky,solid,i+plane-W,i-W,-W);
    }
  }
  // Smooth entrances and near-field contacts. Evaluate cells with all six
  // neighbours. The outer perimeter is open air (trees/street continuation).
  for(let i=0;i<count;i++)data[i*2]=255;
  for(let y=1;y<H-1;y++)for(let z=1;z<D-1;z++){
    let i=y*plane+z*W+1;
    for(let x=1;x<W-1;x++,i++){
      const a=i+plane,b=i-plane,r=i+W,t=i-W;
      const adjacent=solid[i+1]+solid[i-1]+solid[r]+solid[t]+solid[a]+solid[b];
      const edges=solid[a+1]+solid[a-1]+solid[a+W]+solid[a-W]+solid[b+1]+solid[b-1]+solid[b+W]+solid[b-W]+
                  solid[r+1]+solid[r-1]+solid[t+1]+solid[t-1];
      const corners=solid[a+W+1]+solid[a+W-1]+solid[a-W+1]+solid[a-W-1]+
                    solid[b+W+1]+solid[b+W-1]+solid[b-W+1]+solid[b-W-1];
      const weight=adjacent*4+edges*2+corners+solid[i]*8;
      data[2*i+1]=Math.min(255,Math.max(0,(weight-7)*7));
      data[2*i]=(sky[i]*4+sky[i+1]+sky[i-1]+sky[r]+sky[t]+sky[a]+sky[b])*.1;
    }
  }
  cache.set(world,data);return data;
}

// Convert voxel-centred world coordinates to normalized texture coordinates.
// Geometry has already been scaled in metres; rigid motion is on modelMatrix.
export const fieldVertex=`
  #include <project_vertex>
  vec3 archWorld=(modelMatrix*vec4(transformed+.245*normal,1.)).xyz;
  vArchField=(archWorld.xzy*4.0+vec3(72.5,60.5,8.5))/vec3(144.,144.,48.);
`;
export const fieldFragment=`
  #include <aomap_fragment>
  vec2 archSample=texture(uArchField,vArchField).rg;
  float archSky=archSample.r, archCorner=archSample.g;
  vec3 archBounce=mix(vec3(.53,.47,.40),vec3(1.035,1.035,1.035),sqrt(archSky));
  reflectedLight.indirectDiffuse*=archBounce*(1.-.49*archCorner);
  reflectedLight.indirectSpecular*=(.62+.38*archSky)*(1.-.52*archCorner);
  reflectedLight.directDiffuse*=1.-.135*archCorner;
  #ifndef USE_SHADOWMAP
    reflectedLight.directDiffuse*=.60+.40*archSky;
    reflectedLight.directSpecular*=.71+.29*archSky;
  #endif
`;

export function lightField(world:World,materials:Record<string,T.MeshStandardMaterial>){
  const volume=new T.Data3DTexture(buildDaylight(world),W,D,H);
  volume.format=T.RGFormat;volume.type=T.UnsignedByteType;
  volume.magFilter=volume.minFilter=T.LinearFilter;volume.unpackAlignment=1;
  volume.name='Ambang • cahaya bukaan';volume.needsUpdate=true;
  const field={value:volume};
  for(const m of Object.values(materials)){
    if(m.emissive.getHex()||!m.visible)continue;
    const glass=m.transparent&&m.roughness<.33;
    m.customProgramCacheKey=()=>glass?'residence-glazing-v2':'residence-rooms-v2';
    m.onBeforeCompile=shader=>{
      shader.uniforms.uArchField=field;
      shader.vertexShader='varying vec3 vArchField;\n'+shader.vertexShader.replace('#include <project_vertex>',fieldVertex);
      shader.fragmentShader='varying vec3 vArchField;\nuniform highp sampler3D uArchField;\n'+
        shader.fragmentShader.replace('#include <aomap_fragment>',fieldFragment+(glass?`
          float archEdge=1.-abs(dot(normal,normalize(vViewPosition)));
          diffuseColor.a+=.49*pow(clamp(archEdge,0.,1.),3.5)*(1.-diffuseColor.a);
        `:''));
    };
  }
  return volume;
}
