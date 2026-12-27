import { Frame, half, pi, sides } from './joinery.ts';
import { casework, cove, downlights, drawer, plant, wallSwitch } from './common.ts';
import { appliance, mixer, plug } from './kitchen.ts';

function towel(f:Frame,key:string,ref:number,tone='linen'){
  f.carry(ref,key,'Handuk katun',[0,.059,0],()=>{
    f.soft(tone,0,.056,0,.351,.109,.242);
    for(const j of sides)f.box('cord',j*.12,.109,0,.019,.008,.229);
  });
}
/** All toilet faces are toward local +Z. The hinge is on the rear edge
 * of the independent seat, not through its bowl or flush button. */
function toilet(f:Frame,ref:number){
  f.soft('porcelain',0,.329,-.238,.431,.651,.191,true);
  f.cyl('porcelain',0,.171,.013,.341,.336,.454,true);
  f.ball('porcelain',0,.291,.107,.421,.247,.513);
  f.cyl('porcelain',0,.371,.111,.405,.057,.526,true);
  f.cyl('celadon',0,.404,.111,.312,.017,.429);
  f.bind(ref,'seat.lid','hinge','Dudukan toilet',[0,.456,.294],()=>{
    f.cyl('porcelain',0,.43,.111,.418,.044,.538);
    f.cyl('bone',0,.454,.111,.385,.031,.504);
    for(const sign of sides)f.rod('nickel',[sign*.066,.434,-.125],[sign*.146,.434,-.125],.035);
  },{effect:'toilet-seat',axis:Math.abs(f.sn)>.8?'z':'x',angle:Math.abs(f.sn)>.8?f.sn*1.49:-1.49,pivot:f.p(0,.433,-.134)});
  f.bind(ref,'flush','appliance','Siram toilet',[0,.684,-.235],()=>{
    f.soft('porcelain',0,.678,-.241,.454,.063,.209);
    f.cyl('nickel',0,.72,-.235,.094,.024);
    f.cyl('pilot',0,.736,-.235,.042,.007);
  },{effect:'flush'});
}
function vanity(f:Frame,spa=true){
  const width=spa?2.721:1.537,n=spa?2:1;
  f.box('wenge',0,.418,-.531,width,.719,.114,true);
  f.box('stone',0,.787,-.299,width,.118,.629,true);
  const unit=f.at(0,-.025,0,.226);
  casework(unit,width-.077,.512,.53);
  for(let i=0;i<n;i++){
    const x=(i-(n-1)/2)*1.237;
    const a=f.at(x,-.254,0,.847);
    a.kit('basin',0,0,0,1.095);
    mixer(a.at(0,-.249),'tap.'+i,spa?7:3,'tap',.316,.236);
    plug(a.at(0,0,0,.04),'plug.'+i,0,.653,[.346,-.028,.037]);
    if(spa){
      a.carry(12,'soap.'+i,'Sabun cair',[.438,.083,-.157],()=>a.kit('soapPump',.438,0,-.157),'soap');
    }
    for(const k of sides){
      const y=.246+k*.111;
      drawer(unit.at(x,0,0,y),'vanity.'+i+'.'+k,spa?8:0,'Laci wastafel',spa?1.201:1.367,.209,.459);
    }
    const m=f.at(x,-.542,0,1.754);
    m.lamp(spa?9:0,'mirror.'+i,'Lampu cermin',[0,0,.045],()=>{
      m.soft('light',0,0,0,1.02,1.344,.043);
      m.soft('brass',0,0,.023,.981,1.302,.041);
      m.soft('mirror',0,0,.046,.943,1.264,.027);
      m.ball('pilot',.396,-.556,.061,.025,.025,.008);
    });
  }
}
function shower(f:Frame){
  const w=1.532,d=1.947;
  f.box('marble',0,.028,0,w,.056,d,true);
  for(const i of sides)f.box('glass',i*(w/2-.011),1.187,0,.02,2.319,d-.006,true);
  f.box('glass',0,1.187,-d/2,w-.006,2.319,.026,true);
  f.box('glass',-.538,1.19,d/2,.431,2.312,.026,true);
  for(const x of [-.757,-.306,.757])f.box('brass',x,1.171,d/2,.021,2.327,.029);
  f.box('brass',.757,2.34,0,.021,.022,d);
  f.hinge(2,'shower.door','Pintu kaca pancuran',[-.196,1.14,d/2],[.747,0,d/2],1,()=>{
    f.box('glass',.212,1.177,d/2,1.026,2.247,.026,true);
    for(const z of [d/2-.057,d/2+.057])f.rod('brass',[-.197,.893,z],[-.197,1.331,z],.021);
    for(const y of [.929,1.294])f.rod('brass',[-.197,y,d/2-.068],[-.197,y,d/2+.068],.019);
    for(const y of [.247,2.051])f.box('brass',.719,y,d/2,.087,.091,.045);
  },'door',1.437);
  f.bind(3,'shower','water','Pancuran hujan',[0,2.148,0],()=>{
    f.rod('brass',[-.705,.654,0],[-.705,2.213,0],.026);
    f.rod('brass',[-.705,2.213,0],[0,2.213,0],.027);
    f.cyl('nickel',0,2.186,0,.354,.053);
    f.cyl('char',0,2.155,0,.319,.014);
    f.box('brass',-.71,1.101,0,.055,.317,.18);
    for(const y of [1.013,1.17])f.rod('nickel',[-.695,y,0],[-.615,y,0],.068);
    f.rod('nickel',[-.685,.737,0],[-.667,.392,.311],.014);
    f.rod('nickel',[-.667,.392,.311],[-.689,1.342,.386],.014);
    f.rod('nickel',[-.689,1.342,.386],[-.677,1.576,.386],.035);
  },{effect:'shower'});
  f.cyl('char',0,.059,0,.166,.007);
  for(let i=-2;i<=2;i++)f.box('nickel',.025*i,.064,0,.009,.006,.107);
}
export function bath(f:Frame){
  const tub=f.at(10.026,-6.798);
  tub.seat(6,'tub','Bak mandi',[.421,.274,0],()=>{
    tub.kit('bath',0,0,0,1,{},'porcelain');
  });
  const tap=tub.at(0,-.628,0,.624);
  tap.cyl('brass',0,-.311,0,.055,.625);
  tap.cyl('brass',0,-.608,0,.139,.038);
  mixer(tap,'tub.mixer',4,'bath',.257,.447);
  const plugFrame=tub.at(0,0,0,.131);
  plug(plugFrame,'tub.plug',5,1.025,[.835,.504,.254]);
  tub.cyl('brass',.835,.299,.254,.025,.614);
  tub.cyl('brass',.835,.018,.254,.084,.036);
  f.box('stone',10.026,1.22,-7.716,2.674,.086,.342,true);
  f.box('ambient',10.026,1.17,-7.624,2.508,.016,.044);
  for(let j=-1;j<=1;j++){
    const g=f.at(9.921+j*.201,-7.649,0,1.264);
    g.carry(12,'oils.'+j,'Sabun mandi',[0,.087,0],()=>g.kit('soapPump',0,0,0,1.022+j*.16,{glaze:j?'glaze':'celadon'}),'soap');
  }
  plant(f.at(8.582,-6.61),'palm',0,.889);
  shower(f.at(8.927,-4.494));
  vanity(f.at(11.293,-4.194,-half));
  toilet(f.at(11.432,-1.238,-half),10);
  const shelf=f.at(10.077,-.429,pi);
  shelf.box('timber',0,.988,-.129,1.498,.068,.297,true);
  for(const s of sides)towel(shelf.at(s*.301,-.123,0,1.023),'bath.towel.'+s,11,s===1?'bone':'cord');
  const panel=f.at(8.125,-2.348,half);
  downlights(panel,'light',13,'Lampu spa',f,[[9.995,3.475,-5.996],[10.311,3.475,-3.397],[9.628,3.475,-1.424]]);
  const fan=f.at(8.125,-2.718,half);
  fan.bind(14,'vent','appliance','Kipas pembuang',[0,1.21,.042],()=>{
    wallSwitch(fan);
    f.soft('bone',8.939,3.489,-4.516,.472,.056,.471);
    for(let k=-3;k<=3;k++)f.box('steel',8.939+k*.041,3.453,-4.516,.013,.012,.322);
  },{effect:'fan'});
  cove(f.at(10.014,-4.009),3.44,7.142,3.517);
}

