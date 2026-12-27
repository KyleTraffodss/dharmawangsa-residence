import * as T from 'three';
import type { PlantSite } from '../../world/estate-green-layout.ts';
import { createGreenWind, resolveGreenLod, type EstateGreenLayer } from './estate-foliage-batch.ts';

type Species = 'pucuk-merah'|'heliconia'|'pakis';
type Point = [number,number,number];
type RGB = [number,number,number];
const PALETTE = {
  stem:[.14,.19,.055] as RGB, olive:[.24,.37,.07] as RGB,
  shade:[.07,.19,.035] as RGB, green:[.17,.35,.052] as RGB,
  lime:[.27,.44,.085] as RGB, bronze:[.36,.16,.055] as RGB,
  red:[.44,.058,.022] as RGB, fern:[.22,.39,.065] as RGB,
};
const TAU = Math.PI*2;
function random(seed:number){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
function mix(a:RGB,b:RGB,t:number):RGB{return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];}
function radial(angle:number,r:number,y:number):Point{return [Math.cos(angle)*r,y,Math.sin(angle)*r];}
function add(a:Point,b:Point):Point{return [a[0]+b[0],a[1]+b[1],a[2]+b[2]];}

/** Organic opaque leaf laminae: real silhouettes, raised midribs and curved
 * surfaces with vertex colour, rather than spheres or blended foliage planes.
 * Prototype x,z are normalized mature radius, y is normalized site height. */
