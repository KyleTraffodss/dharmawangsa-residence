import * as T from 'three';
import type { V3,World,Quality } from '../../contract.ts';
import { Shop,pi,both } from './workshop.ts';
import { seed } from './atmosphere.ts';

type Species='kelapa'|'kamboja'|'pakis'|'pisang'|'semak';
type Plant={species:Species;base:V3;scale:number;yaw:number;far:boolean};
const GOLDEN=pi*(3-Math.sqrt(5));
const isTree=(s:Species)=>s==='kelapa'||s==='kamboja';
const rootHeight:Record<Species,number>={kelapa:5.25,kamboja:1.83,pakis:0,pisang:0,semak:0};
function plants(){
  const random=seed(2201),items:Plant[]=[];
  function add(species:Species,x:number,y:number,z:number,scale:number,far=false){
    items.push({species,base:[x,y+rootHeight[species]*scale,z],scale,yaw:random()*pi*2,far});
  }
  // Keep the prepared landing, garage and 2 m side walks clear.
  add('kelapa',-14.915,-.027,7.89,1.25);add('kelapa',14.925,-.027,10.03,1.16);
  add('kelapa',-14.92,-.027,-5.85,1.13);add('kelapa',11.23,-.027,-11.672,1.41);
  add('kamboja',2.65,-.027,10.856,.937);add('kamboja',-14.95,-.027,1.98,1.24);
  add('kamboja',-8.21,-.027,-11.641,1.26);add('kamboja',14.967,-.027,-8.906,1.31);
  add('kamboja',-14.822,-.027,15.24,1.15);add('kamboja',14.85,-.027,15.17,1.1);
  for(const s of both){
    for(let i=0;i<25;i++){
      const z=-12.2+i*1.132;
      if(s>0&&Math.abs(z+3.9)<1.05)continue;
      const x=s*(14.68+random()*.61);
      add(i%3===2?'pisang':i%3===0?'pakis':'semak',x,-.024,z,.69+random()*.58);
      add('pakis',s*(14.35+random()*.37),-.024,z+.39,.39+random()*.23);
    }
  }
  for(let i=0;i<29;i++){
    const x=-14.2+i*1.01;
    if(Math.abs(x)<2.16)continue;
    add(i%3===0?'pisang':i%2===0?'pakis':'semak',x,-.023,-12.067+random()*.48,.78+random()*.61);
    add('pakis',x,-.023,-10.95+random()*.31,.49+random()*.3);
  }
  for(const [a,b] of [[-15.3,-1.86],[1.89,4.415],[11.857,15.617]]){
    for(let i=a;i<b;i+=.657){
      if(Math.abs(i+2.9)>.41)add((random()>.53?'pakis':'semak'),i,.08,17.92+random()*.19,.49+random()*.35);
      if(i<-3.5||i>12)add('pakis',i,.08,17.707,.74+random()*.43);
      if(i<-4||i>12||i>2.1&&i<3.92)add('semak',i,.082,18.267,.54+random()*.14);
      if(i<-12.41||i>13.1)add('pisang',i,.08,17.67,.64+random()*.19);
    }
  }
  for(const [x,y,z] of [[1.89,-.023,10.51],[2.748,-.023,11.474],[3.452,-.023,10.357],[1.931,-.023,11.535],[2.068,-.023,14.377],[2.931,-.023,14.763],[3.639,-.023,14.341]]){
    add('pakis',x,y,z,.76+random()*.2);
  }
  // Fictional adjoining plots beyond the boundary, visible through glazing.
  for(const s of both)for(let k=0;k<10;k++){
    const x=s*(17.4+random()*2.9),z=k===9?43.2:-15.4+k*4.18;
    // Last pair belongs behind the opposite neighbor houses, not in street asphalt.
    add(k%4===0?'kelapa':'kamboja',x,k===9?-.079:0,z,1.23+random()*(k%4===0?.39:1.04),true);
  }
  for(const s of both)for(let k=0;k<10;k++){
    add(k%5===2?'kelapa':'kamboja',-20+k*4.51,0,s<0?-17.57-random()*2.13:27.17+random()*1.95,1.32+random()*(k%5===2?.36:1.28),true);
  }
  return items;
}
const flora=plants();

