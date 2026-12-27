import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { VehicleState } from '../../game/types.ts';

export function makeMotorModel(){
  // Metres; origin at road surface, forward -Z. Compact 0.68 x 1.90 scooter.
  const group=new T.Group(), lean=new T.Group(), chassis=new T.Group();
  group.name='estate-motor';group.add(lean);lean.add(chassis);
  const geos=new Set<T.BufferGeometry>(), mats=new Set<T.Material>();
  function mat(color:string,roughness=.72,metalness=0,emissive?:string){
    const m=new T.MeshStandardMaterial({color,roughness,metalness,emissive:emissive??'#000000',emissiveIntensity:emissive ? .5 : 0});
    mats.add(m);return m;
  }
  const paint=mat('#384c4b',.29,.35), trim=mat('#1e2325',.53,.08), rubber=mat('#151719',.97),
    alloy=mat('#a3adb0',.37,.8), darkMetal=mat('#43494b',.48,.65), seat=mat('#302d2c',.88),
    lamp=mat('#f0e4ce',.24,.1,'#e4d7ba'), tail=mat('#a72722',.33,.08,'#6f0e0b'),
    mirror=mat('#c1c5c7',.16,.82), visor=mat('#333d41',.22,.25),
    jacket=mat('#454b51',.87), pants=mat('#252c31',.94), helmet=mat('#d8d7cd',.37),
    gloves=mat('#222425',.82);
  function mesh(parent:T.Object3D,g:T.BufferGeometry,m:T.Material,p:[number,number,number]){
    geos.add(g);const a=new T.Mesh(g,m);a.position.fromArray(p);a.castShadow=false;a.receiveShadow=true;parent.add(a);return a;
  }
  function box(parent:T.Object3D,m:T.Material,p:[number,number,number],size:[number,number,number],r=.025){
    return mesh(parent,new RoundedBoxGeometry(...size,2,Math.min(r,...size.map(v=>v*.2))),m,p);
  }
  function rod(parent:T.Object3D,m:T.Material,a:[number,number,number],b:[number,number,number],radius:number){
    const av=new T.Vector3(...a),bv=new T.Vector3(...b), v=bv.clone().sub(av);
    const p=av.addScaledVector(v,.5);
    const x=mesh(parent,new T.CylinderGeometry(radius,radius,v.length(),8),m,[p.x,p.y,p.z]);
    x.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());return x;
  }
  function wheel(parent:T.Object3D,z:number){
    const spin=new T.Group();spin.position.set(0,.285,z);parent.add(spin);
    const tire=mesh(spin,new T.TorusGeometry(.225,.059,8,22),rubber,[0,0,0]);tire.rotation.y=Math.PI/2;
    const rim=mesh(spin,new T.CylinderGeometry(.173,.173,.102,18),darkMetal,[0,0,0]);rim.rotation.z=Math.PI/2;
    const axle=mesh(spin,new T.CylinderGeometry(.07,.07,.152,12),alloy,[0,0,0]);axle.rotation.z=Math.PI/2;
    const disc=mesh(spin,new T.CylinderGeometry(.103,.103,.012,14),alloy,[.065,0,0]);disc.rotation.z=Math.PI/2;
    // Visible contrasting spoke blocks ensure wheel rotation is discernible.
    for(let i=0;i<5;i++){
      const angle=i*2*Math.PI/5;
      const s=mesh(spin,new T.BoxGeometry(.028,.115,.026),alloy,[-.057,Math.cos(angle)*.105,Math.sin(angle)*.105]);
      s.rotation.x=angle;
    }
    return spin;
  }
  const rearSpin=wheel(lean,.62);
  const fork=new T.Group();fork.position.set(0,.285,-.64);lean.add(fork);
  const frontSpin=wheel(fork,0);frontSpin.position.y=0;
  // Steering pivot encloses front wheel, lower fork and fender. Local origin is axle.
  for(const x of [-.091,.091])rod(fork,alloy,[x,.01,0],[x,.49,.155],.026);
  box(fork,paint,[0,.278,.005],[.17,.08,.43],.035);
  box(chassis,trim,[0,.46,.02],[.35,.19,.67],.065);
  box(chassis,paint,[0,.58,.49],[.43,.38,.62],.11);
  box(chassis,trim,[0,.38,.51],[.36,.17,.55],.05);
  box(chassis,seat,[0,.82,.28],[.38,.12,.67],.065);
  box(chassis,paint,[0,.75,-.42],[.40,.5,.34],.075);
  box(chassis,trim,[0,.71,-.55],[.35,.39,.19],.045);
  box(chassis,lamp,[0,.86,-.655],[.29,.12,.045],.018);
  box(chassis,tail,[0,.73,.806],[.32,.09,.042],.018);
  box(chassis,trim,[0,.48,.86],[.19,.17,.06],.018);
  box(chassis,alloy,[.22,.35,.53],[.093,.08,.42],.028);
  for(const x of [-.175,.175])box(chassis,trim,[x,.40,-.12],[.13,.041,.50]);
  const handle=new T.Group();handle.position.set(0,1.06,-.42);chassis.add(handle);
  rod(handle,darkMetal,[-.29,0,.03],[.29,0,.03],.019);
  for(const x of [-.235,.235]){
    box(handle,rubber,[x,0,.03],[.11,.047,.044],.012);
    rod(handle,darkMetal,[x,0,.03],[Math.sign(x)*.27,.15,.01],.011);
    box(handle,mirror,[Math.sign(x)*.27,.17,.01],[.13,.075,.028],.016);
    box(handle,alloy,[x,.013,-.045],[.12,.019,.018],.005);
  }
  box(handle,visor,[0,.035,.017],[.21,.065,.13],.018);
  const rider=new T.Group();chassis.add(rider);
  // Seated hips, feet on footboard, shoulders angled toward the handles.
  box(rider,pants,[0,.93,.258],[.30,.22,.25],.045);
  const torso=box(rider,jacket,[0,1.182,.17],[.36,.39,.22],.075);torso.rotation.x=.20;
  rod(rider,jacket,[0,1.34,.11],[0,1.45,.08],.074);
  const head=mesh(rider,new T.SphereGeometry(.145,12,9),helmet,[0,1.55,.045]);head.scale.set(.90,1.05,1);
  box(rider,visor,[0,1.56,-.083],[.218,.105,.049],.033);
  for(const x of [-.14,.14]){
    const side=Math.sign(x);
    rod(rider,pants,[x,.96,.22],[side*.17,.68,-.075],.077);
    rod(rider,pants,[side*.17,.68,-.075],[side*.17,.45,-.12],.067);
    box(rider,gloves,[side*.17,.46,-.178],[.126,.087,.20],.027);
    rod(rider,jacket,[side*.18,1.30,.13],[side*.24,1.145,-.15],.063);
    rod(rider,jacket,[side*.24,1.145,-.15],[side*.24,1.065,-.39],.053);
    box(rider,gloves,[side*.24,1.062,-.39],[.098,.075,.088],.022);
  }
  rider.visible=false;
  function update(state:VehicleState){
    group.position.fromArray(state.position);group.rotation.y=state.yaw;
    lean.rotation.z=T.MathUtils.clamp(-state.steering*Math.min(1,Math.abs(state.speed)/5)*.6,-.32,.32);
    chassis.position.y=T.MathUtils.clamp(state.suspension,-.055,.055);
    fork.rotation.y=state.steering;handle.rotation.y=state.steering;
    rearSpin.rotation.x=state.wheelRotation;frontSpin.rotation.x=state.wheelRotation;
    rider.visible=state.occupied;
  }
  function dispose(){group.removeFromParent();geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());}
  return {group,update,dispose};
}