export function service(f:Frame){
  toilet(f.at(5.369,-7.474),2);
  vanity(f.at(6.291,-5.33,-half),false);
  const hook=f.at(4.152,-5.522,half);
  hook.rod('brass',[-.317,1.343,.071],[.317,1.343,.071],.025);
  for(const s of sides)hook.rod('brass',[s*.28,1.343,0],[s*.28,1.343,.073],.014);
  hook.carry(0,'towel','Handuk tangan',[0,1.149,.089],()=>{
    hook.soft('bone',0,1.149,.089,.307,.427,.051);hook.box('cord',0,1.009,.117,.311,.022,.008);
  });
  downlights(f.at(6.43,-3.137,pi),'wc.light',0,'Lampu toilet',f,[[5.403,3.527,-5.892]]);
  const wash=f.at(8.197,-7.106);
  appliance(wash,'washer',4,.835,.893,.748);
  wash.soft('marble',0,.929,-.334,.956,.064,.789,true);
  towel(wash.at(.083,-.401,0,.963),'linen',0,'bone');
  const shelves=f.at(10.325,-7.331);
  casework(shelves,2.325,2.258,.51,'oak');
  for(let n=0;n<4;n++){
    const shelf=shelves.at(0,-.241,0,.406+.465*n);
    shelf.bind(5,'rack.'+n,'inspect','Rak serbaguna',[0,0,0],()=>{
      shelf.box('timber',0,0,0,2.249,.05,.475,true);
    },{detail:'Rak kayu untuk menyimpan kain bersih dan perlengkapan perawatan rumah.'});
    towel(shelf.at(-.667,0,0,.027),'cloth.'+n,0,n%2?'linen':'cord');
    const cleaner=shelf.at(.289+.091*n,-.041,0,.026);
    cleaner.carry(6,'cleaner.'+n,'Botol pembersih',[0,.113,0],()=>cleaner.kit('soapPump',0,0,0,1.442,{glaze:n%2?'celadon':'porcelain'}),'soap');
  }
  const counter=f.at(11.25,-5.136,-half);
  counter.box('stone',0,.842,-.263,2.767,.088,.635,true);
  for(const sign of sides)counter.box('timber',sign*1.143,.402,-.257,.065,.802,.621,true);
  const brush=counter.at(-.539,-.184,0,.887);
  brush.carry(6,'brush','Sikat pakaian',[0,.047,0],()=>{
    brush.soft('oak',0,.062,0,.188,.058,.078);
    for(let j=-3;j<=3;j++)brush.box('bone',j*.023,.019,0,.017,.037,.067);
  });
  counter.carry(6,'sponge','Spons selulosa',[.202,.925,-.349],()=>{
    counter.soft('honey',.202,.924,-.349,.148,.074,.091);
    counter.soft('olive',.202,.966,-.349,.147,.016,.091);
  });
  downlights(f.at(7.126,-3.547,half),'utility.light',0,'Lampu ruang cuci',f,[[9.16,3.489,-5.934],[9.326,3.489,-2.267]]);
}