// The CPU compatibility renderer gets a deliberately different mesh budget.
// These low-resolution leaf silhouettes retain the same roots and profile.
function fallback(f:Shop,p:Plant){
  const {species,scale:s,base,yaw}=p;
  const vs:V3[]=[],fs:number[][]=[];
  const count=species==='kelapa'?10:species==='kamboja'?12:7;
  for(let i=0;i<count;i++){
    const a=i*GOLDEN+yaw;
    const radius=s*(species==='kelapa'?1.86:species==='kamboja'?1.38:species==='semak'?.44:.61);
    const height=s*(species==='kelapa'?.91:species==='kamboja'?1.36:species==='pisang'?1.44:.56);
    const tipX=Math.cos(a)*radius,tipZ=Math.sin(a)*radius;
    const j=vs.length,mid=height*(.46+i/count*.62);
    const w=(species==='kamboja'?.41:.19);
    vs.push([0,0,0],[tipX*.58-tipZ*w,mid,tipZ*.58+tipX*w],[tipX*.58+tipZ*w,mid,tipZ*.58-tipX*w],
      [tipX,(species==='kelapa'?-.48:.5)*height,tipZ]);
    fs.push([j,j+1,j+2],[j+1,j+3,j+2],[j+2,j+1,j],[j+2,j+3,j+1]);
  }
  const proxy=f.mesh('garden.canopy',vs.map(v=>[v[0]+base[0],v[1]+base[1],v[2]+base[2]]),fs);
  proxy.surface='foliage-proxy';
}
export function landscapeGeometry(w:World){
  Object.assign(w.palette,{
    'garden.canopy':{color:'#657b40',roughness:.88},
    'garden.trunk':{color:'#79634f',texture:'walnut',repeat:[1.3,.58],roughness:.94},
    'garden.bark':{color:'#766855',roughness:.87},
    'garden.road':{color:'#b2ae9b',roughness:.89},
    'garden.ochre':{color:'#876653',roughness:.83},
  });
  const garden=new Shop(w,'EXT_GARDEN'),street=new Shop(w,'EXT_STREET');
  let index=0;
  for(const p of flora){
    const {species,scale,base:[x,y,z],far}=p;
    const f=far||z>17?street:garden;
    if(isTree(species)){
      const h=scale*rootHeight[species],d=scale*(species==='kelapa'?.206:.218);
      const trunk=()=>{
        f.post('garden.trunk',[x,y-h*.5,z],d,h,!far);
        f.post('garden.bark',[x,y-h+.087,z],d*1.37,.244);
        if(species==='kelapa')f.post('garden.bark',[x,y-.248*scale,z],d*1.45,.492*scale);
        else for(let i=0;i<3;i++){
          const a=i*GOLDEN+p.yaw;
          f.rod('garden.bark',[x,y-.631*scale,z],[x+Math.cos(a)*.614*scale,y+.464*scale,z+Math.sin(a)*.614*scale],d*.47);
        }
      };
      if(far)trunk();
      else garden.bind(4,'garden.tree.'+(++index),'inspect',species==='kelapa'?'Palem kelapa':'Kamboja putih',[x,1.22,z],trunk,
        {detail:species==='kelapa'?'Tajuk palem menaungi jalur samping rumah.':'Batang bercabang rendah dan bunga putih di ujung-ujung ranting.'});
    }
    // Collection of low-poly proxies for phone/CPU compatibility. The native
    // renderer replaces their material with the instanced blade meshes below.
    if(!far||isTree(species))fallback(f,p);
  }
  for(const s of both){
    const f=new Shop(w,'EXT_GARDEN',[s*3.132,.003,7.412]);
    f.bind(4,'garden.pot.'+s,'inspect','Pot batu dengan daun tropis',[0,.468,0],()=>{
      f.post('garden.pebble',[0,.252,0],.658,.51,true);
      f.ring('limestone',[0,.51,0],.309,.032);
      f.post('soil',[0,.511,0],.553,.014);
    },{detail:'Pot andesit di sisi foyer. Daun lebar melindungi pangkal tanaman dari matahari.'});
    fallback(f,{base:[0,.513,0],scale:.68,yaw:.811,species:'pisang',far:false});
  }
  const n=new Shop(w,'EXT_STREET');
  // Nonplayable original neighbours: close the roof/eave seam and replace
  // continuous brown bands with divided timber/shadow panels. Keep every
  // original silhouette, material, piece slot and collision state unchanged.
  // One combined mesh per elevation preserves the existing static draw groups.
  function facade(x:number,z:number,ht:number,axis:'x'|'z',side:number,variant:number,front:boolean){
    const vertices:V3[]=[],faces:number[][]=[];
    const span=axis==='x'?7.9:9.83;
    const extent=axis==='x'?6.25:5.3;
    function panel(u:number,y:number,width:number,height:number){
      const thickness=.04,normal=side*(extent+.013);
      const cx=axis==='x'?x+normal:x+u,cz=axis==='x'?z+u:z+normal;
      const sx=axis==='x'?thickness:width,sz=axis==='x'?width:thickness;
      const a=cx-sx*.5,b=cx+sx*.5,c=y-height*.5,d=y+height*.5,e=cz-sz*.5,f=cz+sz*.5;
      const at=vertices.length;
      vertices.push([a,c,e],[b,c,e],[b,d,e],[a,d,e],[a,c,f],[b,c,f],[b,d,f],[a,d,f]);
      for(const face of [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2]])faces.push(face.map(i=>at+i));
    }
    function window(u:number,y:number,width:number,height:number){
      const split=.09,half=(width-split)*.5;
      panel(u-(half+split)*.5,y,half,height);
      panel(u+(half+split)*.5,y,half,height);
    }
    if(ht>4.8){
      const count=2+(variant%2),windowWidth=Math.min(1.72,span/(count+1)*.68),glassHeight=1.05+(variant%3)*.10;
      for(let i=0;i<count;i++)window((i-(count-1)*.5)*span/(count+.45),ht-1.26,windowWidth,glassHeight);
    }
    // Ground-floor openings are separate from upper windows. One visible
    // road-facing elevation has a flush opaque entry/garage screen, never
    // a pretend empty interior or a new interaction target.
    for(const s of both)window(s*span*.28,1.57,1.35+(variant%3)*.18,ht>4.8?1.10:1.30);
    if(front){const wide=variant%4===1;panel(0,wide?1.18:1.14,wide?2.62:1.20,wide?2.30:2.22);}
    n.mesh('garden.bark',vertices,faces);
  }
  let neighbour=0;
  for(const [x,z,ht] of [[-26,-5,5.54],[26,-4,6.46],[-24,13,4.02],[24,13,5.6],[-11,-24,5.6],[6,-25,6.1],[22,-24,7.12],[14,34,6.44],[-6,34,5.08],[-25,34,5.5]]){
    n.box('garden.road',[x,ht*.5,z],[12.5,ht,10.6]);
    // Existing roof starts at ht and has an open underside. The fascia now
    // reaches exactly ht and the roof footprint, preserving its old lower edge.
    n.box('garden.ochre',[x,ht-.14,z],[13.16,.28,11.30]);
    n.mesh('garden.ochre',[[x-6.58,ht,z-5.65],[x+6.58,ht,z-5.65],[x+6.58,ht,z+5.65],[x-6.58,ht,z+5.65],[x-2.39,ht+1.86,z],[x+2.39,ht+1.86,z]],
      [[0,4,5,1],[1,5,2],[2,5,4,3],[3,4,0]]);
    const entryAxis=z<0&&z>-18?'x':'z',entrySide=entryAxis==='x'?-Math.sign(x):z>=28?-1:1;
    for(const s of both){
      facade(x,z,ht,'x',s,neighbour+(s>0?1:0),entryAxis==='x'&&s===entrySide);
      facade(x,z,ht,'z',s,neighbour+(s>0?2:1),entryAxis==='z'&&s===entrySide);
    }
    neighbour++;
  }
}