class Foliage {
  private pos:number[]=[];
  private color:number[]=[];
  private indices:number[]=[];
  private vertex(p:Point,c:RGB,brightness=1):number{
    const i=this.pos.length/3;this.pos.push(...p);this.color.push(c[0]*brightness,c[1]*brightness,c[2]*brightness);return i;
  }
  leaf(base:Point,tip:Point,width:number,bend:number,c:RGB,segments:number,fold=.16){
    const dx=tip[0]-base[0],dy=tip[1]-base[1],dz=tip[2]-base[2];
    const horizontal=Math.hypot(dx,dz);
    const sx=horizontal>1e-6?-dz/horizontal:1,sz=horizontal>1e-6?dx/horizontal:0;
    let previous:number[]=[];
    for(let i=0;i<=segments;i++){
      const t=i/segments,arc=Math.sin(Math.PI*t),w=width*Math.pow(arc,.82)*(1-.16*t);
      const center:Point=[base[0]+dx*t,base[1]+dy*t+bend*arc,base[2]+dz*t];
      const veinColor=mix(c,PALETTE.lime,.12+.06*arc);
      const row=i===0||i===segments
        ?[this.vertex(center,c)] : [
          this.vertex([center[0]-sx*w,center[1]-w*fold,center[2]-sz*w],c,.88),
          this.vertex(center,veinColor,1.06),
          this.vertex([center[0]+sx*w,center[1]-w*fold,center[2]+sz*w],c,.96)
        ];
      if(previous.length===1&&row.length===3)this.indices.push(previous[0],row[0],row[1],previous[0],row[1],row[2]);
      else if(previous.length===3&&row.length===3){
        for(let j=0;j<2;j++)this.indices.push(previous[j],row[j],previous[j+1],previous[j+1],row[j],row[j+1]);
      }else if(previous.length===3&&row.length===1)this.indices.push(previous[0],row[0],previous[1],previous[1],row[0],previous[2]);
      previous=row;
    }
  }
  stem(a:Point,b:Point,radius:number,endRadius:number,c:RGB,sides=5){
    const direction=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
    const ref=Math.abs(direction.y)>.9?new T.Vector3(1,0,0):new T.Vector3(0,1,0);
    const tangent=new T.Vector3().crossVectors(direction,ref).normalize();
    const bitangent=new T.Vector3().crossVectors(direction,tangent);
    const rings:number[][]=[];
    for(let ring=0;ring<2;ring++){
      const p=ring===0?a:b,r=ring===0?radius:endRadius;const row:number[]=[];
      for(let i=0;i<sides;i++){
        const angle=i*TAU/sides,cos=Math.cos(angle),sin=Math.sin(angle);
        row.push(this.vertex([p[0]+r*(tangent.x*cos+bitangent.x*sin),p[1]+r*(tangent.y*cos+bitangent.y*sin),p[2]+r*(tangent.z*cos+bitangent.z*sin)],c,.92+.08*cos));
      }
      rings.push(row);
    }
    for(let i=0;i<sides;i++){const j=(i+1)%sides;this.indices.push(rings[0][i],rings[0][j],rings[1][i],rings[0][j],rings[1][j],rings[1][i]);}
  }
  geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.color,3));
    g.setIndex(this.indices);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return g;
  }
}
function pucuk(near:boolean){
  const f=new Foliage(),rnd=random(820),branches=near?17:9,pairs=near?4:2;
  for(let i=0;i<branches;i++){
    const a=i*2.399963+rnd()*.44,outer=.30+rnd()*.38,top=.53+rnd()*.36;
    const base:Point=[0,.015,0],joint=radial(a,outer*.43,top*.56),end=radial(a,outer,top);
    f.stem(base,joint,.018,.011,PALETTE.stem,near?5:3);f.stem(joint,end,.011,.004,PALETTE.olive,near?5:3);
    for(let j=0;j<pairs;j++){
      const t=.22+.76*(j+1)/pairs;
      const p=radial(a,outer*(.40+.6*t),top*(.52+.48*t));
      for(const side of [-1,1]){
        const angle=a+side*(.48+rnd()*.72),len=.18+rnd()*.10;
        const distal=add(p,radial(angle,len,.045+rnd()*.075));
        const isNew=t>.66&&rnd()>.37;
        const color=isNew?mix(PALETTE.bronze,PALETTE.red,rnd()):mix(PALETTE.shade,PALETTE.green,.3+rnd()*.65);
        f.leaf(p,distal,len*(.27+.13*rnd()),.025,color,near?5:3);
      }
    }
    f.leaf(end,add(end,radial(a,.12,.085)),.055,.018,mix(PALETTE.bronze,PALETTE.red,rnd()),near?5:3);
  }
  return f.geometry();
}
function heliconia(near:boolean){
  const f=new Foliage(),rnd=random(702),leaves=near?9:5;
  for(let i=0;i<leaves;i++){
    const a=i*2.399963+rnd()*.36,stalk=.25+rnd()*.31;
    const base=radial(a,.02,.012),joint=radial(a,.17,stalk),tip=radial(a,.62+rnd()*.20,.73+rnd()*.20);
    f.stem(base,joint,.022,.011,PALETTE.olive,near?5:3);
    f.leaf(joint,tip,.13+rnd()*.055,.10+rnd()*.04,mix(PALETTE.green,PALETTE.lime,rnd()*.62),near?7:3,.32);
  }
  return f.geometry();
}
function pakis(near:boolean){
  const f=new Foliage(),rnd=random(6181),fronds=near?11:7,pairs=near?9:5;
  for(let i=0;i<fronds;i++){
    const a=i*2.399963+rnd()*.32,r=.59+rnd()*.25,arch=.61+rnd()*.23;
    const curve=(t:number):Point=>radial(a,r*t,.025+arch*Math.sin(t*Math.PI*.79));
    let previous=curve(0);
    for(let j=1;j<=pairs;j++){
      const t=j/(pairs+1),p=curve(t);
      f.stem(previous,p,.011*(1-t)+.003,.010*(1-t)+.002,PALETTE.olive,near?4:3);
      previous=p;
      const breadth=(.08+.16*Math.sin(t*Math.PI))*(1-.35*t);
      for(const side of [-1,1]){
        const distal=add(p,radial(a+side*(1.17-.36*t),breadth,.012+.035*(1-t)));
        f.leaf(p,distal,breadth*.21,.018,mix(PALETTE.fern,PALETTE.lime,rnd()*.38),near?4:2);
      }
    }
    f.leaf(previous,curve(1),.04,.018,PALETTE.fern,near?4:2);
  }
  return f.geometry();
}
type Batch={near:T.InstancedMesh;far:T.InstancedMesh;center:T.Vector3;radius:number;isNear:boolean};
const isUnderstory=(species:PlantSite['species']):species is Species=>species==='pucuk-merah'||species==='heliconia'||species==='pakis';

