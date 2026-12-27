import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { VehicleState } from '../../game/types.ts';

type P=[number,number,number];
type Section=[number,number,number,number];
/** One coherent, brand-free compact luxury crossover, shared by every drivable car.
 * SI units, local -Z forward, footprint 1.82 x 4.15m, wheelbase 2.55m. */
export function makeCarModel(){
  const group=new THREE.Group(), shell=new THREE.Group();
  group.name='estate-car';group.add(shell);
  const meshes:THREE.BufferGeometry[]=[], mats:THREE.Material[]=[];
  function material(color:number,roughness=.52,metalness=0,options:THREE.MeshStandardMaterialParameters={}){
    const m=new THREE.MeshStandardMaterial({color,roughness,metalness,...options});mats.push(m);return m;
  }
  const paint=material(0x696f66,.29,.58), trim=material(0x252728,.62,.13), black=material(0x111415,.86),
    glass=material(0x728d97,.18,.14,{transparent:true,opacity:.32,depthWrite:false,side:THREE.DoubleSide}),
    rim=material(0xb3b9b9,.27,.7), rubber=material(0x171818,.91),
    interior=material(0x27282a,.84), seat=material(0x88634b,.83), stitch=material(0xb08b6d,.9),
    screen=material(0x243c43,.35,.12,{emissive:0x203536,emissiveIntensity:.55}),
    headlamp=material(0xe2eff2,.25,.14,{emissive:0xb7dce9,emissiveIntensity:.72}),
    tail=material(0x9d1d1e,.34,.1,{emissive:0x6f0d0b,emissiveIntensity:.6}),
    reflector=material(0xb9b8aa,.45,.2), skin=material(0xaf7d60,.88), shirt=material(0x485b79,.88),
    hair=material(0x292625,.86);
  const unitBox=new THREE.BoxGeometry(1,1,1), roundBox=new RoundedBoxGeometry(1,1,1,1,.12),
    tireGeo=new THREE.TorusGeometry(.245,.075,6,20), rimGeo=new THREE.CylinderGeometry(.204,.204,.028,20),
    hubGeo=new THREE.CylinderGeometry(.065,.065,.032,12), rimRing=new THREE.TorusGeometry(.2,.012,6,20),
    sphere=new THREE.SphereGeometry(1,12,8), cylinder=new THREE.CylinderGeometry(1,1,1,8),
    steeringRing=new THREE.TorusGeometry(.143,.014,7,24);
  meshes.push(unitBox,roundBox,tireGeo,rimGeo,hubGeo,rimRing,sphere,cylinder,steeringRing);
  function attach(parent:THREE.Object3D,g:THREE.BufferGeometry,m:THREE.Material,p:P){
    // All authored materials are untextured. A single indexed position/normal
    // schema allows Low batching of mixed primitive and custom panel surfaces.
    // No triangle or normal is discarded; UVs are unused on these materials.
    g.deleteAttribute('uv');
    if(!g.index)g.setIndex(Array.from({length:g.getAttribute('position').count},(_,i)=>i));
    const a=new THREE.Mesh(g,m);a.position.set(...p);a.receiveShadow=true;parent.add(a);return a;
  }
  function box(parent:THREE.Object3D,m:THREE.Material,p:P,s:P,rounded=false){
    const a=attach(parent,rounded&&Math.min(...s)>=.06?roundBox:unitBox,m,p);a.scale.set(...s);return a;
  }
  function oval(parent:THREE.Object3D,m:THREE.Material,p:P,s:P){
    const a=attach(parent,sphere,m,p);a.scale.set(...s);return a;
  }
  function rod(parent:THREE.Object3D,m:THREE.Material,a:P,b:P,r:number){
    const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),v=end.clone().sub(start), mid=start.addScaledVector(v,.5);
    const o=attach(parent,cylinder,m,[mid.x,mid.y,mid.z]);o.scale.set(r,v.length(),r);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());return o;
  }
  // Sample both wheel arches into the continuous body loft. The lower edge
  // rises ABOVE the complete tire sweep, instead of burying tires in a box.
  const base:Section[]=[
    [-2.075,.71,.32,.84],[-2.015,.81,.27,.90],[-1.85,.89,.245,.96],
    [-1.60,.91,.25,1.005],[-.82,.91,.245,1.045],[-.22,.90,.245,1.055],
    [.58,.90,.245,1.055],[1.62,.91,.25,1.035],[1.93,.85,.285,.995],[2.075,.74,.35,.91]
  ];
  const axle=[-1.275,1.275],doorFront=-.988,doorRear=.23,cabinFront=-.83,cabinRear=1.84;
  const sample=new Set([...base.map(s=>s[0]),doorFront,doorRear,cabinFront,cabinRear]);
  // Every moving panel is centered on its real local hinge. Its child frame
  // keeps the authored car-local surface coordinates for exact closed fits.
  function panelRig(name:string,pivot:P){
    const hinge=new THREE.Group(),frame=new THREE.Group();hinge.name=name;hinge.position.set(...pivot);
    frame.position.set(-pivot[0],-pivot[1],-pivot[2]);hinge.add(frame);shell.add(hinge);return {hinge,frame};
  }
  const leftDoor=panelRig('car.door.guest',[-.84,.692,doorFront]);
  const rightDoor=panelRig('car.door.driver',[.84,.692,doorFront]);
  const hatch=panelRig('car.tailgate',[0,1.417,1.481]);
  const archR=.393;
  for(const z of axle)for(let i=0;i<=16;i++)sample.add(z+archR*Math.cos(i*Math.PI/16));
  function section(z:number):Section{
    const i=Math.max(0,base.findIndex(s=>s[0]>=z)-1);
    const a=base[i],b=base[Math.min(i+1,base.length-1)],t=THREE.MathUtils.clamp((z-a[0])/(b[0]-a[0]),0,1);
    let low=THREE.MathUtils.lerp(a[2],b[2],t);
    for(const c of axle){const d=Math.abs(z-c);if(d<=archR+1e-8)low=Math.max(low,.32+Math.sqrt(Math.max(0,archR*archR-d*d)));}
    return [z,THREE.MathUtils.lerp(a[1],b[1],t),low,THREE.MathUtils.lerp(a[3],b[3],t)];
  }
  function loft(sections:Section[],m:THREE.Material,articulate=false){
    const vertices:number[]=[],indices:number[]=[],left:number[]=[],right:number[]=[],rear:number[]=[];
    // Cross-section winding clockwise viewed from +Z, faces orient outward.
    const profile=[[-.83,0],[-.96,.09],[-1,.25],[-.995,.68],[-.95,.91],[-.80,1],[.80,1],[.95,.91],[.995,.68],[1,.25],[.96,.09],[.83,0]];
    const n=profile.length;
    for(const [z,w,b,t] of sections)for(const [x,y] of profile)vertices.push(x*w,b+(t-b)*y,z);
    for(let i=0;i<sections.length-1;i++)for(let j=0;j<n;j++){
      const a=i*n+j,b=i*n+(j+1)%n,c=b+n,d=a+n;const mid=(sections[i][0]+sections[i+1][0])*.5;
      if(articulate&&j===5&&mid>cabinFront&&mid<cabinRear)continue; // real hollow cabin
      let target=indices;
      if(articulate&&mid>doorFront&&mid<doorRear){
        if(j<5)target=left;else if(j>=6&&j<11)target=right;
      }
      target.push(a,d,b,b,d,c);
    }
    for(let j=1;j<n-1;j++)indices.push(0,j,j+1);
    const last=(sections.length-1)*n;
    for(let j=1;j<n-1;j++)(articulate?rear:indices).push(last,last+j+1,last+j);
    // Compact each mesh to referenced vertices only; the moving panels retain
    // neither hidden body triangles nor conservative bounds of the whole hull.
    function surface(source:number[],parent:THREE.Object3D){
      const map=new Map<number,number>(),pos:number[]=[],index:number[]=[];
      for(const i of source){let k=map.get(i);if(k===undefined){k=pos.length/3;map.set(i,k);pos.push(vertices[i*3],vertices[i*3+1],vertices[i*3+2]);}index.push(k);}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(index);
      g.computeVertexNormals();meshes.push(g);return attach(parent,g,m,[0,0,0]);
    }
    if(articulate){
      surface(left,leftDoor.frame).name='car-door-guest-skin';
      surface(right,rightDoor.frame).name='car-door-driver-skin';
      surface(rear,hatch.frame).name='car-tailgate-skin';
    }
    return surface(indices,shell);
  }
  loft([...sample].sort((a,b)=>a-b).map(section),paint,true);
  box(shell,black,[0,.39,0],[1.025,.24,3.36],true);
  // Flush wheel-arch liner: only a thin, low-poly surface band, never rods
  // protruding into the body. It follows exactly the aperture on each axle.
  for(const s of [-1,1])for(const z of axle){
    const v:number[]=[],idx:number[]=[];
    for(let i=0;i<=16;i++){
      const a=i*Math.PI/16,dz=Math.cos(a)*archR,p=section(z+dz);
      v.push(s*(p[1]*.97+.002),p[2]+.01,z+dz,s*(p[1]*.994+.002),Math.min(p[3],p[2]+.055),z+dz);
      if(i){const k=i*2;idx.push(k-2,k-1,k,k,k-1,k+1);}
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals();meshes.push(g);
    trim.side=THREE.DoubleSide;attach(shell,g,trim,[0,0,0]);
  }
  // Cabin glazing fills trapezoid frames. Every pane shares the same lower
  // belt and upper roof anchors; pillars are flat body panels, not tubes.
  const detail=new THREE.Group();shell.add(detail);
  function pane(a:P,b:P,c:P,d:P,m:THREE.Material,parent:THREE.Object3D=shell){
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([...a,...b,...c,...d],3));
    g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();meshes.push(g);m.side=THREE.DoubleSide;
    const p=attach(parent,g,m,[0,0,0]);if(m===glass)p.renderOrder=2;
    return p;
  }
  const belt=(s:number,z:number):P=>{const p=section(z);return [s*p[1]*.80,p[3],z];};
  const lowerFront=(s:number):P=>belt(s,-.83);
  const upperFront=(s:number):P=>[s*.654,1.475,-.35];
  const lowerRear=(s:number):P=>belt(s,1.84);
  const upperRear=(s:number):P=>[s*.635,1.417,1.481];
  pane(lowerFront(-1),lowerFront(1),upperFront(1),upperFront(-1),glass);
  pane(lowerRear(1),lowerRear(-1),upperRear(-1),upperRear(1),glass,hatch.frame);
  loft([[-.385,.655,1.473,1.513],[-.24,.685,1.475,1.552],[.45,.684,1.475,1.563],[1.02,.65,1.475,1.546],[1.33,.646,1.443,1.493],[1.481,.635,1.417,1.449]],paint);
  for(const s of [-1,1]){
    const B=(z:number):P=>belt(s,z),door=s<0?leftDoor.frame:rightDoor.frame;
    const U=(z:number):P=>[s*THREE.MathUtils.lerp(.654,.635,(z+.35)/1.45),1.475,z];
    pane(lowerFront(s),B(-.68),U(-.27),upperFront(s),paint);
    pane(B(-.68),B(.18),U(.16),U(-.27),glass,door);
    pane(B(.18),B(.26),U(.24),U(.16),trim);
    pane(B(.26),B(1.61),U(1.28),U(.24),glass);
    pane(B(1.61),lowerRear(s),upperRear(s),U(1.28),paint);
    rod(door,trim,lowerFront(s),B(.23),.018);
    rod(shell,trim,B(.23),lowerRear(s),.018);
    // The bright strip follows the outer trim edge, not its coincident
    // centerline/caps. Stagger both exposed endpoints as well as the profile.
    const accent=(z:number):P=>{const p=B(z);return [p[0]+s*.015,p[1]+.008,z];};
    rod(door,rim,accent(-.81),accent(.212),.007);
    rod(shell,rim,accent(.245),accent(1.69),.007);
    rod(shell,trim,upperFront(s),U(1.28),.015);
    rod(shell,trim,U(1.28),upperRear(s),.015);
    // Door shutlines, not raised slab doors; body section control prevents
    // handles from sticking outside the width of the skin.
    for(const z of [-.68,.23,1.47]){
      const p=section(z),bottom=Math.max(.29,p[2]+.035);
      rod(z===.23?door:detail,trim,[s*(p[1]-.008),bottom,z],[s*p[1],p[3]-.08,z],.006);
    }
    box(door,rim,[s*.903,.925,.04],[.024,.028,.14],true);
    box(detail,rim,[s*.903,.925,1.08],[.024,.028,.14],true);
    box(door,seat,[s*.835,.745,-.21],[.054,.29,.74],true);
    box(shell,trim,[s*.875,.29,0],[.059,.10,1.66],true);
    // Sculpted mirror base joins the A pillar. Reflector points backwards.
    box(door,trim,[s*.846,1.063,-.585],[.145,.065,.09],true);
    box(door,paint,[s*.938,1.104,-.578],[.175,.095,.20],true);
    box(door,rim,[s*.943,1.106,-.477],[.131,.067,.011],true);
    // Roof rails sit on attached short mounts.
    for(const z of [-.15,.91])box(detail,trim,[s*.51,1.55,z],[.05,.05,.105],true);
    box(detail,rim,[s*.51,1.585,.38],[.042,.04,1.16],true);
  }
  rod(shell,trim,lowerFront(-1),lowerFront(1),.013);
  rod(hatch.frame,trim,lowerRear(-1),lowerRear(1),.013);
  box(shell,interior,[0,.42,.49],[1.42,.08,2.44],true);
  box(shell,interior,[0,.76,-.78],[1.41,.60,.09],true);
  box(shell,interior,[0,.53,1.56],[1.42,.10,.55],true);
  // RHD dashboard, instruments, console and individual leather upholstery.
  box(shell,interior,[0,.94,-.60],[1.43,.18,.42],true);
  box(detail,stitch,[0,.94,-.365],[1.2,.023,.016],true);
  box(shell,screen,[0,1.045,-.407],[.235,.142,.035],true);
  box(shell,screen,[.346,1.035,-.40],[.26,.083,.025],true);
  box(shell,seat,[0,.69,.15],[.185,.22,.80],true);
  box(shell,tail,[.145,.946,-.635],[.045,.022,.045],true).name='car.start';
  box(shell,trim,[.672,.933,-.557],[.051,.032,.066],true).name='car.headlights';
  box(detail,interior,[0,.817,-.05],[.12,.03,.16],true);
  for(const x of [-.35,.35]){
    for(const z of [.06,1.01]){
      const cushion=box(shell,seat,[x,.59,z],[.47,.13,.41],true);
      if(z===.06)cushion.name=x>0?'car.seat.driver':'car.seat.guest';
      const back=box(shell,seat,[x,.889,z+.15],[.46,.54,.10],true);back.rotation.x=.12;
      box(shell,seat,[x,1.205,z+.17],[.225,.13,.11],true);
      for(const side of [-1,1])box(detail,stitch,[x+side*.16,.67,z],[.012,.015,.30],true);
    }
    box(detail,seat,[x>0?.73:-.73,.84,.93],[.073,.082,.92],true);
  }
  const steeringWheel=new THREE.Group();shell.add(steeringWheel);
  steeringWheel.position.set(.389,.914,-.491);steeringWheel.rotation.x=-.31;
  const steeringSpin=new THREE.Group();steeringWheel.add(steeringSpin);
  attach(steeringSpin,steeringRing,trim,[0,0,0]);
  box(steeringSpin,trim,[0,0,0],[.09,.075,.026],true).name='car.horn';
  for(const x of [-1,1])rod(steeringSpin,trim,[0,0,0],[x*.132,0,0],.012);
  rod(steeringSpin,trim,[0,0,0],[0,-.132,0],.012);
  const driver=new THREE.Group();driver.name='car-driver';shell.add(driver);driver.visible=false;
  oval(driver,shirt,[.35,.99,-.015],[.145,.26,.10]);
  oval(driver,skin,[.35,1.344,-.055],[.083,.102,.084]);
  oval(driver,hair,[.35,1.405,-.044],[.084,.053,.084]);
  for(const x of [.205,.495]){
    rod(driver,shirt,[x,1.15,-.055],[x,.95,-.42],.043);
    oval(driver,skin,[x,.95,-.47],[.038,.035,.041]);
  }
  const passenger=new THREE.Group();passenger.name='car-passenger';shell.add(passenger);passenger.visible=false;
  oval(passenger,shirt,[-.35,.99,-.015],[.145,.26,.10]);
  oval(passenger,skin,[-.35,1.344,-.055],[.083,.102,.084]);
  oval(passenger,hair,[-.35,1.405,-.044],[.084,.053,.084]);
  for(const x of [-.49,-.21])rod(passenger,shirt,[x,1.13,-.055],[x,.76,-.18],.043);
  // At each end, fittings follow the tapered nose/rear instead of protruding
  // heavy black bumpers. LED strips sit within adjacent dark lamp housings.
  box(shell,trim,[0,.565,-2.059],[1.07,.25,.08],true);
  box(shell,rim,[0,.695,-2.067],[1.02,.022,.035],true);
  for(let i=-6;i<=6;i++)box(detail,rim,[i*.074,.563,-2.102],[.009,.197,.012],true);
  box(shell,black,[0,.365,-2.055],[1.29,.09,.055],true);
  box(shell,trim,[0,.495,2.049],[1.26,.14,.065],true);
  box(hatch.frame,reflector,[0,.705,2.079],[.30,.095,.015],true);
  box(hatch.frame,trim,[0,.802,2.105],[.22,.034,.02],true);
  for(const s of [-1,1]){
    const housing=box(shell,trim,[s*.59,.865,-1.999],[.37,.105,.085],true);housing.rotation.y=s*.39;
    const led=box(shell,headlamp,[s*.58,.871,-2.032],[.32,.035,.034],true);led.rotation.y=s*.39;led.name='car-front-led';
    const seg=box(detail,headlamp,[s*.725,.824,-1.97],[.058,.048,.03],true);seg.rotation.y=s*.39;
    const rear=box(hatch.frame,tail,[s*.60,.88,2.085],[.35,.092,.041],true);rear.rotation.y=-s*.18;rear.name='car-rear-lamp';
    const rearLed=box(hatch.frame,reflector,[s*.61,.867,2.108],[.24,.016,.012],true);rearLed.rotation.y=-s*.18;
  }
  box(hatch.frame,tail,[0,1.424,1.49],[.44,.025,.022],true);
  const wheels:{steer:THREE.Group;spin:THREE.Group;front:boolean}[]=[];
  for(const front of [true,false])for(const s of [-1,1]){
    const steer=new THREE.Group(),spin=new THREE.Group();
    steer.name='car-wheel-'+(front?'front':'rear')+'-'+(s<0?'left':'right');spin.name='wheel-spin';
    steer.position.set(s*.78,.32,front?-1.275:1.275);group.add(steer);steer.add(spin);
    const tire=attach(spin,tireGeo,rubber,[0,0,0]);tire.rotation.y=Math.PI/2;tire.scale.z=1.37;
    const center=attach(spin,rimGeo,rubber,[s*.067,0,0]);center.rotation.z=Math.PI/2;
    const ring=attach(spin,rimRing,rim,[s*.095,0,0]);ring.rotation.y=Math.PI/2;
    const hub=attach(spin,hubGeo,rim,[s*.104,0,0]);hub.rotation.z=Math.PI/2;
    // Five visible slim spokes, true radial open-face profile.
    for(let i=0;i<5;i++){
      const a=i*Math.PI*2/5,spoke=box(spin,rim,[s*.098,Math.cos(a)*.122,Math.sin(a)*.122],[.021,.147,.036],true);
      spoke.rotation.x=a;
    }
    wheels.push({steer,spin,front});
  }
  let previousSpeed=0;
  return {group,detail,
    update(state:VehicleState){
      group.position.set(...state.position);group.rotation.y=state.yaw;
      shell.position.y=THREE.MathUtils.clamp(state.suspension,-.036,.036);
      for(const w of wheels){w.steer.rotation.y=w.front?-state.steering:0;w.spin.rotation.x=-state.wheelRotation;}
      steeringSpin.rotation.z=-state.steering*1.9;
      driver.visible=state.occupied&&!state.passenger;
      passenger.visible=!!state.passenger;
      leftDoor.hinge.rotation.y=-1.04*THREE.MathUtils.clamp(state.doors?.guest??0,0,1);
      rightDoor.hinge.rotation.y=1.04*THREE.MathUtils.clamp(state.doors?.driver??0,0,1);
      hatch.hinge.rotation.x=-1.42*THREE.MathUtils.clamp(state.doors?.tailgate??0,0,1);
      headlamp.emissiveIntensity=state.headlights===undefined?.72:state.headlights?1.35:.07;
      screen.emissiveIntensity=state.engineOn===undefined?.55:state.engineOn?.55:.015;
      // Braking lamps brighten on reverse/deceleration without an extra light.
      const braking=Math.abs(state.speed)<Math.abs(previousSpeed)-.02;
      tail.emissiveIntensity=braking||state.speed<-.1?1.1:.35;previousSpeed=state.speed;
    },
    dispose(){group.removeFromParent();for(const g of meshes)g.dispose();for(const m of mats)m.dispose();}
  };
}
