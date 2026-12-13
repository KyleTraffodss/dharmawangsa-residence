import type { V3,World } from '../../contract.ts';
import { both, pi, Shop } from './workshop.ts';

const garden='EXT_GARDEN',pool='EXT_POOL';
function lantern(w:World,key:string,x:number,z:number){
  const f=new Shop(w,garden,[x,0,z]);
  f.bind(1,'garden.lantern.'+key,'light','Lampu jalur',[0,.58,0],()=>{
    f.post('darkMetal',[0,.24,0],.115,.50,true);
    f.post('bronze',[0,.466,0],.148,.025);
    f.post('glow',[0,.549,0],.101,.15);
    f.post('darkMetal',[0,.642,0],.173,.042);
    for(let i=0;i<4;i++){
      const a=i*pi*.5+.36;
      f.post('bronze',[Math.cos(a)*.058,.549,Math.sin(a)*.058],.012,.15);
    }
  },{effect:'light',initial:1,detail:'Lampu jalur berpelindung perunggu. Sakelarnya berdiri sendiri.'});
}
function umbrella(w:World){
  const f=new Shop(w,garden,[-13.72,0,12.10]);
  f.post('darkMetal',[0,.046,0],.51,.085,true);
  f.post('bronze',[0,.14,0],.12,.23);
  f.post('walnut',[0,1.22,0],.055,2.46,true);
  // Rib pivots use the non-colliding telescopic shade above the head. The
  // pole and footing remain solid. The sunshade retracts vertically into its hood.
  f.bind(7,'garden.parasol','slider','Payung teras',[0,2.24,0],()=>{
    const vs:V3[]=[],fs:number[][]=[];
    const n=10;
    for(let i=0;i<n;i++){
      const a=i*pi*2/n;
      const radius=1.34;
      vs.push([0,2.45,0],[Math.cos(a)*radius,2.025,Math.sin(a)*radius],
        [Math.cos(a+pi/n)*radius*.95,2.005,Math.sin(a+pi/n)*radius*.95],
        [Math.cos(a+pi*2/n)*radius,2.025,Math.sin(a+pi*2/n)*radius],
        [Math.cos(a)*radius,1.975,Math.sin(a)*radius],[Math.cos(a+pi*2/n)*radius,1.975,Math.sin(a+pi*2/n)*radius]);
      const k=i*6;fs.push([k,k+2,k+1],[k,k+3,k+2],[k+1,k+3,k+5,k+4]);
      f.rod('bronze',[0,2.419,0],[Math.cos(a)*1.335,2.003,Math.sin(a)*1.335],.019);
    }
    for(const face of fs.slice())fs.push(face.slice().reverse());
    f.mesh('garden.canvas',vs,fs);
    f.post('bronze',[0,2.461,0],.082,.081);
    f.post('bronze',[0,2.239,0],.042,.411);
  },{effect:'parasol',travel:[0,.32,0],initial:1,detail:'Kanopi melipat mengikuti rusuk perunggu pada tiang teleskopik.'});
}
function loungers(w:World){
  for(const side of both){
    const f=new Shop(w,pool,[-12.545,0,12.1+side*.91]);
    f.bind(3,'pool.chaise.'+(side===1?'sore':'pagi'),'seat','Kursi rebah kolam',[0,.39,0],()=>{
      f.pad('teak',[0,.253,0],[2.02,.10,.75],true);
      for(const x of both)for(const z of both)f.box('walnut',[x*.845,.12,z*.285],[.086,.24,.084]);
      for(const z of both)f.box('bronze',[.0,.28,z*.374],[1.96,.019,.015]);
      f.pad('garden.canvas',[.343,.356,0],[1.292,.143,.72],true);
      f.pad('garden.canvas',[-.629,.512,0],[.704,.145,.72],true,[0,0,-.448]);
      f.pad('teak',[-.666,.428,0],[.716,.044,.745],false,[0,0,-.448]);
      f.pad('linen',[-.765,.681,0],[.218,.109,.54],false,[0,0,-.448]);
    },{anchor:[-.275,.453,0],exit:[.04,0,side*.73],angle:-pi*.5,effect:'lounger',actions:['sit','lie','stand']});
  }
  const f=new Shop(w,pool);
  f.bind(7,'pool.towel','carry','Handuk garis',[-12.02,.493,13.014],()=>{
    f.pad('garden.towel',[-12.02,.493,13.014],[.29,.13,.46]);
    for(const dz of both)f.box('garden.canvas',[-12.02,.56,13.014+dz*.153],[.289,.004,.022]);
  },{volume:.32});
  f.bind(6,'pool.float','carry','Ban apung',[-9.92,-.055,13.356],()=>{
    f.ring('garden.rubber',[-9.92,-.055,13.356],.344,.105,[0,0,0],28,8);
    f.ring('garden.canvas',[-9.92,-.007,13.356],.433,.008,[0,0,0],28);
  },{effect:'float',volume:.6});
  f.bind(4,'pool.lamp','light','Lampu kolam',[-2.56,.341,14.79],()=>{
    for(const x of [-3.8,-6.35,-8.9]){
      f.part('garden.aqua',[x,-.57,10.027],[.16,.032,.16],false,'cylinder',[pi*.5,0,0]);
      f.ring('garden.steel',[x,-.57,10.044],.089,.012,[pi*.5,0,0]);
    }
    f.pad('darkMetal',[-2.56,.33,14.79],[.14,.66,.14],true);
    f.box('garden.aqua',[-2.56,.61,14.79],[.153,.045,.153]);
    f.pad('garden.steel',[-2.56,.674,14.79],[.089,.024,.083]);
  },{effect:'light',detail:'Tiga lampu di dinding kolam, satu sakelar di sisi dek.'});
  f.bind(5,'pool.pump','appliance','Pompa sirkulasi',[-3.08,.48,14.91],()=>{
    f.pad('garden.pebble',[-3.08,.26,14.91],[.62,.52,.39],true);
    for(let i=0;i<6;i++)f.box('darkMetal',[-3.08,.11+i*.043,14.71],[.458,.019,.01]);
    f.pad('darkMetal',[-3.08,.519,14.91],[.32,.044,.19]);
    f.post('garden.aqua',[-3.08,.549,14.91],.082,.02);
  },{effect:'pump',initial:1,detail:'Pompa dek menggerakkan saringan dan riak permukaan kolam.'});
  f.bind(8,'pool.shower','water','Pancuran luar',[-12.55,2.13,15.02],()=>{
    f.post('garden.steel',[-12.55,1.103,15.54],.066,2.22,true);
    f.rod('garden.steel',[-12.55,2.2,15.54],[-12.55,2.2,15.02],.04);
    f.post('garden.steel',[-12.55,2.165,15.02],.212,.056);
    f.post('darkMetal',[-12.55,2.134,15.02],.175,.009);
    f.rod('bronze',[-12.55,1.12,15.55],[-12.55,1.12,15.4],.085);
    f.rod('bronze',[-12.55,1.12,15.4],[-12.418,1.12,15.4],.032);
    f.post('darkMetal',[-12.55,.008,15.02],.21,.016);
    for(let i=0;i<5;i++)f.box('garden.steel',[-12.55,.019,14.958+i*.03],[.141,.004,.013]);
  },{effect:'shower'});
  f.bind(9,'pool.net','carry','Serok daun',[-9.09,.036,15.675],()=>{
    f.rod('garden.steel',[-9.66,.036,15.675],[-8.58,.036,15.675],.029);
    f.ring('garden.rubber',[-8.438,.036,15.675],.142,.014);
    for(let i=-2;i<=2;i++)f.rod('garden.towel',[-8.548,.036,15.675+i*.043],[-8.328,.036,15.675+i*.043],.006);
  },{effect:'skimmer',volume:.32,detail:'Jaring bertangkai aluminium untuk mengangkat daun dari permukaan kolam.'});
  f.bind(10,'pool.glass','carry','Gelas di tepi kolam',[-12.325,.487,12.1],()=>{
    f.post('garden.cup',[-12.325,.487,12.1],.081,.145);
    f.ring('garden.steel',[-12.325,.56,12.1],.04,.003);
  },{effect:'drink',volume:.23});
}

