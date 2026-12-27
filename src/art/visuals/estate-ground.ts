import * as T from 'three';
import type { Quality } from '../../contract.ts';
import type { PlantSite } from '../../world/estate-green-layout.ts';
import { createGreenWind, resolveGreenLod, type EstateGreenLayer, type GreenLodOverride } from './estate-foliage-batch.ts';

type Point=[number,number,number];
type RGB=T.Color;
type BufferSet={positions:number[];colors:number[]};
const tau=Math.PI*2;
const groundColors=['#514532','#574c37','#65543d','#706044','#79684e'].map(v=>new T.Color(v));
const dryColors=['#8a7750','#a18a54','#695438','#8e683e','#ba9a62'].map(v=>new T.Color(v));
const turfColors=['#4d6d33','#617d39','#71863e','#3e632c','#8c9650'].map(v=>new T.Color(v));
const newBuffer=():BufferSet=>({positions:[],colors:[]});

function randomOf(seed:number){
  let state=(seed^0xb9535ca7)>>>0;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}
function pick(colors:RGB[],random:()=>number):RGB{return colors[Math.floor(random()*colors.length)]!;}
function triangle(b:BufferSet,a:Point,c:Point,d:Point,ca:RGB,cc=ca,cd=ca){
  b.positions.push(...a,...c,...d);
  b.colors.push(ca.r,ca.g,ca.b,cc.r,cc.g,cc.b,cd.r,cd.g,cd.b);
}
function polar(x:number,y:number,z:number,angle:number,radius:number):Point{
  return [x+Math.cos(angle)*radius,y,z+Math.sin(angle)*radius];
}

/** All generated vertices stay inside the layout's audited soilRadius, using
 * the true support elevation. No continuous plane or road overlay is added. */