/** Plants are batched by species and sector; no individual leaf draw calls.
 * Each site anchors directly at its support elevation. Shared prototypes are
 * differentiated via seeded scale asymmetry, tint and orientation. */
export function setupEstateUnderstory(root:T.Group,sites:readonly PlantSite[]):EstateGreenLayer{
  const group=new T.Group();group.name='estate-green-understory';root.add(group);
  const material=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,side:T.DoubleSide,roughness:.88});
  const windShader=createGreenWind(material,.045,.8);
  const geometries:Record<Species,[T.BufferGeometry,T.BufferGeometry]>={
    'pucuk-merah':[pucuk(true),pucuk(false)],heliconia:[heliconia(true),heliconia(false)],pakis:[pakis(true),pakis(false)]
  };
  const sectors=new Map<string,{species:Species;sites:PlantSite[]}>();
  for(const site of sites){
    if(!isUnderstory(site.species))continue;
    const key=site.sector+'/'+site.species;
    let batch=sectors.get(key);
    if(!batch){batch={species:site.species,sites:[]};sectors.set(key,batch);}
    batch.sites.push(site);
  }
  const batches:Batch[]=[];
  const helper=new T.Object3D(),tint=new T.Color(),cameraPosition=new T.Vector3();
  for(const [key,batch] of sectors){
    const [high,low]=geometries[batch.species];
    const near=new T.InstancedMesh(high,material,batch.sites.length);
    const far=new T.InstancedMesh(low,material,batch.sites.length);
    near.name='understory/'+key+'/near';far.name='understory/'+key+'/far';
    near.receiveShadow=true;far.receiveShadow=true;
    batch.sites.forEach((site,index)=>{
      const rnd=random(site.seed),asymmetry=.84+.16*rnd();
      helper.position.set(...site.position);
      helper.rotation.set(0,site.rotation,0);
      helper.scale.set(site.radius*asymmetry,site.height*(.90+.10*rnd()),site.radius*(.84+.16*rnd()));
      helper.updateMatrix();
      tint.setRGB(.86+.14*rnd(),.88+.12*rnd(),.79+.18*rnd());
      near.setMatrixAt(index,helper.matrix);far.setMatrixAt(index,helper.matrix);
      near.setColorAt(index,tint);far.setColorAt(index,tint);
    });
    for(const mesh of [near,far]){
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
      mesh.computeBoundingSphere();
      if(mesh.boundingSphere)mesh.boundingSphere.radius+=.10;
      mesh.computeBoundingBox();mesh.boundingBox?.expandByScalar(.10);
      group.add(mesh);
    }
    const bounds=near.boundingSphere!;
    batches.push({near,far,center:bounds.center.clone(),radius:bounds.radius,isNear:false});
    near.visible=false;far.visible=true;
  }
  let disposed=false;
  return {
    update(camera,quality,time,wind,lodDistance){
      if(disposed)return;
      windShader.update(time,wind);
      const distance=resolveGreenLod(quality,lodDistance);
      camera.getWorldPosition(cameraPosition);
      for(const batch of batches){
        const edge=Math.max(0,cameraPosition.distanceTo(batch.center)-batch.radius);
        const detail=distance===Infinity||edge<=distance*(batch.isNear?1.10:1);
        batch.isNear=detail;
        batch.near.visible=detail;batch.far.visible=!detail;
        batch.near.castShadow=detail&&quality!=='low';
      }
    },
    dispose(){
      if(disposed)return;
      disposed=true;
      for(const batch of batches){batch.near.dispose();batch.far.dispose();}
      for(const pair of Object.values(geometries))for(const geometry of pair)geometry.dispose();
      material.dispose();group.removeFromParent();
    }
  };
}
