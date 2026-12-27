import * as T from 'three';
import type { GraphicsOverrides } from '../../contract.ts';
import type { VehicleState } from '../../game/types.ts';
import { makeCarModel } from './car.ts';
import { makeMotorModel } from './motor.ts';
import { makeLowVehicleBatch } from './low-batch.ts';

type CameraPosition={x:number;y:number;z:number};
type Vec=[number,number,number];
type Part={position:Vec;size:Vec;wheel?:boolean;front?:boolean;driver?:boolean};
type Batch={kind:VehicleState['kind'];mesh:T.InstancedMesh;parts:Part[];used:number};
const CAPACITY=16;
const NEAR_IN=26, FAR_OUT=32;

/** Low-only, true instanced proxy mesh batches; no texture load or actor-specific materials. */
function makeFarVehicles(scene:T.Scene){
  const group=new T.Group();group.name='estate-vehicle-far-instances';scene.add(group);
  const box=new T.BoxGeometry(1,1,1), tire=new T.CylinderGeometry(1,1,1,8), head=new T.SphereGeometry(1,6,4);
  const batches:Batch[]=[];
  function add(kind:VehicleState['kind'],geometry:T.BufferGeometry,color:number,parts:Part[],transparent=false){
    const mat=new T.MeshStandardMaterial({color,roughness:.74,transparent,opacity:transparent?.38:1,depthWrite:!transparent});
    const mesh=new T.InstancedMesh(geometry,mat,CAPACITY*parts.length);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    // Moving instances span an estate sector. Do not reuse stale bounding volumes.
    mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=true;mesh.count=0;group.add(mesh);
    batches.push({kind,mesh,parts,used:0});
  }
  const p=(position:Vec,size:Vec,extra:Partial<Part>={}):Part=>({position,size,...extra});
  add('car',box,0x696f66,[p([0,.69,0],[1.73,.62,4.06]),p([0,1.50,.38],[1.27,.085,1.56])]);
  add('car',box,0x547388,[p([0,1.265,.38],[1.34,.42,1.95])],true);
  add('car',box,0x9ea2a4,[p([-.879,.32,-1.275],[.018,.32,.055],{wheel:true,front:true}),p([.879,.32,-1.275],[.018,.32,.055],{wheel:true,front:true}),p([-.879,.32,1.275],[.018,.32,.055],{wheel:true}),p([.879,.32,1.275],[.018,.32,.055],{wheel:true})]);
  add('car',tire,0x191b1d,[p([-.78,.32,-1.275],[.32,.205,.32],{wheel:true,front:true}),p([.78,.32,-1.275],[.32,.205,.32],{wheel:true,front:true}),p([-.78,.32,1.275],[.32,.205,.32],{wheel:true}),p([.78,.32,1.275],[.32,.205,.32],{wheel:true})]);
  add('car',box,0xe1e7e6,[p([-.58,.86,-2.025],[.32,.043,.04]),p([.58,.86,-2.025],[.32,.043,.04])]);
  add('car',box,0xa72722,[p([-.60,.88,2.03],[.35,.08,.04]),p([.60,.88,2.03],[.35,.08,.04])]);
  add('car',box,0x485b79,[p([.35,1.245,-.015],[.29,.32,.20],{driver:true})]);
  add('car',head,0xae8066,[p([.35,1.415,-.055],[.083,.102,.084],{driver:true})]);
  add('motor',box,0x526760,[p([0,.62,.42],[.44,.35,.72]),p([0,.71,-.43],[.40,.45,.32])]);
  add('motor',box,0x242628,[p([0,.82,.28],[.38,.12,.67]),p([0,1.06,-.42],[.60,.045,.07])]);
  add('motor',tire,0x161719,[p([0,.29,-.64],[.29,.124,.29],{wheel:true,front:true}),p([0,.29,.64],[.29,.124,.29],{wheel:true})]);
  add('motor',box,0x48515a,[p([0,1.19,.17],[.35,.40,.23],{driver:true}),p([0,.95,.26],[.30,.20,.25],{driver:true})]);
  add('motor',head,0xd8d7cd,[p([0,1.52,.018],[.13,.145,.14],{driver:true})]);
  const root=new T.Matrix4(),local=new T.Matrix4(),combined=new T.Matrix4();
  const pos=new T.Vector3(),scale=new T.Vector3(),rotation=new T.Quaternion(),identityScale=new T.Vector3(1,1,1);
  const rotEuler=new T.Euler(),steerQ=new T.Quaternion(),spinQ=new T.Quaternion(),axleQ=new T.Quaternion();
  const xAxis=new T.Vector3(1,0,0),yAxis=new T.Vector3(0,1,0),zAxis=new T.Vector3(0,0,1);
  axleQ.setFromAxisAngle(zAxis,Math.PI/2);
  function begin(){for(const b of batches)b.used=0;}
  function push(state:VehicleState){
    const lean=state.kind==='motor'?T.MathUtils.clamp(-state.steering*Math.min(1,Math.abs(state.speed)/5)*.6,-.32,.32):0;
    pos.fromArray(state.position);rotation.setFromEuler(rotEuler.set(0,state.yaw,lean,'YXZ'));
    root.compose(pos,rotation,identityScale);
    for(const b of batches){
      if(b.kind!==state.kind)continue;
      for(const part of b.parts){
        if(part.driver&&!state.occupied)continue;
        pos.fromArray(part.position);
        if(!part.wheel)pos.y+=T.MathUtils.clamp(state.suspension,-.055,.055);
        scale.fromArray(part.size);rotation.identity();
        if(part.wheel){
          steerQ.setFromAxisAngle(yAxis,part.front?-state.steering:0);
          spinQ.setFromAxisAngle(xAxis,-state.wheelRotation);
          rotation.copy(steerQ).multiply(spinQ);
          if(state.kind==='car'&&b.mesh.geometry===box){
            const axleX=Math.sign(part.position[0])*.78,offset=part.position[0]-axleX;
            const steer=part.front?-state.steering:0;
            pos.x=axleX+offset*Math.cos(steer);pos.z-=offset*Math.sin(steer);
          }
          if(b.mesh.geometry===tire)rotation.multiply(axleQ);
        }
        local.compose(pos,rotation,scale);
        b.mesh.setMatrixAt(b.used++,combined.multiplyMatrices(root,local));
      }
    }
  }
  function end(){for(const b of batches){b.mesh.count=b.used;b.mesh.instanceMatrix.needsUpdate=true;}}
  function dispose(){group.removeFromParent();for(const b of batches){b.mesh.dispose();(b.mesh.material as T.Material).dispose();}box.dispose();head.dispose();tire.dispose();}
  return {begin,push,end,dispose};
}