function appendSite(
  site:PlantSite,ox:number,oz:number,nearGround:BufferSet,farGround:BufferSet,
  richGrass:BufferSet,sparseGrass:BufferSet,
):void {
  const random=randomOf(site.seed);
  const x=site.position[0]-ox,y=site.position[1],z=site.position[2]-oz;
  const r=site.soilRadius;
  const tree=site.species==='angsana'||site.species==='kamboja'||site.species==='areca';
  const grass=site.species==='turf';
  if(!grass){
    // Small, asymmetrical exposed areas beneath roots, not full circular beds.
    const sides=11,patch=r*(tree ? .48 : .30),start=site.rotation;
    const center:Point=[x,y+.0032,z],centerColor=pick(groundColors,random);
    const ring:Point[]=[],colors:RGB[]=[];
    for(let i=0;i<sides;i++){
      const a=start+i*tau/sides;
      ring.push(polar(x,y+.0026,z,a,patch*(.68+random()*.32)));
      colors.push(pick(groundColors,random));
    }
    for(let i=0;i<sides;i++){
      const j=(i+1)%sides;
      for(const dst of [nearGround,farGround])
        triangle(dst,center,ring[j]!,ring[i]!,centerColor,colors[j]!,colors[i]!);
    }
  }

  if(site.species==='angsana'){
    // Tapered root shoulders merge into the native ground; their reach is
    // deliberately shorter than the audited disk and clear of walkways.
    for(let i=0;i<4;i++){
      const a=site.rotation+i*tau/4+(random()-.5)*.55;
      const reach=r*(.42+random()*.29);
      const dark=new T.Color('#5d4d39'),light=new T.Color('#746147');
      const p0=polar(x,y+.009,z,a,.12*r),p1=polar(x,y+.075,z,a,.20*r);
      const p2=polar(x,y+.032,z,a+.08,reach*.63),end=polar(x,y+.0036,z,a+.12,reach);
      const shoulder=polar(p1[0],y+.005,p1[2],a+Math.PI/2,r*.045);
      const shoulder2=polar(p1[0],y+.005,p1[2],a-Math.PI/2,r*.045);
      const midA=polar(p2[0],y+.005,p2[2],a+Math.PI/2,r*.021);
      const midB=polar(p2[0],y+.005,p2[2],a-Math.PI/2,r*.021);
      for(const dst of [nearGround,farGround]){
        triangle(dst,p0,p1,shoulder,dark,light,dark);
        triangle(dst,p0,shoulder2,p1,dark,dark,light);
        triangle(dst,shoulder,p1,p2,dark,light,light);
        triangle(dst,shoulder,p2,midA,dark,light,dark);
        triangle(dst,p1,shoulder2,p2,light,dark,light);
        triangle(dst,shoulder2,midB,p2,dark,dark,light);
        triangle(dst,midA,p2,end,dark,light,dark);
        triangle(dst,p2,midB,end,light,dark,dark);
      }
    }
  }

  // A few naturally folded leaves and small bark chips. The loose scattering
  // is restricted to the safe beds, never onto paving or resident access.
  const leaves=tree?Math.round(6+5*r):grass?2:3;
  for(let i=0;i<leaves;i++){
    const a=random()*tau,d=r*(.14+.62*Math.sqrt(random()));
    const p=polar(x,y+.0058,z,a,d);
    const direction=random()*tau,len=Math.min(.105,r*.25)*(.55+random()*.45);
    const w=len*(.23+random()*.15);
    const tail=polar(...p,direction+Math.PI,len*.45);
    const tip=polar(...p,direction,len*.58);
    const left=polar(...p,direction+Math.PI/2,w),right=polar(...p,direction-Math.PI/2,w);
    const ridge:Point=[p[0],p[1]+len*.09,p[2]];
    const c=pick(dryColors,random),edge=c.clone().multiplyScalar(.78);
    for(const dst of i%3===0?[nearGround,farGround]:[nearGround]){
      triangle(dst,tail,left,ridge,edge,edge,c);
      triangle(dst,left,tip,ridge,edge,edge,c);
      triangle(dst,tail,ridge,right,edge,c,edge);
      triangle(dst,ridge,tip,right,c,edge,edge);
    }
  }

  // Fine individual bent ribbons rather than crossed rectangular billboards.
  // Random radial points, differing widths, blade heights and color gradients
  // create readable tropical turf at walking height without per-blade draws.
  const count=grass?Math.round(26+48*r):Math.round(7+9*r);
  for(let i=0;i<count;i++){
    const a=random()*tau,d=r*(grass ? .78 : .74)*Math.sqrt(random());
    const base=polar(x,y+.002,z,a,d),angle=random()*tau;
    const h=grass?(.024+random()*.050):(.019+random()*.047);
    const w=Math.min(.012,r*.036)*(.52+random()*.48);
    const tilt=Math.min(.040,r*.11)*(.30+random()*.70);
    const l=polar(...base,angle+Math.PI/2,w*.5);
    const rr=polar(...base,angle-Math.PI/2,w*.5);
    const mid=polar(base[0],base[1]+h*.61,base[2],angle,tilt*.28);
    const ml=polar(...mid,angle+Math.PI/2,w*.35);
    const mr=polar(...mid,angle-Math.PI/2,w*.35);
    const tip=polar(base[0],base[1]+h,base[2],angle,tilt);
    const c=pick(turfColors,random),bottom=c.clone().multiplyScalar(.65),top=c.clone().multiplyScalar(1.10);
    for(const dst of i%4===0?[richGrass,sparseGrass]:[richGrass]){
      triangle(dst,l,rr,ml,bottom,bottom,c);
      triangle(dst,rr,mr,ml,bottom,c,c);
      triangle(dst,ml,mr,tip,c,c,top);
    }
  }
}

type GroundSector={
  full:T.Group;reduced:T.Group;far:T.Group;
  minX:number;maxX:number;minZ:number;maxZ:number;
  near:boolean;
};

/** Sector-local, vertex-colored meshes share materials and cull independently.
 * Each visible sector costs at most two draws; low/auto has only a quarter
 * of the nearby grass ribbons and no distant grass. Full quality still uses
 * the same audited disk and user custom LOD remains authoritative. */
