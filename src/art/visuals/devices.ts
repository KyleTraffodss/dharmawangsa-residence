import * as T from 'three';
import type { ObjectState, World, Entity, Environment } from '../../contract.ts';
import type { LiveState } from '../../game/types.ts';
import { seed } from './atmosphere.ts';

type State=Record<string,LiveState>;
const clock=(hour:number)=>{
  const mins=Math.floor(hour*60)%1440;
  return String(Math.floor(mins/60)).padStart(2,'0')+':'+String(mins%60).padStart(2,'0');
};
// Three short original television loops drawn locally on the actual screen.
// No streams, codecs or internet requests. Computer pages reflect game time.
function programme(c:CanvasRenderingContext2D,mode:string,channel:number,time:number,env:Environment){
  const rng=seed(2026),w=480,h=270;
  const rect=(color:string,x:number,y:number,a:number,b:number)=>{c.fillStyle=color;c.fillRect(x,y,a,b);};
  const text=(value:string,x:number,y:number,size:number,color='#e9e2cf')=>{
    c.fillStyle=color;c.font=size+'px sans-serif';c.fillText(value,x,y);
  };
  const dot=(x:number,y:number,r:number,color:string)=>{
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
  };
  function sky(a:string,b:string){
    const g=c.createLinearGradient(0,0,0,h);
    g.addColorStop(0,a);g.addColorStop(1,b);c.fillStyle=g;c.fillRect(0,0,w,h);
  }
  if(mode==='clock'||mode==='computer'){
    rect('#202b2b',0,0,w,h);
    if(mode==='clock'){text(clock(env.hour),37,190,154,'#ffbc7a');return;}
    sky('#304943','#1f2828');rect('#cdb683',32,28,52,3);
    text(['Agenda hari ini','Catatan rumah','Jam meja'][channel],30,73,30);
    if(channel===2)text(clock(env.hour),30,201,119);
    else if(channel===1){
      text('Cuaca di taman',31,125,21);
      text({clear:'Cerah',overcast:'Berawan',rain:'Hujan'}[env.weather],31,181,47);
    }else{
      text('07:30   Sarapan di teras',31,124,22);
      text('10:00   Waktu kerja',31,161,22);
      text('16:30   Berenang',31,198,22);
    }
    return;
  }
  if(channel===0){
    sky('#476984','#efc28a');dot(327,105,32,'#f9ddaa');
    rect('#557c81',0,145,w,125);
    for(let i=0;i<170;i++){
      const x=rng()*w,y=145+rng()*127;
      rect(Math.abs(x-326)<42?'#d9bf8f':i%2?'#708b8e':'#44696f',x+Math.sin(time*1.11+i)*8,y,5+rng()*19,1.18);
    }
    const x=40+((time*3.5)%330),y=174+Math.sin(time)*1.2;
    rect('#463b31',x,y,46,4);rect('#51433b',x+18,y-47,1.4,48);
    c.fillStyle='#fff4cc';c.beginPath();c.moveTo(x+20,y-46);c.lineTo(x+21,y-4);c.lineTo(x+42,y-4);c.fill();
  }else if(channel===1){
    sky('#638481','#d5d6a5');dot(114,83,36,'#e5dda4');
    for(let i=0;i<4;i++){
      const hue=['#58755a','#435d43','#2d503b','#1c3c2f'][i];
      for(let x=-36;x<530;x+=27)dot(x,155+i*36+Math.cos(x/53+i)*19,43+rng()*23,hue);
    }
    for(let i=0;i<30;i++){
      const x=rng()*w,y=119+rng()*173;
      c.save();c.translate(x,y);c.rotate(rng()*4+Math.sin(time*.73+i)*.084);
      c.beginPath();c.ellipse(0,0,8+rng()*10,46+rng()*37,0,0,Math.PI*2);
      c.fillStyle=i%2?'#54744b':'#254b35';c.fill();rect('#709461',0,-44,1.2,95);c.restore();
    }
  }else{
    sky('#142640','#b26650');dot(127,64,20,'#ffe5b6');
    for(let i=0;i<31;i++){
      const x=i*17,y=54+rng()*140;
      rect(i%2?'#22313b':'#2b3943',x,y,39,h-y);
      for(let j=0;j<15;j++)for(let k=0;k<2;k++)if(rng()>.57)rect('#dba86b',x+4+k*8,y+6+j*9,3,4);
    }
    rect('#131b22',0,232,w,38);
    for(let j=0;j<7;j++){
      const x=(time*(16+j*3)+j*79)%500;
      rect('#f7c477',x,244,12,3);rect('#d46146',500-x,256,11,3);
    }
  }
}