class Branchwork{
  vs:number[]=[];rgb:number[]=[];faces:number[]=[];rand:()=>number;
  color=new T.Color();
  constructor(key:number){this.rand=seed(key);}
  point(p:V3,c:number,k:number){
    this.vs.push(...p);this.color.setHex(c).multiplyScalar(k);
    this.rgb.push(this.color.r,this.color.g,this.color.b);
    return this.vs.length/3-1;
  }
  triangle(a:number,b:number,c:number){this.faces.push(a,b,c);}
  blade(at:V3,a:number,len:number,up:number,arch:number,width:number,shade:number,c:number,segments=4){
    let left=0,center=0,right=0;
    const cos=Math.cos(a),sin=Math.sin(a),rip=this.rand()*.23+.045;
    for(let i=0;i<=segments;i++){
      const u=i/segments;
      const delta=arch*u*(1-u)*4;
      const w=width*Math.max(.015,Math.pow(Math.sin(pi*u),.73));
      const x=at[0]+len*cos*u,y=at[1]+up*u+delta,z=at[2]+len*sin*u;
      const exposure=shade*(.42+.74*Math.pow(u,.52));
      const l=this.point([x-w*sin,y+w*rip,z+w*cos],c,exposure*.87);
      const k=this.point([x,y+w*.392,z],c,exposure*1.21);
      const r=this.point([x+w*sin,y-w*rip,z-w*cos],c,exposure*.76);
      if(i>0){this.triangle(left,l,center);this.triangle(center,l,k);this.triangle(center,k,right);this.triangle(right,k,r);}
      left=l;center=k;right=r;
    }
  }
  palm(far=false){
    for(let i=0;i<22;i++){
      const a=GOLDEN*i+this.rand()*.15,c=Math.cos(a),s=Math.sin(a);
      const k=i/22,len=1.72+.67*this.rand()-.62*k*k;
      const elevation=-.92+2.57*k;
      const arch=.67+.29*this.rand()-k*.35;
      this.blade([0,0,0],a,len,elevation,arch,far?.233:.139,.86+k*.23,i%2===0?0x678137:0x547438,7);
      this.blade([0,0,0],a,len*.69,elevation*.68,arch*.81,.123,.72,0x476c37,4);
      // Paired narrow leaflets, independently twisting away from a curved rachis.
      for(let j=1;j<14;j+=far?3:1){
        const u=j/14,origin:V3=[len*c*u,elevation*u+arch*u*(1-u)*4,len*s*u];
        const span=Math.sin(pi*u)*.476+.192;
        for(const side of both){
          this.blade(origin,a+side*(1.01-.42*u+.16*this.rand()),span,-.19+this.rand()*.2-.33*u,.071,
            (far?.16:.093)*(1-u*.52),.64+.43*k+this.rand()*.31,i%3===0?0x729140:0x627e37,2);
        }
      }
    }
  }
  shrub(species:Species){
    const n=species==='pakis'?21:species==='pisang'?12:34;
    for(let i=0;i<n;i++){
      const a=GOLDEN*i,k=i/n,shade=.74+.44*k+.22*this.rand();
      const m=species==='pisang';
      const r=species==='semak'?.36:0;
      const origin:V3=[r*Math.cos(a)*this.rand(),0,r*Math.sin(a)*this.rand()];
      this.blade(origin,a,(m?.74:.53)*(1-.87*k*k)+this.rand()*.11,
        m?.45+1.27*k:.13+.51*k,.12+.19*this.rand(),m?.17:species==='pakis'?.055:.109,shade,
        m?(i%3===0?0x4f753b:0x527e44):species==='pakis'?(i%3?0x798d45:0x607c41):0x496d3c,m?6:3);
    }
  }
  frangipani(far=false){
    for(let i=0;i<13;i++){
      const a=i*GOLDEN+.1,span=.46+this.rand()*.73;
      const base:V3=[Math.cos(a)*span,.32+this.rand()*.67,Math.sin(a)*span];
      this.blade([0,0,0],a,span,base[1],-.025,.062,.95,0x786858,3);
      for(let j=0;j<(far?5:9);j++){
        const b=GOLDEN*j+a,run=.14+this.rand()*.48;
        const tip:V3=[base[0]+Math.cos(b)*run,base[1]+this.rand()*.43,base[2]+Math.sin(b)*run];
        this.blade(base,b,run,tip[1]-base[1],.07,.063,.62,0x668144,2);
        for(let k=0;k<(far?2:4);k++){
          const u=b+k*pi/2;
          this.blade(tip,u,(far?.179:.122)+.208*this.rand(),-.08+.314*this.rand(),.058,far?.21:.051,.72+.46*this.rand(),k%2===0?0x4b6836:0x739451,2);
        }
        if(j%4===0&&!far){
          for(let k=0;k<5;k++)this.blade([tip[0],tip[1]+.078,tip[2]],b+k*pi*.4,.067,.035,.004,.027,1.03,0xffefcb,2);
        }
      }
    }
  }
  geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.vs,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
    g.setIndex(this.faces);g.computeVertexNormals();g.computeBoundingSphere();
    return g;
  }
}