export function setupEstateGround(root:T.Group,sites:readonly PlantSite[]):EstateGreenLayer {
  const layer=new T.Group();layer.name='Estate ground microdetails';root.add(layer);
  const groundMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:0,side:T.DoubleSide});
  const grassMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.97,metalness:0,side:T.DoubleSide});
  const windController=createGreenWind(grassMaterial,.006,1.7);
  const buckets=new Map<string,PlantSite[]>();
  for(const site of sites){
    if(!Number.isFinite(site.soilRadius)||site.soilRadius<=0)continue;
    const bucket=buckets.get(site.sector);
    if(bucket)bucket.push(site);else buckets.set(site.sector,[site]);
  }
  const sectors:GroundSector[]=[],geometries:T.BufferGeometry[]=[];
  function makeGeometry(b:BufferSet,isGrass:boolean):T.BufferGeometry|undefined {
    if(!b.positions.length)return;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(b.positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(b.colors,3));
    geometry.computeVertexNormals();geometry.computeBoundingSphere();
    if(isGrass&&geometry.boundingSphere)geometry.boundingSphere.radius+=.009;
    geometries.push(geometry);
    return geometry;
  }
  function addMesh(group:T.Group,geometry:T.BufferGeometry|undefined,material:T.MeshStandardMaterial,name:string){
    if(!geometry)return;
    const mesh=new T.Mesh(geometry,material);mesh.name=name;
    mesh.castShadow=false;mesh.receiveShadow=true;group.add(mesh);
  }
  for(const [key,bucket] of buckets){
    const nearGround=newBuffer(),farGround=newBuffer(),richGrass=newBuffer(),sparseGrass=newBuffer();
    const [sx,sz]=key.split(':').map(Number);
    const ox=sx!*20,oz=sz!*20;
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
    for(const site of bucket){
      appendSite(site,ox,oz,nearGround,farGround,richGrass,sparseGrass);
      const [x,,z]=site.position,r=site.soilRadius;
      minX=Math.min(minX,x-r);maxX=Math.max(maxX,x+r);
      minZ=Math.min(minZ,z-r);maxZ=Math.max(maxZ,z+r);
    }
    const makeGroup=(label:string)=>{
      const group=new T.Group();group.name='Ground '+key+' '+label;
      group.position.set(ox,0,oz);layer.add(group);group.visible=false;return group;
    };
    const full=makeGroup('full'),reduced=makeGroup('reduced'),far=makeGroup('far');
    const detailed=makeGeometry(nearGround,false),coarse=makeGeometry(farGround,false);
    addMesh(full,detailed,groundMaterial,'Root, litter and soil detail');
    addMesh(full,makeGeometry(richGrass,true),grassMaterial,'Bent turf ribbons');
    addMesh(reduced,coarse,groundMaterial,'Reduced soil and litter');
    addMesh(reduced,makeGeometry(sparseGrass,true),grassMaterial,'Sparse turf ribbons');
    addMesh(far,coarse,groundMaterial,'Distant ground tint');
    sectors.push({full,reduced,far,minX,maxX,minZ,maxZ,near:false});
  }
  return {
    update(camera:T.Camera,quality:Quality,time:number,wind:number,lodDistance?:GreenLodOverride){
      windController.update(time,wind);
      const limit=resolveGreenLod(quality,lodDistance);
      const x=camera.position.x,z=camera.position.z;
      const economy=quality==='low'||quality==='auto';
      for(const item of sectors){
        const dx=Math.max(item.minX-x,0,x-item.maxX),dz=Math.max(item.minZ-z,0,z-item.maxZ);
        const distanceSquared=dx*dx+dz*dz;
        // A tiny hysteresis avoids toggling the same meshes around a border.
        const edge=limit+(item.near?2:0);
        item.near=distanceSquared<=edge*edge;
        item.full.visible=item.near&&!economy;
        item.reduced.visible=item.near&&economy;
        item.far.visible=!item.near&&distanceSquared<=limit*limit*4;
      }
    },
    dispose(){
      layer.removeFromParent();
      for(const geometry of geometries)geometry.dispose();
      groundMaterial.dispose();grassMaterial.dispose();
    },
  };
}
