import * as T from 'three';
import type { GraphicsOverrides, Quality, V3 } from '../../contract.ts';
import { ESTATE_DETAIL_LOTS, detailWorldPosition } from '../../world/estate-details/layout.ts';
import { mergeStaticVisuals } from './static-batcher.ts';

// The garden corner is separate from the pedestrian approach, carport and rear
// service strip. Metres: pad local x=3.30..5.85, z=3.64..6.22, lawn y=0.
const PAD: V3 = [3.3, 0, 3.64];
const TOP = .026;
const PI = Math.PI;
const noPick = () => {};

export function setupEstateLife(scene: T.Scene) {
  const root = new T.Group();
  root.name = 'estate-life';
  scene.add(root);
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .86 });
  const sources: T.BufferGeometry[] = [];
  const lots: T.Group[] = [];

  for (const lot of ESTATE_DETAIL_LOTS) {
    const group = new T.Group();
    group.name = 'estate-life.' + lot.id;
    group.position.set(...detailWorldPosition(lot, PAD));
    group.rotation.y = lot.facing === 'west' ? -PI/2 : PI/2;
    root.add(group);
    lots.push(group);

    // Deterministic household variation, no extra material/draw call per color.
    function part(geometry: T.BufferGeometry, color: number, position: V3, rotation: V3 = [0,0,0], scale: V3 = [1,1,1]) {
      const c = new T.Color(color);
      const colors = new Float32Array(geometry.getAttribute('position').count*3);
      for (let i=0;i<colors.length;i+=3) { colors[i]=c.r; colors[i+1]=c.g; colors[i+2]=c.b; }
      geometry.setAttribute('color',new T.BufferAttribute(colors,3));
      const mesh = new T.Mesh(geometry,material);
      mesh.position.set(...position); mesh.rotation.set(...rotation); mesh.scale.set(...scale);
      mesh.userData.staticBatch = true;
      mesh.receiveShadow = true;
      group.add(mesh); sources.push(geometry);
      return mesh;
    }
    function box(size: V3, p: V3, c: number) {
      return part(new T.BoxGeometry(...size),c,p);
    }
    function cylinder(rt: number, rb: number, h: number, p: V3, c: number, seg=10, rotation: V3=[0,0,0]) {
      return part(new T.CylinderGeometry(rt,rb,h,seg),c,p,rotation);
    }
    function tube(a: V3,b: V3,r: number,c: number,seg=6) {
      const delta = new T.Vector3(...b).sub(new T.Vector3(...a));
      const mesh = cylinder(r,r,delta.length(),[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],c,seg);
      mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
      return mesh;
    }
    function ring(radius: number,tubeRadius: number,p: V3,c: number,rotation: V3=[0,0,0],arc=PI*2,segments=20) {
      return part(new T.TorusGeometry(radius,tubeRadius,6,segments,arc),c,p,rotation);
    }
    function oval(p: V3, scale: V3, c: number, r: V3=[0,0,0]) {
      return part(new T.SphereGeometry(1,8,5),c,p,r,scale);
    }
    // Thin individual stone pavers, with dark joints on a grounded continuous
    // foundation. They represent a real garden storage/maintenance surface.
    box([2.55,.014,2.58],[1.275,.007,1.29],0x827a70);
    const stones=[0xaaa297,0xa49d91,0x9f998e,0xb0a79a];
    for(let ix=0;ix<4;ix++) for(let iz=0;iz<4;iz++){
      box([.629,.012,.637],[.322+ix*.635,.020,.323+iz*.644],stones[(ix*3+iz+lot.seed)%4]);
    }

    function pot(x:number,z:number,r:number,h:number,ceramic:number) {
      // Lathe profile includes base, taper, thick rim and recessed inner lip.
      const profile = [[0,0],[r*.68,0],[r*.86,h*.18],[r*.98,h*.84],[r,h*.96],
        [r*.95,h],[r*.82,h],[r*.81,h*.83],[r*.67,h*.16],[0,h*.16]]
        .map(([x,y])=>new T.Vector2(x,y));
      part(new T.LatheGeometry(profile,12),ceramic,[x,TOP,z]);
      cylinder(r*.78,r*.77,.018,[x,TOP+h*.82,z],0x594735,12);
      for(let i=0;i<7;i++){
        const a=i*2.399+lot.seed*.47, rise=h*.8+(.13+(i%3)*.065);
        oval([x+Math.cos(a)*r*.54,TOP+rise,z+Math.sin(a)*r*.54],
          [.065,.19+(i%3)*.025,.038],i%2?0x568449:0x3d693c,
          [Math.sin(a)*.7,a,Math.cos(a)*.7]);
      }
    }
    function bicycle(x:number,z:number,frame:number) {
      const y=TOP+.35, dark=0x282f32, steel=0x9ca3a3;
      const rear=x-.53, front=x+.53;
      for(const wx of [rear, front]){
        ring(.316,.034,[wx,y,z],0x282827);
        ring(.28,.011,[wx,y,z],steel);
        cylinder(.036,.036,.11,[wx,y,z],dark,8,[PI/2,0,0]);
        for(let i=0;i<6;i++){
          const a=i*PI/3;
          tube([wx,y,z],[wx+Math.cos(a)*.274,y+Math.sin(a)*.274,z],.005,steel,4);
        }
      }
      const A:V3=[rear,y,z], B:V3=[x-.10,TOP+.41,z],
        C:V3=[x-.2,TOP+.9,z], D:V3=[x+.33,TOP+.83,z], E:V3=[front,y,z];
      for(const [a,b,r] of [[A,B,.016],[A,C,.018],[B,C,.022],[C,D,.022],[B,D,.025]] as [V3,V3,number][]) tube(a,b,r,frame);
      // Front fork, seatpost, swept grip, drivetrain, pedals and kickstand.
      for(const s of [-1,1])tube([D[0],D[1],z+s*.047],[E[0],E[1],z+s*.046],.014,dark);
      tube(C,[x-.23,TOP+1.02,z],.019,steel);
      oval([x-.25,TOP+1.025,z],[.15,.04,.074],dark);
      tube(D,[x+.30,TOP+1.02,z],.018,dark);
      tube([x+.30,TOP+1.02,z-.24],[x+.30,TOP+1.02,z+.24],.014,steel);
      for(const s of [-1,1]){
        tube([x+.30,TOP+1.02,z+s*.16],[x+.30,TOP+1.02,z+s*.25],.023,dark);
        tube(B,[B[0]+s*.13,B[1]+s*.07,z+s*.11],.012,steel);
        box([.12,.024,.075],[B[0]+s*.13,B[1]+s*.07,z+s*.15],dark);
      }
      ring(.082,.010,[B[0],B[1],z+.05],steel,[0,0,0],PI*2,12);
      tube([A[0],A[1]-.027,z+.04],[B[0],B[1]-.071,z+.04],.006,dark);
      tube([x-.03,TOP+.42,z],[x-.24,TOP+.012,z-.24],.014,dark);
    }
    function helmet(x:number,z:number,color:number){
      // Open-bottom shell, not a solid head-shaped sphere.
      part(new T.SphereGeometry(.13,12,6,0,2*PI,0,PI*.53),color,[x,TOP+.035,z],[0,0,0],[1.12,.86,.90]);
      ring(.123,.012,[x,TOP+.026,z],0x303335,[PI/2,0,0],PI*2,16);
      for(const dx of [-.055,.055])oval([x+dx,TOP+.117,z+.035],[.017,.005,.038],0x343739);
    }
    function sandals(x:number,z:number,color:number){
      for(const s of [-1,1]){
        const cx=x+s*.074;
        oval([cx,TOP+.016,z],[.065,.015,.133],color,[0,s*.11,0]);
        tube([cx-.046,TOP+.026,z-.005],[cx,TOP+.063,z+.067],.009,0x735c48);
        tube([cx+.046,TOP+.026,z-.005],[cx,TOP+.063,z+.067],.009,0x735c48);
      }
    }
    function wateringCan(x:number,z:number,color:number){
      cylinder(.097,.13,.24,[x,TOP+.12,z],color,12);
      cylinder(.045,.06,.014,[x,TOP+.246,z],0x383d39,10);
      ring(.115,.014,[x-.08,TOP+.155,z],color,[0,0,0],PI,12);
      tube([x+.075,TOP+.11,z],[x+.25,TOP+.245,z],.027,color,8);
      const cap=tube([x+.23,TOP+.23,z],[x+.278,TOP+.264,z],.047,0x767c73,10);
      cap.scale.y=1;
    }
    function hose(x:number,z:number) {
      for(let i=0;i<3;i++) ring(.13+i*.039,.013,[x,TOP+.016+i*.011,z],0x596c3b,[PI/2,0,0],PI*2,18);
      tube([x+.2,TOP+.028,z],[x+.34,TOP+.028,z+.05],.014,0x596c3b);
      tube([x+.34,TOP+.028,z+.05],[x+.40,TOP+.028,z+.07],.018,0xb9a57d);
    }
    function bucket(x:number,z:number) {
      const r=.125, h=.25;
      part(new T.LatheGeometry([[0,0],[.092,0],[r,h],[r-.012,h],[.084,.018],[0,.018]].map(([a,b])=>new T.Vector2(a,b)),12),
        0x526265,[x,TOP,z]);
      ring(r,.008,[x,TOP+h,z],0x8f9895,[PI/2,0,0]);
      ring(r,.006,[x,TOP+h,z],0x939997,[0,0,0],PI,14);
    }

    pot(2.03,.49,.23,.40,lot.seed%2?0x9d6f56:0x96958b);
    if(lot.seed===2||lot.seed===6){
      bicycle(1.20,1.64,lot.seed===2?0x566a6a:0x854843);
      helmet(2.08,1.04,lot.seed===2?0xb6b8b2:0x444c4c);
    }else if(lot.seed===1||lot.seed===3){
      pot(.48,2.05,.19,.28,lot.seed===1?0xb3a58e:0x6a6f65);
      wateringCan(1.49,1.68,lot.seed===1?0x698164:0x68899a);
      hose(.53,.76);
    }else if(lot.seed===4){
      sandals(.72,1.52,0x655a4b);
      pot(1.81,1.99,.27,.49,0x9d8972);
      hose(.48,.79);
    }else{
      bucket(1.5,1.62);
      // Rested broom on hardstanding: handle and tapered bristle bundle.
      tube([.40,TOP+.046,.75],[1.55,TOP+.085,1.25],.013,0x977654);
      tube([.28,TOP+.037,.69],[.48,TOP+.044,.79],.043,0x978254,8);
      pot(.60,2.03,.18,.28,0x65756b);
    }
  }

  const batch = mergeStaticVisuals(root,{minMeshes:2,sectorSize:8});
  let meshes=0,triangles=0;
  root.traverse(object=>{
    if(object instanceof T.Mesh){
      meshes++;
      triangles+=(object.geometry.index?.count??object.geometry.getAttribute('position').count)/3;
      object.raycast=noPick; // Visual dressing is never a gameplay/pick target.
    }
  });
  const stats = Object.freeze({ ...batch.stats, plots:lots.length, meshes, triangles });
  return {
    stats,
    update(camera:T.PerspectiveCamera, quality:Quality, override?:GraphicsOverrides['lodDistance']){
      for(const group of lots){
        const [enter,exit]=override==='off'?[Infinity,Infinity]:quality==='low'||quality==='auto'?[22,26]:quality==='medium'?[36,40]:[Infinity,Infinity];
        // Use local lot anchor (transformed into world) and hysteresis; tiny
        // items disappear only beyond the near-detail zone in lower presets.
        const distance=camera.position.distanceToSquared(group.position);
        const multiplier=override==='near'?.7:override==='far'?1.5:1; const radius=(group.visible?exit:enter)*multiplier;
        group.visible=distance<=radius*radius;
      }
    },
    dispose(){
      batch.dispose(); // reverses generated meshes; source geometry is caller-owned
      root.removeFromParent();
      for(const geometry of sources)geometry.dispose();
      material.dispose();
    },
  };
}
