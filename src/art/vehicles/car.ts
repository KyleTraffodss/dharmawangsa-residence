import * as THREE from 'three';
import type { VehicleState } from '../../game/types.ts';

/** Original compact crossover. SI units, origin at road contact, local -Z forward. */
export function makeCarModel(){
  const group=new THREE.Group(), shell=new THREE.Group();
  const meshes:THREE.BufferGeometry[]=[], mats:THREE.Material[]=[];
  group.add(shell);
  const material=(color:number,roughness=.52,metalness=0,options:THREE.MeshStandardMaterialParameters={})=>{
    const m=new THREE.MeshStandardMaterial({color,roughness,metalness,...options}); mats.push(m); return m;
  };
  const paint=material(0x465964,.36,.55), trim=material(0x202327,.82,.04), glass=material(0x547388,.22,.08,{transparent:true,opacity:.48,depthWrite:false});
  const rim=material(0xa0a5aa,.32,.72), rubber=material(0x161819,.94), interior=material(0x34333b,.84), seat=material(0x797066,.92);
  const headlamp=material(0xe8eff4,.25,.1,{emissive:0xa3c5dc,emissiveIntensity:.35}), tail=material(0xa81e21,.37,.06,{emissive:0x670c12,emissiveIntensity:.3});
  const skin=material(0xae8066,.88), shirt=material(0x485b79,.88);
  const unitBox=new THREE.BoxGeometry(1,1,1), wheelGeo=new THREE.CylinderGeometry(.335,.335,.205,18,1), rimGeo=new THREE.CylinderGeometry(.217,.217,.018,18,1);
  const sphere=new THREE.SphereGeometry(1,10,7); meshes.push(unitBox,wheelGeo,rimGeo,sphere);
  const attach=(parent:THREE.Object3D,geom:THREE.BufferGeometry,mat:THREE.Material,x:number,y:number,z:number)=>{
    const mesh=new THREE.Mesh(geom,mat); mesh.position.set(x,y,z); parent.add(mesh);return mesh;
  };
  const box=(parent:THREE.Object3D,mat:THREE.Material,p:[number,number,number],s:[number,number,number])=>{
    const mesh=attach(parent,unitBox,mat,...p);mesh.scale.set(...s);return mesh;
  };
  const oval=(parent:THREE.Object3D,mat:THREE.Material,p:[number,number,number],s:[number,number,number])=>{
    const mesh=attach(parent,sphere,mat,...p);mesh.scale.set(...s);return mesh;
  };
  // A continuous cross-section loft, rather than stacked cuboids for the bodywork.
  const sections=[
    [-2.075,.68,.48, .86],[-1.94,.83,.43,.93],[-1.55,.90,.36,1.02],[-.65,.91,.38,1.08],
    [.65,.91,.38,1.08],[1.50,.89,.36,1.03],[1.91,.78,.43,.95],[2.075,.61,.49,.85]
  ];
  const vertices:number[]=[],indices:number[]=[];
  for(const [z,w,b,t] of sections){
    for(const [x,y] of [[-.76*w,b],[-.96*w,b+.12],[-w,t-.13],[-.84*w,t],[.84*w,t],[w,t-.13],[.96*w,b+.12],[.76*w,b]])vertices.push(x,y,z);
  }
  for(let i=0;i<sections.length-1;i++)for(let j=0;j<8;j++){
    const a=i*8+j,b=i*8+(j+1)%8,c=b+8,d=a+8;indices.push(a,b,d,b,c,d);
  }
  // End caps are included to avoid open front/rear geometry.
  for(let j=1;j<7;j++)indices.push(0,j+1,j);
  const last=(sections.length-1)*8;for(let j=1;j<7;j++)indices.push(last,last+j,last+j+1);
  const hull=new THREE.BufferGeometry();hull.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));hull.setIndex(indices);hull.computeVertexNormals();
  // Loft profile orientation is clockwise viewed from forward, so render both sides for caps.
  paint.side=THREE.DoubleSide;meshes.push(hull);attach(shell,hull,paint,0,0,0);
  // Cabin tapered roof, windscreen and separate side window panels.
  const pane=(a:number[],b:number[],c:number[],d:number[],mat:THREE.Material)=>{
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([...a,...b,...c,...d],3));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();meshes.push(g);attach(shell,g,mat,0,0,0);
  };
  glass.side=THREE.DoubleSide;trim.side=THREE.DoubleSide;interior.side=THREE.DoubleSide;
  pane([-.72,1.05,-.87],[.72,1.05,-.87],[.61,1.48,-.38],[-.61,1.48,-.38],glass);
  pane([-.70,1.05,1.53],[.70,1.05,1.53],[.60,1.48,1.06],[-.60,1.48,1.06],glass);
  for(const side of [-1,1]){
    const s=side;
    pane([s*.72,1.05,-.87],[s*.72,1.05,.18],[s*.61,1.48,.18],[s*.61,1.48,-.38],glass);
    pane([s*.72,1.05,.22],[s*.70,1.05,1.53],[s*.60,1.48,1.06],[s*.61,1.48,.22],glass);
    for(const [lo,hi] of [[[-.87,1.05],[-.38,1.48]],[[.20,1.05],[.20,1.48]],[[1.53,1.05],[1.06,1.48]]]){
      const bar=box(shell,trim,[s*.665,(lo[1]+hi[1])/2,(lo[0]+hi[0])/2],[.062,Math.hypot(hi[0]-lo[0],hi[1]-lo[1]),.065]);
      bar.rotation.x=Math.atan2(hi[0]-lo[0],hi[1]-lo[1]);
    }
    box(shell,trim,[s*.74,1.055,.31],[.035,.055,2.30]);
    box(shell,paint,[s*.855,1.075,-.62],[.13,.09,.23]);
    box(shell,rim,[s*.875,1.075,-.50],[.095,.055,.025]);
    for(const z of [-.21,.95]) box(shell,trim,[s*.916,.965,z],[.022,.035,.16]);
  }
  box(shell,paint,[0,1.487,.34],[1.24,.07,1.51]);
  box(shell,interior,[0,1.075,-.70],[1.30,.12,.28]);
  for(const x of [-.35,.35]){
    for(const z of [.07,1.04]){
      box(shell,seat,[x,1.06,z],[.43,.12,.39]);
      const back=box(shell,seat,[x,1.22,z+.18],[.43,.32,.095]);back.rotation.x=.13;
      box(shell,seat,[x,1.39,z+.18],[.22,.11,.12]);
    }
  }
  const driver=new THREE.Group();shell.add(driver);
  oval(driver,shirt,[.35,1.18,-.025],[.17,.19,.12]);
  oval(driver,skin,[.35,1.38,-.075],[.095,.12,.095]);
  for(const x of [.26,.44]) oval(driver,shirt,[x,1.15,-.24],[.045,.045,.16]);
  // Distinct lamps, front intake and lower valances.
  box(shell,trim,[0,.58,-2.02],[1.31,.19,.12]);
  box(shell,trim,[0,.58,2.02],[1.33,.19,.12]);
  for(const s of [-1,1]){
    const f=box(shell,headlamp,[s*.61,.85,-1.985],[.38,.10,.17]);f.rotation.y=s*.21;
    const t=box(shell,tail,[s*.62,.85,1.972],[.28,.11,.15]);t.rotation.y=-s*.18;
  }
  // A limited-detail inset grille and rear reflector, optional at long range.
  const detail=new THREE.Group();shell.add(detail);
  for(let i=0;i<4;i++)box(detail,trim,[0,.726+i*.034,-2.045],[.63,.015,.025]);
  box(detail,rim,[0,.65,2.084],[.29,.09,.018]);
  const wheels:{steer:THREE.Group;spin:THREE.Group;front:boolean}[]=[];
  for(const front of [true,false])for(const s of [-1,1]){
    const steer=new THREE.Group(),spin=new THREE.Group();
    steer.position.set(s*.795,.335,front?-1.29:1.29);group.add(steer);steer.add(spin);
    const tire=attach(spin,wheelGeo,rubber,0,0,0);tire.rotation.z=Math.PI/2;
    const disc=attach(spin,rimGeo,rim,s*.106,0,0);disc.rotation.z=Math.PI/2;
    // Recessed hub, shared sphere, no extra high-poly brake detail.
    oval(spin,trim,[s*.119,0,0],[.018,.075,.075]);
    wheels.push({steer,spin,front});
  }
  return {group,detail,
    update(state:VehicleState){
      group.position.set(...state.position);group.rotation.y=state.yaw;
      shell.position.y=THREE.MathUtils.clamp(state.suspension,-.06,.06);
      for(const w of wheels){w.steer.rotation.y=w.front?state.steering:0;w.spin.rotation.x=state.wheelRotation;}
      driver.visible=state.occupied;
    },
    dispose(){group.removeFromParent();for(const g of meshes)g.dispose();for(const m of mats)m.dispose();}
  };
}
