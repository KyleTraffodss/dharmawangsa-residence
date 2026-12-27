import type { World,V3,Entity } from '../../contract.ts';
import { Shop,both } from './workshop.ts';


// The interaction anchors retain the authored IDs and initial world poses.
// Their visual geometry is the native moving car rig, never static Pieces.
// Game-side SceneIndex owns the movable, non-colliding hit targets.
function bindHeroVehicle(world:World){
  const origin:V3=[9.46,.003,12.22];
  const at=(p:V3):V3=>[origin[0]+p[0],origin[1]+p[1],origin[2]+p[2]];
  const add=(family:number,id:string,kind:Entity['kind'],label:string,position:V3,extra:Partial<Entity>)=>{
    const e:Entity={id,zone:'EXT_CARPORT',kind,label,position:at(position),family:'EXT_CARPORT-'+String(family).padStart(2,'0'),pieces:[],...extra};
    for(const name of ['anchor','exit','pivot'] as const)if(extra[name])e[name]=at(extra[name]);
    world.entities.push(e);
  };
  for(const s of both){
    const side=s<0?'driver':'guest';
    add(3,'car.door.'+side,'hinge',s<0?'Pintu pengemudi':'Pintu penumpang',[s*.905,.839,.04],
      {pivot:[s*.84,.692,.988],angle:-s*1.04,effect:'car-door'});
    add(4,'car.seat.'+side,'seat',s<0?'Kursi pengemudi':'Kursi penumpang',[s*.394,.558,.116],
      {anchor:[s*.394,.533,.127],angle:Math.PI,exit:[s*1.453,0,.063],effect:'car'});
  }
  add(7,'car.tailgate','hinge','Pintu bagasi',[0,.802,-2.105],{axis:'x',pivot:[0,1.417,-1.481],angle:1.42,effect:'trunk'});
  add(5,'car.start','vehicle','Mesin mobil',[-.145,.946,.635],{effect:'engine',detail:'Mesin mobil yang dapat dikendarai.'});
  add(8,'car.headlights','vehicle','Lampu depan',[-.672,.933,.557],{effect:'headlight'});
  add(9,'car.horn','vehicle','Klakson',[-.389,.914,.491],{effect:'horn'});
}
function garage(world:World){
  const f=new Shop(world,'EXT_CARPORT');
  f.bind(2,'garage.light','light','Lampu garasi',[6.931,1.283,.151],()=>{
    f.box('glow',[8.045,3.483,3.21],[2.31,.043,.111]);
    f.box('darkMetal',[8.045,3.521,3.21],[2.372,.055,.154]);
    f.pad('bronze',[6.931,1.283,.123],[.14,.187,.035]);
    f.pad('glow',[6.931,1.283,.15],[.079,.123,.019]);
  },{effect:'light',initial:1});
  f.bind(2,'carport.light','light','Lampu carport',[4.345,1.23,15.391],()=>{
    for(const x of [7.15,10.44])f.post('glow',[x,3.311,12.073],.165,.036);
    f.pad('bronze',[4.345,1.23,15.391],[.144,.165,.051]);
    f.box('glow',[4.345,1.23,15.362],[.062,.123,.015]);
  },{effect:'light',initial:1});
  const unit=new Shop(world,'EXT_CARPORT',[9.736,0,.424]);
  for(const s of both)unit.box('darkMetal',[s*.765,1.02,0],[.054,2.04,.582],true);
  unit.box('darkMetal',[0,1.02,-.264],[1.527,2.04,.057],true);
  for(let i=0;i<5;i++)unit.box('walnut',[0,.046+i*.492,0],[1.519,.051,.555],true);
  for(const s of both){
    const x=s*.366;
    unit.bind(10,'garage.cabinet.'+(s>0?'east':'west'),'hinge','Lemari garasi',[x,1.054,.344],()=>{
      unit.pad('walnut',[x,1.024,.321],[.725,1.95,.056],true);
      unit.rod('bronze',[s*.049,.861,.373],[s*.049,1.196,.373],.021);
    },{pivot:[s*.727,1.024,.314],angle:s*1.54,effect:'cabinet'});
    for(let i=0;i<3;i++){
      const p:V3=[x,.214+i*.492,.028];
      unit.bind(0,'garage.case.'+s+'.'+i,'carry','Kotak penyimpanan',p,()=>{
        unit.pad(i===1?'garden.towel':'garden.canvas',p,[.555,.283,.368]);
        unit.pad('bronze',[x,p[1]+.014,.217],[.173,.057,.011]);
      },{volume:1.32});
    }
    unit.bind(0,'garage.cloth.'+s,'carry','Lap mikrofiber',[x,1.644,.05],()=>{
      unit.pad('garden.towel',[x,1.644,.05],[.324,.174,.319]);
    },{volume:.23});
  }
}
export function furnishMotorcourt(w:World){
  Object.assign(w.palette,{
    'car.enamel':{color:'#878981',roughness:.26,metalness:.62},
    'car.grille':{color:'#282a2b',roughness:.35,metalness:.52},
    'car.tyre':{color:'#1d1d1c',roughness:.86},
    'car.leather':{color:'#674935',roughness:.64},
    'car.seam':{color:'#967562',roughness:.64},
    'car.window':{color:'#425357',roughness:.16,metalness:.48,opacity:.32},
    'car.chrome':{color:'#c3c1b6',metalness:.88,roughness:.23},
    'car.stop':{color:'#852626',roughness:.27,metalness:.34},
    'car.instrument':{color:'#242828',roughness:.18,emissive:'#688c80'},
    'car.lamp':{color:'#e0e2de',emissive:'#fff2d0',roughness:.21,metalness:.18},
  });
  bindHeroVehicle(w);garage(w);
}