function displays(world:World,materials:Record<string,T.MeshStandardMaterial>){
  const entries:{e:Entity;material:T.MeshStandardMaterial;ctx:CanvasRenderingContext2D;map:T.CanvasTexture;last:string}[]=[];
  if(typeof document!=='undefined')for(const e of world.entities){
    const material=materials['int.screen@'+e.id];
    if(!material)continue;
    const surface=document.createElement('canvas');surface.width=480;surface.height=270;
    const ctx=surface.getContext('2d',{alpha:false});if(!ctx)continue;
    const map=new T.CanvasTexture(surface);map.colorSpace=T.SRGBColorSpace;
    map.name='Siaran rumah • '+e.id;
    material.emissiveMap=map;material.emissive.setHex(0xffffff);material.emissiveIntensity=0;
    entries.push({e,material,ctx,map,last:''});
  }
  return {
    update(time:number,states:State,env:Environment,camera:T.PerspectiveCamera){
      for(const d of entries){
        const {e,material,map,ctx}=d,s=states[e.id];if(!s)continue;
        const mode=e.effect??'tv',channel=s.channel??0;
        material.emissiveIntensity=mode==='clock'?.88:s.current*1.13;
        if(material.emissiveIntensity<.001)continue;
        if(camera.position.distanceToSquared(tmp.fromArray(e.position))>360&&d.last)continue;
        const frame=channel+'/'+(mode==='tv'?Math.floor(time*8):clock(env.hour)+env.weather);
        if(d.last===frame)continue;
        programme(ctx,mode,channel,time,env);map.needsUpdate=true;d.last=frame;
      }
    },
    dispose(){for(const e of entries)e.map.dispose();}
  };
}
const tmp=new T.Vector3();
function hearth(scene:T.Scene,world:World){
  const e=world.entities.find(e=>e.effect==='fireplace');
  const p=world.pieces.find(part=>part.parent===e?.id&&part.material.startsWith('int.pilot@'));
  if(!e||!p)return null;
  const mat=new T.ShaderMaterial({
    name:'Perapian linear',transparent:true,depthWrite:false,side:T.DoubleSide,
    uniforms:{time:{value:0},heat:{value:0}},vertexShader:`
      varying vec2 q;
      void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,fragmentShader:`
      varying vec2 q;
      uniform float time,heat;
      void main(){
        float x=q.x*53.+.52*sin(q.y*9.+time*1.85);
        float height=.45+.16*sin(x+time*2.23)+.17*cos(2.34*x-time*1.53)+.08*cos(time*3.+5.2*x);
        height*=.33+heat*.67;
        float a=1.-smoothstep(height-.31,height+.1,q.y);
        gl_FragColor=vec4(mix(vec3(2.6,1.36,.24),vec3(1.9,.18,.02),q.y*1.38),a*heat*.95);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const g=new T.PlaneGeometry(p.size[0]*.982,.233);
  const m=new T.Mesh(g,mat);m.name='Nyala perapian';m.position.fromArray(p.position);
  m.rotation.fromArray([...(p.rotation??[0,0,0]),'XYZ']);m.translateY(.109);m.translateZ(.026);
  m.visible=false;scene.add(m);
  return {
    update(t:number,states:State){
      mat.uniforms.time.value=t;
      mat.uniforms.heat.value=states[e.id]?.current??0;m.visible=mat.uniforms.heat.value>.02;
    },
    dispose(){scene.remove(m);g.dispose();mat.dispose();}
  };
}
function plumbing(scene:T.Scene,world:World){
  const group=new T.Group();group.name='Air • saluran rumah';scene.add(group);
  const material=new T.MeshStandardMaterial({name:'Pancuran',color:0x94c8d2,transparent:true,opacity:.61,roughness:.17,metalness:.03,depthWrite:false});
  const waterline=new T.MeshStandardMaterial({name:'Permukaan air',color:0x7bb6be,transparent:true,opacity:.51,roughness:.12,depthWrite:false});
  const stream=new T.CylinderGeometry(.008,.009,1,8);
  const droplets=new T.SphereGeometry(1,6,4);
  const dirt=new T.MeshBasicMaterial({transparent:true,color:0x304b3b,opacity:.26,depthWrite:false});
  const nozzleMat=new T.MeshStandardMaterial({color:0x86664a,roughness:.33,metalness:.65});
  const jet=new T.CylinderGeometry(.027,.019,.167,12);
  const unit=new T.Object3D();
  const flows:( (t:number,state:State,dt:number)=>void )[]=[];
  const geo:T.BufferGeometry[]=[];
  for(const e of world.entities){
    if(e.kind!=='water')continue;
    const fx=e.effect??'',pos=tmp.clone().fromArray(e.position);
    if(fx==='sink'||fx==='drain'){
      const kitchen=e.zone==='GF_KITCHEN',tub=/tub|bath|bak/i.test(e.id.split('.int.').pop()??'');
      const g=kitchen?new T.PlaneGeometry(.69,.427):new T.CircleGeometry(1,32);
      const level=new T.Mesh(g,waterline);group.add(level);geo.push(g);
      level.name='Isi • '+e.id;level.rotation.x=-Math.PI/2;level.position.copy(pos);
      if(!kitchen)level.scale.set(tub?.723:.159,tub?.343:.204,1);
      flows.push((_t,states)=>{
        const fill=states[e.id]?.fill??0;level.visible=fill>.013;
        level.position.y=pos.y+fill*(kitchen?.168:tub?.388:.102);
      });
    }else if(fx==='tap'||fx==='bath'){
      const drain=world.entities.filter(d=>d.zone===e.zone&&d.effect==='sink')
        .sort((a,b)=>pos.distanceToSquared(tmp.fromArray(a.position))-pos.distanceToSquared(tmp.fromArray(b.position)))[0];
      const depth=drain?Math.max(.1,pos.y-drain.position[1]):.369;
      const m=new T.Mesh(stream,material);m.name='Aliran • '+e.id;
      m.position.copy(pos);group.add(m);
      flows.push((t,states)=>{
        const k=states[e.id]?.current??0;
        const h=depth-(drain?states[drain.id]?.fill??0:0)*(fx==='bath'?.36:.137);
        m.visible=k>.02;m.position.y=pos.y-h*.5;
        const thickness=(.34+k*.87)*(.98+.05*Math.sin(t*28));
        m.scale.set(thickness,h,thickness);
      });
    }else if(['sprinkler','shower','hose'].includes(fx)){
      const hose=fx==='hose',sprinkler=fx==='sprinkler';
      const count=hose?68:sprinkler?185:125;
      const spray=new T.InstancedMesh(droplets,material,count);spray.frustumCulled=false;
      spray.instanceMatrix.setUsage(T.DynamicDrawUsage);
      spray.name='Tetes • '+e.id;group.add(spray);
      const rng=seed(41);
      const drops=Array.from({length:count},()=>({a:rng()*Math.PI*2,u:rng(),d:rng()}));
      const tip=hose?new T.Mesh(jet,nozzleMat):null;
      if(tip){tip.name='Nosel selang';group.add(tip);}
      const stain=hose||sprinkler?new T.Mesh(new T.CircleGeometry(1,28),dirt):null;
      if(stain){stain.rotation.x=-Math.PI/2;group.add(stain);geo.push(stain.geometry);}
      let damp=0;
      flows.push((t,states,dt)=>{
        const s=states[e.id],k=s?.current??0;
        const yaw=[0,-.77,.77][(s?.channel??0)%3];
        const distance=.53+k*1.07;
        if(tip){
          tip.rotation.set(0,yaw,Math.PI*.5-.05,'YXZ');
          tip.position.copy(pos);tip.translateY(.076);
        }
        if(stain){
          damp=T.MathUtils.clamp(damp+(k>.05?.54:-.05)*dt,0,1);
          stain.visible=damp>.02;stain.scale.setScalar((hose?.36:.77)*Math.sqrt(damp));
          stain.position.set(pos.x-(hose?Math.cos(yaw)*distance:0),hose?.006:.016,pos.z+(hose?Math.sin(yaw)*distance:0));
        }
        spray.visible=k>.015;if(!spray.visible)return;
        for(let i=0;i<count;i++){
          const r=drops[i],u=(r.u+t*(hose?1.87:sprinkler?1.22:1.64))%1;
          let x=0,z=0,y=0;
          if(hose){
            x=-Math.cos(yaw)*(.139+distance*u);z=Math.sin(yaw)*(.139+distance*u);
            y=u*.36*(1-u)-pos.y*u*u;
          }else if(sprinkler){
            const radius=(.74+r.d*.26)*u*distance;
            x=Math.cos(r.a+t*.54)*radius;z=Math.sin(r.a+t*.54)*radius;
            y=4*u*(1-u)*(.184+.46*k)-pos.y*u;
          }else{
            const radius=(.04+u*.089)*Math.sqrt(r.d);
            x=Math.cos(r.a)*radius;z=Math.sin(r.a)*radius;
            y=-(pos.y-(e.zone.startsWith('L2_')?3.865:.018))*u*(.48+.52*u);
          }
          const size=.003+k*(hose?.009:.003);
          unit.position.set(pos.x+x,pos.y+y,pos.z+z);
          unit.scale.set(size,size*(hose?1.23:sprinkler?1.8:5),size);
          unit.updateMatrix();spray.setMatrixAt(i,unit.matrix);
        }
        spray.instanceMatrix.needsUpdate=true;
      });
    }
  }
  return {
    update(t:number,state:State,dt:number){for(const f of flows)f(t,state,dt);},
    dispose(){
      group.traverse(m=>{if(m instanceof T.InstancedMesh)m.dispose();});
      scene.remove(group);
      for(const g of [stream,droplets,jet,...geo])g.dispose();
      for(const m of [material,waterline,dirt,nozzleMat])m.dispose();
    }
  };
}
export function devices(scene:T.Scene,world:World,materials:Record<string,T.MeshStandardMaterial>){
  const screens=displays(world,materials),fire=hearth(scene,world),flow=plumbing(scene,world);
  return {
    update(t:number,dt:number,env:Environment,cam:T.PerspectiveCamera,states?:Record<string,ObjectState>){
      if(!states)return;
      screens.update(t,states,env,cam);fire?.update(t,states);flow.update(t,states,dt);
    },
    dispose(){flow.dispose();fire?.dispose();screens.dispose();}
  };
}
