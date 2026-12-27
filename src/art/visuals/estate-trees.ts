import * as T from 'three';
import type { Quality } from '../../contract.ts';
import type { PlantSite } from '../../world/estate-green-layout.ts';
import { createGreenWind, resolveGreenLod, type EstateGreenLayer, type GreenLodOverride } from './estate-foliage-batch.ts';

type TreeSpecies='angsana'|'kamboja'|'areca';
type XYZ=[number,number,number];
const TAU=Math.PI*2;
const treeSpecies=(s:PlantSite['species']):s is TreeSpecies=>s==='angsana'||s==='kamboja'||s==='areca';
function randomFor(seed:number){let n=seed>>>0;return ()=>{n=(Math.imul(1664525,n)+1013904223)>>>0;return n/4294967296;};}
function add(a:XYZ,b:XYZ):XYZ{return [a[0]+b[0],a[1]+b[1],a[2]+b[2]];}
function mul(a:XYZ,k:number):XYZ{return [a[0]*k,a[1]*k,a[2]*k];}
function radial(a:number,r:number,y:number):XYZ{return [Math.cos(a)*r,y,Math.sin(a)*r];}
function mix(a:XYZ,b:XYZ,k:number):XYZ{return [a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];}
class Builder{
  private p:number[]=[];
  private c:number[]=[];
  private color=new T.Color();
  tri(a:XYZ,b:XYZ,c:XYZ,hex:number,tint=1){
    this.color.setHex(hex).multiplyScalar(tint);
    for(const v of [a,b,c]){
      const scale=Math.min(1,.985/Math.max(.985,Math.hypot(v[0],v[2])));
      this.p.push(v[0]*scale,Math.min(1,v[1]),v[2]*scale);
      this.c.push(this.color.r,this.color.g,this.color.b);
    }
  }
  quad(a:XYZ,b:XYZ,c:XYZ,d:XYZ,hex:number,tint=1){this.tri(a,b,c,hex,tint);this.tri(a,c,d,hex,tint);}
  finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3));
    g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
    return g;
  }
}
function tube(g:Builder,a:XYZ,b:XYZ,ra:number,rb:number,n:number,hex:number){
  const va=new T.Vector3(...a),vb=new T.Vector3(...b);
  const dir=vb.clone().sub(va).normalize();
  const basis=new T.Vector3().crossVectors(dir,Math.abs(dir.y)>.92?new T.Vector3(1,0,0):new T.Vector3(0,1,0)).normalize();
  const side=new T.Vector3().crossVectors(dir,basis);
  const point=(v:T.Vector3,r:number,i:number):XYZ=>v.clone().addScaledVector(basis,r*Math.cos(i*TAU/n)).addScaledVector(side,r*Math.sin(i*TAU/n)).toArray();
  for(let i=0;i<n;i++){
    const tint=.83+.26*((i*7)%n)/Math.max(1,n-1);
    g.quad(point(va,ra,i),point(va,ra,i+1),point(vb,rb,i+1),point(vb,rb,i),hex,tint);
    g.tri(b,point(vb,rb,i),point(vb,rb,i+1),hex,tint);
  }
}
// Folded lanceolate leaves provide a real crease and a non-rectangular silhouette.
function blade(g:Builder,base:XYZ,tip:XYZ,width:number,hex:number,crease=.22,tint=1){
  const dx=tip[0]-base[0],dz=tip[2]-base[2],len=Math.max(.0001,Math.hypot(dx,dz));
  const side:XYZ=[-dz/len*width,0,dx/len*width];
  const m=mix(base,tip,.46),ridge=add(m,[0,width*crease,0]);
  const l=add(m,side),r=add(m,mul(side,-1));
  g.tri(base,l,ridge,hex,tint*.91);g.tri(l,tip,ridge,hex,tint*.94);
  g.tri(base,ridge,r,hex,tint);g.tri(ridge,tip,r,hex,tint);
}
const greens=[0x486532,0x55773a,0x648344,0x3f6133,0x72904a,0x3e5733];
function leafCluster(g:Builder,center:XYZ,r:number,h:number,count:number,kind:TreeSpecies,rng:()=>number,near:boolean){
  if(!near){
    // Small irregular closed crown masses preserve silhouette without hundreds of leaves.
    const n=7,phase=rng()*TAU,upper:XYZ[]=[],lower:XYZ[]=[];
    for(let i=0;i<n;i++){
      const a=phase+i*TAU/n,w=r*(.74+.22*rng());
      upper.push(add(center,radial(a,w*.83,h*(.15+.23*rng()))));
      lower.push(add(center,radial(a,w,-h*(.14+.23*rng()))));
    }
    const top=add(center,[0,h*.62,0]),bottom=add(center,[0,-h*.54,0]);
    for(let i=0;i<n;i++){
      const j=(i+1)%n,c=greens[(i+Math.floor(rng()*greens.length))%greens.length];
      g.tri(top,upper[j],upper[i],c);g.quad(upper[i],upper[j],lower[j],lower[i],c,.87);
      g.tri(bottom,lower[i],lower[j],c,.78);
    }
    return;
  }
  for(let i=0;i<count;i++){
    const a=rng()*TAU,dist=Math.sqrt(rng())*r,dy=(rng()-.5)*h*Math.sqrt(Math.max(0,1-dist*dist/(r*r)));
    const origin=add(center,radial(a,dist,dy));
    const direction=a+(rng()-.5)*3, length=(kind==='kamboja'?.14:.085)*(.72+.68*rng());
    const tip=add(origin,radial(direction,length,(rng()-.5)*length*.68));
    const c=greens[Math.floor(rng()*greens.length)];
    blade(g,origin,tip,length*(kind==='kamboja'?.24:.39),c,.22,.86+.25*rng());
  }
}
function broadTree(species:'angsana'|'kamboja',near:boolean){
  const trunk=new Builder(),leaves=new Builder(),rng=randomFor(species==='angsana'?781:411);
  const broad=species==='angsana',bark=broad?0x756652:0x867d6a;
  const baseRadius=broad?.10:.09, forkHeight=broad?.48:.39;
  const root:XYZ=[0,-.006,0],bend:XYZ=[.018,.18,-.01],fork:XYZ=[-.032,forkHeight,.023];
  tube(trunk,root,bend,baseRadius,baseRadius*.73,near?10:6,bark);
  tube(trunk,bend,fork,baseRadius*.73,baseRadius*.46,near?10:6,bark);
  if(broad)for(let i=0;i<6;i++){
    const a=i*TAU/6+.2;
    tube(trunk,radial(a,.15,.002),radial(a,.048,.12),.022,.037,near?6:4,bark);
  }
  const limbCount=broad?7:5;
  for(let i=0;i<limbCount;i++){
    const a=i*2.399963+(rng()-.5)*.36;
    const knee=radial(a,broad?.32:.31,forkHeight+.09+rng()*.12);
    const end=radial(a,broad?.60:.58,.68+rng()*.12);
    const r=baseRadius*(.36+.16*rng());
    tube(trunk,fork,knee,r,r*.73,near?7:5,bark);
    tube(trunk,knee,end,r*.73,r*.29,near?7:5,bark);
    const twigs=broad?3:2;
    for(let j=0;j<twigs;j++){
      const angle=a+(j-(twigs-1)/2)*.48+(rng()-.5)*.32;
      const tip=radial(angle,(broad?.69:.71)+rng()*.105,.81+rng()*.12);
      tube(trunk,end,tip,r*.28,r*.075,near?5:4,bark);
      const center=add(tip,[0,-.015,0]);
      leafCluster(leaves,center,broad?.225:.17,broad?.20:.105,broad?64:45,species,randomFor(200+i*67+j*13),near);
      if(broad)leafCluster(leaves,mix(end,tip,.45),.20,.16,48,species,randomFor(390+i*79+j*17),near);
    }
  }
  const upright:XYZ=[.07,.89,-.08];
  tube(trunk,fork,upright,baseRadius*.42,baseRadius*.10,near?7:5,bark);
  leafCluster(leaves,upright,broad?.30:.20,broad?.19:.13,broad?100:55,species,randomFor(931),near);
  return {trunk:trunk.finish(),foliage:leaves.finish()};
}
function palmTree(near:boolean){
  const trunk=new Builder(),leaves=new Builder(),rng=randomFor(1289);
  const rootCenters:XYZ[]=[[0,0,0],[.13,0,.06],[-.105,0,-.105]];
  for(let i=0;i<rootCenters.length;i++){
    const base=rootCenters[i],height=[.93,.77,.62][i],lean=[.055,-.03,.08][i];
    const middle=add(base,[lean*.42,height*.5,-lean*.22]),crown=add(base,[lean,height,-lean*.42]);
    const bark=0x93846e,radius=i===0?.045:.036;
    tube(trunk,base,middle,radius*1.08,radius,near?9:6,bark);
    tube(trunk,middle,crown,radius,radius*.72,near?9:6,bark);
    if(near)for(let j=1;j<12;j++){
      const k=j/13,p=k<.5?mix(base,middle,k*2):mix(middle,crown,(k-.5)*2);
      tube(trunk,p,add(p,[.001,.006,0]),radius*1.05,radius*1.01,7,0x6e6656);
    }
    tube(trunk,add(crown,[0,-.065,0]),add(crown,[0,.025,0]),radius*.96,radius*.78,near?7:5,0x627743);
    for(let f=0;f<7;f++){
      const a=f*TAU/7+i*.88+(rng()-.5)*.16,len=(.53+.22*rng())*(i===0?1:.83);
      const point=(t:number):XYZ=>add(crown,radial(a,len*t,Math.sin(t*Math.PI)*.12-.26*t*t));
      const count=near?11:4;
      let last=point(0);
      for(let j=1;j<=count;j++){
        const t=j/count,p=point(t),w=.12*Math.sin(Math.PI*t*.91)*(1-.32*t);
        if(near){
          tube(leaves,last,p,.004*(1-.65*t),.003*(1-.7*t),4,0x778a49);
          for(const sign of [-1,1]){
            const tip=add(p,radial(a+sign*(.92+.16*Math.sin(j*3+f*2+i)*.5+.08),w*1.25,-.035-.035*t));
            blade(leaves,p,tip,.016*(1-.64*t),greens[(j+i+f)%greens.length],.25,.95);
          }
        }else{
          for(const sign of [-1,1]){
            const tip=add(p,radial(a+sign*.97,w*1.25,-.046));
            blade(leaves,last,tip,.034*(1-.45*t),greens[(f+j)%greens.length],.2,.95);
          }
        }
        last=p;
      }
    }
  }
  return {trunk:trunk.finish(),foliage:leaves.finish()};
}
type GeometryPair={trunk:T.BufferGeometry;foliage:T.BufferGeometry};
type Batch={near:T.Group;far:T.Group;center:T.Vector3;radius:number;nearActive:boolean};
export function setupEstateTrees(root:T.Group,sites:readonly PlantSite[]):EstateGreenLayer{
  const group=new T.Group();group.name='estate-trees';root.add(group);
  const trunkMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.95});
  const foliageMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.88,side:T.DoubleSide});
  const windAmplitude=.024,windController=createGreenWind(foliageMat,windAmplitude,.92);
  const cache=new Map<string,GeometryPair>(),sectors=new Map<string,PlantSite[]>(),batches:Batch[]=[];
  function geometry(species:TreeSpecies,near:boolean){
    const key=species+':'+near;let pair=cache.get(key);
    if(!pair){
      pair=species==='areca'?palmTree(near):broadTree(species,near);
      cache.set(key,pair);
    }
    return pair;
  }
  for(const site of sites)if(treeSpecies(site.species)){
    const list=sectors.get(site.sector)||[];list.push(site);sectors.set(site.sector,list);
  }
  const dummy=new T.Object3D(),tint=new T.Color();
  for(const [name,list] of sectors){
    const near=new T.Group(),far=new T.Group();
    near.name='trees.near.'+name;far.name='trees.far.'+name;group.add(near,far);far.visible=false;
    const center=new T.Vector3();
    for(const p of list)center.add(new T.Vector3(...p.position));
    center.multiplyScalar(1/list.length);
    let radius=0;
    for(const p of list)radius=Math.max(radius,Math.hypot(p.position[0]-center.x,p.position[2]-center.z)+p.radius);
    for(const species of ['angsana','kamboja','areca'] as const){
      const plants=list.filter(p=>p.species===species);if(!plants.length)continue;
      for(const isNear of [true,false]){
        const pair=geometry(species,isNear),parent=isNear?near:far;
        for(const role of ['trunk','foliage'] as const){
          const mesh=new T.InstancedMesh(pair[role],role==='trunk'?trunkMat:foliageMat,plants.length);
          mesh.name=species+'.'+role;mesh.receiveShadow=true;mesh.castShadow=isNear;
          mesh.raycast=()=>{};
          for(let i=0;i<plants.length;i++){
            const p=plants[i],rng=randomFor(p.seed);
            const stretch=.84+.14*rng();
            dummy.position.set(...p.position);dummy.rotation.set(0,p.rotation,0);
            dummy.scale.set(p.radius,p.height,p.radius*stretch);dummy.updateMatrix();
            mesh.setMatrixAt(i,dummy.matrix);
            const value=.89+.12*rng();
            tint.setRGB(value,role==='foliage'?value*(.97+.07*rng()):value,value*(.93+.06*rng()));
            mesh.setColorAt(i,tint);
          }
          mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
          mesh.computeBoundingSphere();
          if(role==='foliage'&&mesh.boundingSphere)mesh.boundingSphere.radius+=Math.max(...plants.map(p=>Math.max(p.radius,p.height)))*windAmplitude*2;
          parent.add(mesh);
        }
      }
    }
    batches.push({near,far,center,radius,nearActive:true});
  }
  let lastQuality:Quality|undefined;
  return {
    update(camera:T.Camera,quality:Quality,time:number,wind:number,lodDistance?:GreenLodOverride){
      windController.update(time,wind);
      const distance=resolveGreenLod(quality,lodDistance);
      for(const batch of batches){
        const threshold=distance+batch.radius+(batch.nearActive?4:0);
        const dx=camera.position.x-batch.center.x,dz=camera.position.z-batch.center.z;
        const active=dx*dx+dz*dz<=threshold*threshold;
        if(active!==batch.nearActive){batch.nearActive=active;batch.near.visible=active;batch.far.visible=!active;}
        if(lastQuality!==quality){
          const cast=quality==='high'||quality==='ultra';
          for(const mesh of batch.near.children)mesh.castShadow=cast;
        }
      }
      lastQuality=quality;
    },
    dispose(){
      group.traverse(object=>{if(object instanceof T.InstancedMesh)object.dispose();});
      for(const pair of cache.values()){pair.trunk.dispose();pair.foliage.dispose();}
      trunkMat.dispose();foliageMat.dispose();root.remove(group);
    },
  };
}
