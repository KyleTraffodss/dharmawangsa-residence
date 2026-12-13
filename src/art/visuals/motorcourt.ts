import type { World,V3 } from '../../contract.ts';
import { Shop,both,pi } from './workshop.ts';

/** Original model: right-hand-drive compact estate. The shell is lofted from
 * transverse sections; door leaves, hinges, seats and tailgate stay separate. */
function coachwork(f:Shop,profiles:[number,number,number,number][],m='car.enamel',solid=true){
  const vertices:V3[]=[],faces:number[][]=[];
  const shape=[[-.82,0],[-.96,.08],[-1,.28],[-1,.78],[-.955,.91],[-.82,.987],[-.56,1],[.56,1],[.82,.987],[.955,.91],[1,.78],[1,.28],[.96,.08],[.82,0]];
  const n=shape.length;
  for(const [z,bottom,top,half] of profiles){
    const b=vertices.length;
    for(const [x,y] of shape)vertices.push([x*half,bottom+y*(top-bottom),z]);
    if(b>0)for(let i=0;i<n;i++){
      const k=b+i,j=b+(i+1)%n;
      faces.push([k-n,k,j,j-n]);
    }
  }
  const end=vertices.length-n;
  faces.push(shape.map((_,i)=>i),shape.map((_,i)=>end+n-1-i));
  f.mesh(m,vertices,faces,true,solid);
}
function wheel(f:Shop,s:number,z:number){
  // Ring axis +X. Narrow sidewall rings, inner brake drum, five open spokes.
  const x=s*.828;
  f.part('car.tyre',[x,.339,z],[.673,.203,.673],false,'cylinder',[0,0,pi*.5]);
  f.ring('car.tyre',[x,.339,z],.271,.078,[0,0,pi*.5],24,8);
  f.part('car.grille',[s*.937,.339,z],[.478,.022,.478],false,'cylinder',[0,0,pi*.5]);
  f.ring('garden.steel',[s*.953,.339,z],.236,.013,[0,0,pi*.5],24);
  for(let i=0;i<5;i++){
    const a=i*pi*.4;
    f.rod('garden.steel',[s*.97,.339,z],[s*.951,.339+.226*Math.sin(a),z+.226*Math.cos(a)],.032);
    f.rod('garden.steel',[s*.966,.339+.11*Math.sin(a),z+.11*Math.cos(a)],[s*.951,.339+.226*Math.sin(a+.24),z+.226*Math.cos(a+.24)],.02);
  }
  f.part('darkMetal',[s*.982,.339,z],[.108,.037,.108],false,'cylinder',[0,0,pi*.5]);
  f.part('garden.steel',[s*1.003,.339,z],[.048,.007,.048],false,'cylinder',[0,0,pi*.5]);
}
function pane(f:Shop,a:V3,b:V3,c:V3,d:V3,_solid=true){
  // A sloped panel has a thin oriented box rather than an axis-aligned
  // windshield-sized block over the dashboard. The visual follows its
  // trapezoidal opening exactly; gameplay rays use the same orientation.
  const center=a.map((_,i)=>(a[i]+b[i]+c[i]+d[i])*.25) as V3;
  const front=Math.abs(b[0]-a[0])>Math.abs(b[2]-a[2]);
  const dy=c[1]-b[1],r=front?Math.atan2(c[2]-b[2],dy):-Math.atan2((d[0]+c[0]-a[0]-b[0])*.5,dy);
  const k=Math.cos(r),s=Math.sin(r);
  const vertices=[a,b,c,d].map(v=>{
    const x=v[0]-center[0],y=v[1]-center[1],z=v[2]-center[2];
    return (front?[x,y*k+z*s,-y*s+z*k]:[x*k+y*s,-x*s+y*k,z]) as V3;
  });
  const size=[0,1,2].map(i=>Math.max(.016,2*Math.max(...vertices.map(v=>Math.abs(v[i]))))) as V3;
  const p=f.part('car.window',center,size,true,'mesh',front?[r,0,0]:[0,0,r]);
  p.vertices=vertices;p.faces=[[0,1,2,3],[3,2,1,0]];
}
function automobile(world:World){
  const f=new Shop(world,'EXT_CARPORT',[9.46,.003,12.22]);
  coachwork(f,[[-2.229,.33,.69,.786],[-2.17,.224,.72,.86],[-1.93,.188,.727,.91],[-1.51,.157,.752,.928],[-1.113,.144,.71,.913],[-.954,.144,.396,.902],[0,.136,.348,.885],[.921,.145,.369,.895],[1.08,.154,.707,.911],[1.398,.169,.732,.923],[1.96,.18,.686,.89],[2.174,.213,.598,.826],[2.25,.34,.57,.729]]);
  coachwork(f,[[.988,.686,.928,.887],[1.38,.695,.881,.91],[1.86,.677,.844,.874],[2.19,.568,.745,.801],[2.23,.551,.684,.745]]);
  coachwork(f,[[-1.514,1.38,1.428,.634],[-1.16,1.369,1.492,.72],[-.68,1.404,1.524,.748],[.14,1.402,1.518,.737],[.566,1.37,1.465,.681]]);
  pane(f,[-.825,.901,1.114],[.825,.901,1.114],[.659,1.448,.507],[-.659,1.448,.507]);
  f.pad('car.grille',[0,.438,2.242],[1.21,.255,.051]);
  f.pad('car.chrome',[0,.56,2.274],[1.259,.016,.02]);
  f.pad('car.grille',[0,.613,2.229],[1.01,.093,.067]);
  for(let i=-8;i<=8;i++){
    f.box('car.chrome',[i*.067,.424,2.273],[.008,.183,.008]);
  }
  f.pad('car.chrome',[0,.279,2.196],[1.469,.031,.08]);
  f.pad('car.grille',[0,.641,2.277],[.114,.068,.012]);
  f.box('car.enamel',[0,.64,2.29],[.09,.013,.012]);
  f.pad('car.leather',[0,.848,.817],[1.51,.179,.34]);
  f.pad('car.grille',[0,.907,.662],[.32,.19,.044]);
  f.pad('teak',[0,.83,.639],[1.42,.042,.042]);
  f.pad('car.leather',[0,.724,.374],[.194,.136,.591]);
  f.pad('car.chrome',[0,.828,.28],[.041,.102,.042]);
  f.pad('car.leather',[0,.881,.28],[.061,.044,.078]);
  f.pad('car.leather',[0,.94,-.851],[1.502,.472,.118]);
  f.pad('car.leather',[0,.75,-.585],[1.489,.155,.48]);
  f.pad('car.tyre',[0,.753,-1.53],[1.635,.088,1.089]);
  f.pad('car.leather',[0,1.003,-.998],[1.504,.406,.088]);
  for(const s of both){
    // Wheel-arch shoulder and swept sill taper into the nose.
    f.pad('car.enamel',[s*.875,.704,1.408],[.111,.206,.865],false,[.052,0,0]);
    f.pad('car.enamel',[s*.88,.677,-1.439],[.115,.236,.822]);
    f.pad('car.enamel',[s*.677,.618,2.118],[.423,.181,.153],false,[.032,s*.354,0]);
    f.pad('car.grille',[s*.662,.655,2.203],[.409,.096,.049],false,[0,s*.35,0]);
    f.rod('car.chrome',[s*.483,.703,2.266],[s*.846,.691,2.14],.014);
    f.rod('car.chrome',[s*.564,.248,2.213],[s*.876,.251,2.062],.014);
    f.rod('car.chrome',[s*.897,.925,-1.624],[s*.872,.946,.004],.022);
    f.rod('car.grille',[s*.705,1.409,-1.432],[s*.73,1.424,-.231],.037);
    f.rod('car.grille',[s*.732,1.433,-.214],[s*.675,1.428,.511],.04);
    f.rod('car.chrome',[s*.676,1.456,.478],[s*.827,.926,1.084],.015);
    f.pad('car.grille',[s*.889,.631,-.207],[.016,.591,.011]);
    f.pad('car.chrome',[s*.925,.823,-1.011],[.028,.03,.167]);
    f.rod('car.enamel',[s*.821,.955,-2.083],[s*.665,1.401,-1.457],.142);
    for(const z of [-1.435,1.434]){
      for(let i=0;i<12;i++){
        const a=Math.PI*i/12,b=Math.PI*(i+1)/12;
        f.rod('car.grille',[s*.931,.33+.361*Math.sin(a),z+.361*Math.cos(a)],[s*.931,.33+.361*Math.sin(b),z+.361*Math.cos(b)],.027);
      }
    }
    wheel(f,s,1.434);wheel(f,s,-1.435);
    f.pad('car.tyre',[s*.874,.213,0],[.082,.125,2.152]);
    f.rod('car.chrome',[s*.912,.236,-1.086],[s*.912,.236,1.086],.024);
    f.rod('car.enamel',[s*.848,.907,1.12],[s*.656,1.45,.509],.076);
    f.rod('car.grille',[s*.862,.895,-.197],[s*.746,1.428,-.221],.109);
    f.rod('car.enamel',[s*.873,.965,-1.593],[s*.674,1.405,-1.415],.105);
    // Rear quarter light and fixed arch. The front cabin has useable doors.
    f.pad('car.enamel',[s*.847,.64,-.91],[.131,.635,1.442],true);
    f.pad('car.enamel',[s*.854,.831,-1.852],[.11,.271,.538],true);
    f.pad('car.stop',[s*.728,.773,-2.176],[.289,.122,.068]);
    f.pad('car.chrome',[s*.716,.744,-2.215],[.218,.017,.014]);
    f.rod('car.chrome',[s*.642,1.477,.422],[s*.642,1.493,-1.223],.035);
    pane(f,[s*.861,.947,-1.563],[s*.853,.947,-.249],[s*.72,1.407,-.252],[s*.71,1.397,-1.432]);
    const side=s<0?'driver':'guest';
    f.bind(3,'car.door.'+side,'hinge',s<0?'Pintu pengemudi':'Pintu penumpang',[s*.905,.839,.04],()=>{
      f.pad('car.enamel',[s*.848,.589,.409],[.114,.682,1.157],true);
      f.pad('car.leather',[s*.785,.76,.271],[.05,.292,.767]);
      f.box('car.grille',[s*.911,.557,-.151],[.006,.603,.014]);
      f.rod('car.chrome',[s*.891,.917,-.181],[s*.884,.925,.981],.028);
      f.pad('car.chrome',[s*.924,.828,.019],[.045,.035,.189]);
      f.rod('car.grille',[s*.862,.929,.833],[s*.981,.997,.822],.036);
      f.pad('car.enamel',[s*.999,1.012,.775],[.19,.098,.126]);
      f.pad('car.chrome',[s*.999,1.018,.708],[.151,.067,.012]);
      pane(f,[s*.843,.936,-.135],[s*.829,.936,1.035],[s*.665,1.416,.496],[s*.714,1.416,-.147],true);
    },{pivot:[s*.84,.692,.988],angle:-s*1.04,effect:'car-door'});
    f.bind(4,'car.seat.'+side,'seat',s<0?'Kursi pengemudi':'Kursi penumpang',[s*.394,.558,.116],()=>{
      f.pad('car.leather',[s*.394,.499,.133],[.55,.149,.564]);
      f.pad('car.leather',[s*.394,.809,-.135],[.538,.526,.138],false,[.107,0,0]);
      f.pad('car.leather',[s*.394,1.131,-.168],[.272,.183,.11]);
      for(const t of both)f.pad('car.seam',[s*.394+t*.219,.573,.15],[.043,.052,.436]);
    },{anchor:[s*.394,.533,.127],angle:pi,exit:[s*1.453,0,.063],effect:'car'});
  }
  f.bind(7,'car.tailgate','hinge','Pintu bagasi',[0,.802,-2.209],()=>{
    f.pad('car.enamel',[0,.828,-2.16],[1.221,.326,.093],true);
    f.pad('car.grille',[0,.791,-2.219],[.359,.094,.028]);
    f.pad('car.chrome',[0,.786,-2.24],[.273,.035,.023]);
    pane(f,[-.761,.981,-2.139],[.761,.981,-2.139],[.63,1.402,-1.5],[-.63,1.402,-1.5]);
    for(const s of both)f.rod('car.enamel',[s*.789,.971,-2.148],[s*.648,1.405,-1.467],.084);
    f.pad('car.stop',[0,1.393,-1.545],[.574,.029,.034]);
  },{axis:'x',pivot:[0,1.417,-1.481],angle:1.42,effect:'trunk'});
  f.bind(5,'car.start','vehicle','Mesin mobil',[-.145,.946,.635],()=>{
    f.part('car.stop',[-.145,.946,.635],[.061,.032,.061],false,'cylinder',[pi*.5,0,0]);
    f.pad('car.instrument',[-.403,.97,.656],[.261,.126,.06]);
  },{effect:'engine',detail:'Simulasi mesin saat mobil terparkir. Mobil tetap di carport.'});
  f.bind(8,'car.headlights','vehicle','Lampu depan',[-.672,.933,.557],()=>{
    for(const s of both){
      f.pad('car.lamp',[s*.668,.667,2.235],[.347,.051,.02],false,[0,s*.35,0]);
      f.pad('car.lamp',[s*.805,.648,2.184],[.039,.073,.019],false,[0,s*.35,0]);
      f.pad('car.lamp',[s*.782,.419,2.154],[.101,.05,.072]);
    }
    f.rod('car.chrome',[-.462,.89,.547],[-.682,.934,.557],.024);
    f.pad('car.lamp',[-.672,.933,.557],[.063,.037,.041]);
  },{effect:'headlight'});
  f.ring('car.tyre',[-.389,.926,.48],.168,.017,[1.18,0,0],26);
  f.bind(9,'car.horn','vehicle','Klakson',[-.389,.914,.491],()=>{
    f.pad('car.tyre',[-.389,.914,.491],[.145,.096,.054],false,[-.308,0,0]);
    for(const s of both)f.rod('car.chrome',[-.39,.916,.49],[-.39+s*.159,.947,.483],.021);
  },{effect:'horn'});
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
  automobile(w);garage(w);
}