export function planting(scene:T.Scene,materials:Record<string,T.MeshStandardMaterial>){
  if(materials['garden.canopy'])materials['garden.canopy'].visible=false;
  const instances=flora.slice();
  for(const s of both)instances.push({species:'pisang',base:[s*3.132,.516,7.412],scale:.68,yaw:.811,far:false});
  const batches:T.InstancedMesh[]=[];
  const leaf=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:false});
  const wind={value:0},t={value:0};
  leaf.name='Kebun • daun asli';
  leaf.onBeforeCompile=s=>{
    s.uniforms.uWind=wind;s.uniforms.uTime=t;
    s.vertexShader=`uniform float uWind; uniform float uTime;
      `+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float edge=smoothstep(.01,1.8,length(position.xyz));
      float phase=instanceMatrix[3].x*.73+instanceMatrix[3].z*.28;
      transformed.xz+=uWind*edge*vec2(sin(uTime*1.12+phase+position.y),cos(uTime*.69+phase+position.z)*.43);
      `);
  };
  const temp=new T.Object3D();
  let key=79;
  for(const species of ['kelapa','kamboja','pakis','pisang','semak'] as Species[]){
    for(const far of [false,true]){
      const group=instances.filter(p=>p.species===species&&p.far===far);if(!group.length)continue;
      const tree=new Branchwork(key++);
      if(species==='kelapa')tree.palm(far);else if(species==='kamboja')tree.frangipani(far);else tree.shrub(species);
      const g=tree.geometry();
      const mesh=new T.InstancedMesh(g,leaf,group.length);
      mesh.name='Kebun • '+species+(far?' • latar':'');
      for(let i=0;i<group.length;i++){
        const p=group[i];
        temp.position.fromArray(p.base);temp.rotation.y=p.yaw;temp.scale.setScalar(p.scale);temp.updateMatrix();
        mesh.setMatrixAt(i,temp.matrix);
      }
      mesh.receiveShadow=!far;mesh.castShadow=!far;
      scene.add(mesh);batches.push(mesh);
    }
  }
  return {
    update(time:number,rain:number,quality:Quality){
      t.value=time;wind.value=.024+rain*.052;
      for(const mesh of batches)if(mesh.name.endsWith('latar'))mesh.castShadow=false;
      if(quality==='low')wind.value*=.34;
    },
    dispose(){
      for(const mesh of batches){scene.remove(mesh);mesh.geometry.dispose();mesh.dispose();}
      leaf.dispose();
    }
  };
}
