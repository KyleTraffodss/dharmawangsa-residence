import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { VehicleState } from '../../game/types.ts';

type P=[number,number,number];
/** Brand-free premium city scooter, 1.90m long, wheelbase 1.28m. */
export function makeMotorModel(){
  const group=new T.Group(), lean=new T.Group(), chassis=new T.Group();
  group.name='estate-motor';group.add(lean);lean.add(chassis);
  const geos=new Set<T.BufferGeometry>(), mats=new Set<T.Material>();
  function mat(color:string,roughness=.72,metalness=0,emissive?:string){
    const m=new T.MeshStandardMaterial({color,roughness,metalness,emissive:emissive??'#000000',emissiveIntensity:emissive ? .5 : 0});
    mats.add(m);return m;
  }
  const paint=mat('#526760',.28,.51), trim=mat('#1e2325',.58,.08), rubber=mat('#151719',.97),
    alloy=mat('#acb3b4',.29,.8), darkMetal=mat('#43494b',.48,.65), seat=mat('#39312e',.88),
    lamp=mat('#e2f3f3',.25,.18,'#d9e7db'), tail=mat('#a72722',.33,.08,'#6f0e0b'),
    mirror=mat('#c1c5c7',.16,.82), visor=mat('#253a40',.24,.22),
    jacket=mat('#454b51',.87), pants=mat('#252c31',.94), helmet=mat('#d8d7cd',.37),
    gloves=mat('#222425',.82), seam=mat('#827160',.9);
  const boxGeo=new RoundedBoxGeometry(1,1,1,1,.13), cylGeo=new T.CylinderGeometry(1,1,1,10), sphere=new T.SphereGeometry(1,12,9);
  function mesh(parent:T.Object3D,g:T.BufferGeometry,m:T.Material,p:P){
    geos.add(g);const a=new T.Mesh(g,m);a.position.fromArray(p);a.castShadow=false;a.receiveShadow=true;parent.add(a);return a;
  }
  function box(parent:T.Object3D,m:T.Material,p:P,size:P){
    const a=mesh(parent,boxGeo,m,p);a.scale.set(...size);return a;
  }
  function oval(parent:T.Object3D,m:T.Material,p:P,size:P){
    const a=mesh(parent,sphere,m,p);a.scale.set(...size);return a;
  }
  function rod(parent:T.Object3D,m:T.Material,a:P,b:P,radius:number){
    const av=new T.Vector3(...a),bv=new T.Vector3(...b),v=bv.clone().sub(av),p=av.addScaledVector(v,.5);
    const x=mesh(parent,cylGeo,m,[p.x,p.y,p.z]);x.scale.set(radius,v.length(),radius);
    x.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());return x;
  }
  // Swept rounded cross sections, with small tapered ends and no unsupported
  // rectangular slabs. Body profile is authored in local X/Y/Z.
  function loft(parent:T.Object3D,m:T.Material,sections:[number,number,number,number][]){
    const v:number[]=[],idx:number[]=[],n=12;
    for(const [z,w,b,t] of sections){
      for(let j=0;j<n;j++){const a=j*2*Math.PI/n;v.push(Math.cos(a)*w,(b+t)/2+Math.sin(a)*(t-b)/2,z);}
    }
    for(let i=0;i<sections.length-1;i++)for(let j=0;j<n;j++){
      const a=i*n+j,b=i*n+(j+1)%n,c=b+n,d=a+n;idx.push(a,b,d,b,c,d);
    }
    for(let j=1;j<n-1;j++)idx.push(0,j+1,j);
    const k=(sections.length-1)*n;for(let j=1;j<n-1;j++)idx.push(k,k+j,k+j+1);
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals();
    return mesh(parent,g,m,[0,0,0]);
  }
  const tireGeo=new T.TorusGeometry(.231,.059,8,24),rimGeo=new T.CylinderGeometry(.18,.18,.07,16),discGeo=new T.CylinderGeometry(.119,.119,.012,16);
  function wheel(parent:T.Object3D,z:number){
    const spin=new T.Group();spin.position.set(0,.29,z);parent.add(spin);
    const tire=mesh(spin,tireGeo,rubber,[0,0,0]);tire.rotation.y=Math.PI/2;tire.scale.z=1.05;
    const rim=mesh(spin,rimGeo,darkMetal,[0,0,0]);rim.rotation.z=Math.PI/2;
    mesh(spin,discGeo,alloy,[.052,0,0]).rotation.z=Math.PI/2;
    for(const sign of [-1,1]){
      const axle=mesh(spin,cylGeo,alloy,[sign*.068,0,0]);axle.scale.set(.055,.022,.055);axle.rotation.z=Math.PI/2;
      for(let i=0;i<5;i++){
        const angle=i*2*Math.PI/5;
        const spoke=box(spin,alloy,[sign*.045,Math.cos(angle)*.113,Math.sin(angle)*.113],[.015,.14,.026]);spoke.rotation.x=angle;
      }
    }
    return spin;
  }
  const rearSpin=wheel(lean,.64);rearSpin.name='motor-rear-spin';
  // Logical steering assembly: axle, fork tubes, mudguard, bar and mirrors
  // all rotate together about one common pivot fixed to the steering neck.
  const fork=new T.Group();fork.name='motor-front-steer';fork.position.set(0,.29,-.64);lean.add(fork);
  const frontSpin=wheel(fork,0);frontSpin.name='motor-front-spin';frontSpin.position.y=0;
  for(const x of [-.091,.091]){
    rod(fork,alloy,[x,.01,0],[x,.40,.102],.023);
    rod(fork,darkMetal,[x,.28,.075],[x,.61,.193],.029);
  }
  loft(fork,paint,[[-.24,.072,.15,.21],[-.14,.092,.232,.283],[0,.103,.264,.323],[.16,.087,.23,.277],[.24,.043,.12,.19]]);
  rod(fork,darkMetal,[0,.42,.105],[0,.77,.205],.064);
  const handle=new T.Group();handle.position.set(0,.77,.205);fork.add(handle);
  rod(handle,darkMetal,[-.29,0,.02],[.29,0,.02],.02);
  box(handle,trim,[0,-.002,.015],[.25,.11,.165]);
  const instruments=box(handle,visor,[0,.063,.018],[.19,.018,.11]);instruments.rotation.x=-.20;
  for(const x of [-.235,.235]){
    box(handle,rubber,[x,0,.02],[.112,.044,.043]);
    rod(handle,darkMetal,[x,0,.02],[Math.sign(x)*.274,.145,.005],.012);
    box(handle,paint,[Math.sign(x)*.278,.166,.006],[.123,.078,.038]);
    box(handle,mirror,[Math.sign(x)*.278,.166,.028],[.107,.061,.012]);
    box(handle,alloy,[x,.005,-.033],[.096,.018,.016]);
  }
  // Low centre step-through frame and broad rear quarter. Rear wheel remains
  // under the fender, not inside the fairing.
  loft(chassis,trim,[[-.38,.1,.35,.54],[-.18,.176,.33,.53],[.12,.19,.33,.52],[.43,.175,.35,.56],[.59,.125,.39,.55]]);
  loft(chassis,paint,[[.05,.14,.53,.73],[.27,.221,.48,.79],[.54,.219,.50,.78],[.73,.197,.56,.765],[.85,.131,.60,.729],[.89,.06,.625,.68]]);
  loft(chassis,seat,[[-.03,.127,.735,.80],[.13,.189,.733,.851],[.37,.19,.745,.865],[.62,.176,.755,.864],[.76,.105,.75,.827]]);
  for(const s of [-1,1]){
    rod(chassis,seam,[s*.168,.823,.18],[s*.157,.844,.58],.007);
    box(chassis,trim,[s*.168,.408,-.067],[.127,.043,.42]);
    rod(chassis,alloy,[s*.139,.758,.53],[s*.131,.824,.77],.024);
    box(chassis,darkMetal,[s*.193,.61,.53],[.014,.045,.26]);
  }
  // Front fairing follows the rake of the fork. Four rounded sweeps connect
  // lower apron, knee shield, angular LED housings and the tiny wind deflector.
  loft(chassis,paint,[[-.755,.073,.65,.87],[-.70,.163,.55,.95],[-.58,.211,.455,1.0],[-.43,.206,.43,1.01],[-.28,.154,.47,.94],[-.13,.092,.52,.82]]);
  loft(chassis,trim,[[-.671,.055,.56,.66],[-.53,.153,.42,.67],[-.37,.141,.42,.63],[-.24,.075,.445,.54]]);
  const frontLens=box(chassis,trim,[0,.866,-.716],[.307,.112,.057]);frontLens.rotation.x=.10;
  for(const s of [-1,1]){
    const led=box(chassis,lamp,[s*.075,.87,-.749],[.13,.042,.016]);led.rotation.z=s*.12;
    box(chassis,lamp,[s*.162,.814,-.682],[.039,.05,.017]).rotation.y=s*.38;
  }
  const glass=box(chassis,visor,[0,1.034,-.527],[.23,.122,.033]);glass.rotation.x=-.29;
  box(chassis,trim,[0,.684,.868],[.27,.077,.046]);
  for(const s of [-1,1])box(chassis,tail,[s*.066,.691,.895],[.118,.043,.017]).rotation.z=s*.15;
  box(chassis,trim,[0,.48,.885],[.17,.13,.06]);
  box(chassis,mirror,[0,.48,.92],[.15,.095,.012]);
  box(chassis,darkMetal,[.20,.352,.52],[.09,.09,.43]);
  box(chassis,alloy,[.245,.352,.52],[.017,.058,.32]);
  rod(chassis,darkMetal,[.13,.53,.44],[.15,.29,.64],.024);
  rod(chassis,alloy,[-.13,.52,.44],[-.15,.29,.64],.021);
  // Rider is fitted to the real seat and footrests, with helmet and shoulders.
  const rider=new T.Group();rider.name='motor-rider';chassis.add(rider);
  box(rider,pants,[0,.92,.255],[.29,.18,.25]);
  const torso=box(rider,jacket,[0,1.16,.168],[.35,.385,.23]);torso.rotation.x=.22;
  rod(rider,jacket,[0,1.31,.09],[0,1.413,.065],.065);
  oval(rider,helmet,[0,1.52,.018],[.13,.145,.14]);
  box(rider,visor,[0,1.53,-.112],[.215,.103,.033]);
  for(const x of [-.14,.14]){
    const side=Math.sign(x);
    rod(rider,pants,[x,.94,.22],[side*.17,.68,-.075],.07);
    rod(rider,pants,[side*.17,.68,-.075],[side*.17,.45,-.12],.061);
    box(rider,gloves,[side*.17,.46,-.178],[.115,.077,.20]);
    rod(rider,jacket,[side*.171,1.28,.12],[side*.235,1.13,-.17],.05);
    rod(rider,jacket,[side*.235,1.13,-.17],[side*.235,1.062,-.405],.045);
    box(rider,gloves,[side*.235,1.062,-.405],[.083,.065,.077]);
  }
  rider.visible=false;
  function update(state:VehicleState){
    group.position.fromArray(state.position);group.rotation.y=state.yaw;
    lean.rotation.z=T.MathUtils.clamp(-state.steering*Math.min(1,Math.abs(state.speed)/5)*.6,-.32,.32);
    chassis.position.y=T.MathUtils.clamp(state.suspension,-.035,.035);
    fork.rotation.y=-state.steering;
    rearSpin.rotation.x=-state.wheelRotation;frontSpin.rotation.x=-state.wheelRotation;
    rider.visible=state.occupied;
  }
  function dispose(){group.removeFromParent();geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());}
  return {group,update,dispose};
}