function gardenSeats(w:World){
  const g=new Shop(w,garden);
  g.bind(3,'garden.bench','seat','Bangku taman',[2.77,.453,12.56],()=>{
    for(const side of both){
      g.box('darkMetal',[2.77,.21,12.56+side*.645],[.486,.42,.076],true);
      g.rod('darkMetal',[2.98,.37,12.56+side*.645],[3.06,.81,12.56+side*.645],.04);
    }
    for(let i=0;i<5;i++)g.pad('walnut',[2.57+i*.095,.414,12.56],[.084,.068,1.57],true);
    for(let i=0;i<3;i++)g.pad('walnut',[3.021+i*.02,.582+i*.115,12.56],[.064,.084,1.57]);
  },{anchor:[2.7,.45,12.56],exit:[1.88,0,12.56],angle:pi*.5});
  g.bind(9,'garden.table','slider','Meja kecil jati',[-12.325,.212,12.1],()=>{
    g.post('teak',[-12.325,.393,12.1],.51,.042,true);
    g.post('bronze',[-12.325,.184,12.1],.05,.37);
    g.post('darkMetal',[-12.325,.017,12.1],.315,.034);
  },{effect:'table',travel:[.25,0,0],detail:'Meja kecil bertumpu satu kaki. Geser mendekati sisi kolam atau kembalikan.'});
  // Two low reading chairs share the back garden, beyond the covered walk.
  for(const s of both){
    const f=new Shop(w,garden,[s*1.21,0,-11.732]);
    f.bind(2,'garden.chair.'+(s===1?'timur':'barat'),'seat','Kursi kebun',[0,.435,0],()=>{
      f.pad('walnut',[0,.315,0],[.78,.085,.712],true);
      f.pad('garden.canvas',[0,.416,.017],[.71,.123,.642],true);
      f.pad('garden.canvas',[0,.682,-.325],[.69,.46,.142],true,[-.144,0,0]);
      for(const i of both){
        for(const j of both)f.rod('teak',[i*.328,.015,j*.302],[i*.32,.594,j*.25],.051);
        f.pad('teak',[i*.328,.608,.005],[.078,.052,.716]);
      }
    },{angle:pi,anchor:[0,.478,.015],exit:[0,0,1.04],detail:'Kursi baca berbingkai jati dengan bantalan kanvas. Menghadap ke ruang makan dan jendela belakang.'});
  }
}
function gardenSupplies(w:World){
  const g=new Shop(w,garden);
  g.bind(5,'garden.hose','water','Selang kebun',[14.73,.853,-3.89],()=>{
    g.box('darkMetal',[15.25,.487,-3.89],[.089,.979,.103],true);
    g.rod('bronze',[15.25,.856,-3.89],[14.73,.856,-3.89],.052);
    g.post('bronze',[14.93,.921,-3.89],.043,.103);
    g.rod('bronze',[14.93,.974,-3.985],[14.93,.974,-3.78],.037);
    for(let i=0;i<4;i++)g.ring('garden.hose',[15.14-i*.052,.49,-3.89],.236,.025,[0,0,pi*.5]);
    g.rod('garden.hose',[14.981,.712,-3.887],[14.798,.846,-3.89],.042);
  },{effect:'hose',detail:'Selang pada penggulung di taman sisi timur.'});
  g.bind(6,'garden.sprinkler','water','Penyiram kebun',[3.02,.234,9.44],()=>{
    g.post('darkMetal',[3.02,.076,9.44],.092,.205);
    g.post('bronze',[3.02,.196,9.44],.146,.069);
    g.post('garden.steel',[3.02,.24,9.44],.031,.021);
  },{effect:'sprinkler'});
  g.bind(8,'garden.trowel','carry','Sekop tanam',[14.55,.063,-3.399],()=>{
    g.pad('walnut',[14.635,.063,-3.399],[.19,.043,.047]);
    g.rod('garden.steel',[14.42,.063,-3.399],[14.56,.063,-3.399],.021);
    g.part('garden.steel',[14.378,.046,-3.399],[.15,.031,.1],false,'sphere');
  },{effect:'tool',volume:.29});
}
export function furnishPatio(w:World){
  Object.assign(w.palette,{
    'garden.canvas':{color:'#e4d8be',texture:'linen',roughness:.92},
    'garden.steel':{color:'#b9b9ad',metalness:.8,roughness:.27},
    'garden.cup':{color:'#97c1c0',opacity:.36,roughness:.13},
    'garden.rubber':{color:'#cc8056',roughness:.56},
    'garden.towel':{color:'#879c99',texture:'rug',roughness:.89},
    'garden.pebble':{color:'#807e75',roughness:.73},
    'garden.hose':{color:'#416157',roughness:.59},
    'garden.aqua':{color:'#acc7c6',emissive:'#73c9e7',roughness:.32}
  });
  lantern(w,'depan',1.794,15.54);lantern(w,'pintu',-1.72,8.84);
  lantern(w,'belakang',-6.45,-10.227);lantern(w,'samping',14.522,4.131);
  gardenSeats(w);gardenSupplies(w);umbrella(w);loungers(w);
}