/** Detailed near actor instances, instanced distant Low proxies with 6m hysteresis. */
export function makeVehicleVisuals(scene:T.Scene){
  type Model=ReturnType<typeof makeMotorModel>|ReturnType<typeof makeCarModel>;
  const actors=new Map<string,{kind:VehicleState['kind'];model?:Model;lowBatch?:ReturnType<typeof makeLowVehicleBatch>;far:boolean}>();
  const far=makeFarVehicles(scene);
  const disposeActor=(e:{model?:Model;lowBatch?:ReturnType<typeof makeLowVehicleBatch>})=>{e.lowBatch?.dispose();e.model?.dispose();};
  function update(states:readonly VehicleState[],camera?:CameraPosition,quality?:string,override?:GraphicsOverrides['lodDistance']){
    const multiplier=override==='near'?.7:override==='far'?1.5:1;
    const useProxy=override!==undefined?override!=='off':quality==='low';
    const active=new Set<string>();let farCount=0;far.begin();
    for(const state of states){
      active.add(state.id);
      let e=actors.get(state.id);
      if(e&&e.kind!==state.kind){disposeActor(e);actors.delete(state.id);e=undefined;}
      if(!e){e={kind:state.kind,far:false};actors.set(state.id,e);}
      const squared=camera?(state.position[0]-camera.x)**2+(state.position[1]-camera.y)**2+(state.position[2]-camera.z)**2:0;
      const threshold=(e.far?NEAR_IN:FAR_OUT)*multiplier;
      // Never switch off the player-driven model, even with a distant chase camera.
      const articulated=state.doors&&Object.values(state.doors).some(v=>v>.01);
      const lowFar=useProxy&&!!camera&&!articulated&&(!state.occupied||state.driver==='ai')&&squared>threshold*threshold&&farCount<CAPACITY;
      e.far=lowFar;
      if(lowFar){
        if(e.model)e.model.group.visible=false;far.push(state);farCount++;continue;
      }
      if(!e.model){e.model=state.kind==='car'?makeCarModel():makeMotorModel();scene.add(e.model.group);}
      e.model.group.visible=true;e.model.update(state);
      const useBatch=quality==='low'&&override!=='off';
      if(useBatch&&!e.lowBatch)e.lowBatch=makeLowVehicleBatch(e.model.group);
      if('detail' in e.model)e.model.detail.visible=!useBatch||squared<=14*14||(state.occupied&&state.driver!=='ai');
      e.lowBatch?.setEnabled(useBatch);
    }
    far.end();
    for(const [id,e] of actors)if(!active.has(id)){disposeActor(e);actors.delete(id);}
  }
  function dispose(){for(const e of actors.values())disposeActor(e);actors.clear();far.dispose();}
  return {update,dispose};
}
