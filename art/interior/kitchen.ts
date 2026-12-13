import { Frame, half, pi, sides } from './joinery.ts';
import { casework, chair, drawer, mug, wallSwitch } from './common.ts';

/** A mixer with its true outlet as the water simulation anchor. */
export function mixer(f:Frame,key:string,ref:number,fx:'tap'|'bath'='tap',height=.336,reach=.255){
  const r=.063;
  f.bind(ref,key,'water',fx==='bath'?'Keran bak mandi':'Keran air',[0,height-.066,reach],()=>{
    f.cyl('brass',0,.017,0,.076,.034);
    f.cyl('nickel',0,(height-r)*.5,0,.037,height-r);
    let a:[number,number,number]=[0,height-r,0];
    for(let i=1;i<=5;i++){
      const b:[number,number,number]=[0,height-r+r*Math.sin(i*pi/10),r-r*Math.cos(i*pi/10)];
      f.rod('nickel',a,b,.037);a=b;
    }
    f.rod('nickel',a,[0,height,reach],.037);
    f.cyl('nickel',0,height-.024,reach,.046,.086);
    f.cyl('char',0,height-.068,reach,.031,.006);
    f.rod('brass',[0,height*.34,0],[.073,height*.34,0],.042);
    f.rod('brass',[.064,height*.34,0],[.064,height*.34+.092,-.016],.015);
  },{effect:fx});
}
/** Basin plug points are separate controls. A side-mounted brass lever
 * remains reachable when the water obscures the underside of a basin. */
export function plug(f:Frame,key:string,ref:number,s=1,side?:[number,number,number]){
  f.bind(ref,key,'water','Sumbat pembuangan',[0,.015,0],()=>{
    f.cyl('char',0,.004,0,s*.104,.008);
    f.cyl('nickel',0,.012,0,s*.079,.014);
    if(side){const [x,y,z]=side;f.cyl('brass',x,y,z,.058,.028);f.cyl('nickel',x,y+.027,z,.038,.026);}
  },{effect:'sink'});
}
function food(f:Frame,key:string,ref:number,k:number){
  const tones=['apple','sage','orange'];
  f.carry(ref,key,['Tomat','Apel hijau','Jeruk'][k%3],[0,.051,0],()=>{
    f.ball(tones[k%3],0,.048,0,.104,.096,.103);
    f.rod('olive',[0,.085,0],[.004,.106,.007],.007);
    f.ball('leafLight',.015,.099,.006,.029,.008,.018);
  },'food');
}
function bottle(f:Frame,key:string){
  f.carry(2,key,'Botol sari buah',[0,.126,0],()=>{
    f.cyl('celadon',0,.095,0,.092,.189);
    f.cyl('paper',0,.096,0,.094,.077);
    f.cyl('orange',0,.116,0,.095,.012);
    f.ball('celadon',0,.19,0,.091,.053,.091);
    f.cyl('celadon',0,.221,0,.044,.052);
    f.cyl('brass',0,.251,0,.047,.028);
  },'drink');
}
function fridge(f:Frame){
  casework(f,.995,2.296,.731,'steel',.048);
  f.box('porcelain',0,1.148,-.673,.882,2.188,.026);
  for(const h of [.241,.594,.949,1.364,1.791,2.033]){
    f.box('glass',0,h,-.336,.884,.029,.582,true);
    f.box('nickel',0,h,-.043,.883,.038,.017);
  }
  for(let i=0;i<3;i++){
    bottle(f.at(-.256+i*.159,-.183,0,.965),'juice.'+i);
    food(f.at(-.254+i*.206,-.189,0,1.379),'cold.food.'+i,2,i);
  }
  f.carry(2,'milk','Susu segar',[.22,.745,-.219],()=>{
    f.box('bone',.22,.743,-.219,.144,.268,.111);
    f.box('slateBlue',.22,.714,-.219,.146,.072,.114);
    f.cyl('celadon',.25,.885,-.214,.046,.026);
  },'drink');
  for(const x of [-.184,.174]){
    f.carry(2,'chilled.'+x,'Wadah makanan',[x,.323,-.261],()=>{
      f.soft('celadon',x,.313,-.261,.294,.115,.199);
      f.soft('olive',x,.379,-.261,.303,.022,.207);
    },'food');
  }
  f.hinge(1,'fridge','Kulkas',[.347,1.217,.103],[-.467,0,.025],-1,()=>{
    f.soft('steel',0,1.148,.031,.988,2.277,.083,true);
    f.cyl('char',.358,1.163,.142,.033,1.352);
    for(const h of [.521,1.805])f.box('char',.358,h,.098,.034,.031,.103);
    f.soft('ink',.041,1.428,.078,.173,.244,.016);
    f.box('pilot',.041,1.452,.088,.089,.007,.008);
    f.box('light',.431,1.149,-.021,.023,2.017,.016);
  },'fridge',1.771);
  f.box('walnut',0,2.681,-.339,.995,.773,.672,true);
}
/** Cavity with a real front leaf. Cycles bind to the moving door itself so
 * the runtime can lock out heating until the door has been closed. */
export function appliance(f:Frame,key:'oven'|'microwave'|'dishwasher'|'washer',ref:number,w:number,h:number,d:number){
  const dish=key==='dishwasher',micro=key==='microwave',laundry=key==='washer';
  const title={oven:'Oven',microwave:'Microwave',dishwasher:'Mesin cuci piring',washer:'Mesin cuci'}[key];
  casework(f,w,h,d,dish||laundry?'steel':'char',.047);
  f.box('ink',0,h/2,-d+.054,w-.103,h-.109,.018,true);
  if(laundry){
    const disc=f.cyl('steel',0,h*.445,-.293,w*.649,.393,w*.649);disc.rotation=[half,0,0];
    f.soft('linen',0,h*.388,-.094,w*.424,.144,.123);
  }else{
    const rows=dish?[.198,.458]:micro?[.101]:[.154,.342];
    for(const y of rows){
      f.box('steel',0,y,-d/2,w-.099,.019,d-.107,true);
      for(let i=-3;i<=3;i++)f.rod('nickel',[i*w*.113,y+.018,-d+.087],[i*w*.113,y+.018,-.071],.01);
      if(dish)for(let i=-2;i<=2;i++)f.rod('nickel',[i*w*.124,y,-.142],[i*w*.124,y+.123,-.181],.009);
    }
  }
  const draw=()=>{
    if(laundry){
      f.box('porcelain',0,h*.493,.012,w-.013,h-.013,.049,true);
      for(const [m,a,z] of [['char',.708,.061],['nickel',.615,.077],['ink',.541,.086]] as const){
        const q=f.cyl(m,0,h*.423,z,w*a,.038,w*a);q.rotation=[half,0,0];
      }
      f.soft('slate',0,h*.893,.049,w*.91,.089,.031);
    }else{
      f.soft(dish?'steel':'ink',0,h/2,.014,w-.016,h-.015,.042,true);
      if(!dish)f.box('screen',0,h*.427,.042,w-.101,h*.67,.017);
      f.rod('nickel',[-w*.38,h*.747,.091],[w*.38,h*.747,.091],.026);
      for(const side of sides)f.rod('nickel',[side*w*.347,h*.747,.03],[side*w*.347,h*.747,.089],.023);
    }
    f.box('pilot',0,h*.897,.068,w*.128,.013,.007);
    for(const side of sides)f.ball('steel',side*w*.347,h*.897,.065,.051,.051,.031);
  };
  if(micro||laundry)f.hinge(ref,key,title,[w*.317,h*.716,.094],[-w*.473,0,.019],-1,draw,key,1.702);
  else f.bind(ref,key,'hinge',title,[0,h*.747,.091],draw,{effect:key,axis:'x',angle:1.471,pivot:f.p(0,.034,.021)});
}
function cupboard(f:Frame,key:string,w:number,h:number,d:number,side:number,ref=3){
  casework(f,w,h,d,'walnut',.029);
  f.box('oak',0,h*.5,-d*.499,w-.056,.025,d-.034,true);
  const y=h*.5+.013;
  f.carry(0,key+'.china','Mangkok keramik',[0,y+.043,-.128],()=>f.kit('bowl',0,y,-.128,.623,{celadon:'porcelain'}));
  mug(f.at(-w*.159,-d*.479,0,.032),key+'.mug',0);
  f.hinge(ref,key,'Lemari dapur',[-side*w*.337,h*.31,.051],[side*(w/2-.014),0,0],side,()=>{
    f.box('timber',0,h/2,.004,w-.009,h-.009,.031,true);
    f.box('brass',-side*w*.353,h*.307,.045,.018,.186,.049);
  });
}
function cooktop(f:Frame){
  f.bind(7,'hob','appliance','Kompor induksi',[0,.019,.161],()=>{
    f.soft('ink',0,.012,0,.91,.028,.539,true);
    for(const x of [-.219,.219])for(const z of [-.114,.105]){
      f.cyl('pilot',x,.029,z,.204,.006);
      f.cyl('char',x,.034,z,.193,.005);
    }
    for(let k=0;k<4;k++)f.box('steel',(k-1.5)*.061,.03,.236,.033,.005,.013);
  },{effect:'cooktop'});
  const pan=f.at(-.213,.107,.328,.039);
  pan.carry(13,'pan','Wajan kecil',[.073,.038,0],()=>{
    pan.cyl('char',0,.032,0,.228,.064);
    pan.cyl('slate',0,.064,0,.214,.009);
    pan.rod('bark',[.098,.043,0],[.354,.079,0],.038);
  },'pot');
}
function coffeeStation(f:Frame){
  f.bind(15,'espresso','appliance','Mesin kopi',[0,.295,.167],()=>{
    f.soft('char',0,.21,-.05,.358,.417,.221,true);
    f.soft('steel',0,.354,.105,.369,.136,.175);
    f.soft('steel',0,.035,.097,.369,.067,.203);
    f.cyl('brass',0,.272,.121,.076,.052);
    f.box('pilot',0,.358,.195,.109,.012,.006);
    f.cyl('slate',0,.46,-.041,.208,.086);
    f.cyl('bark',0,.516,-.041,.218,.028);
  },{effect:'coffee'});
  mug(f.at(0,.125,.231,.071),'espresso.cup',0);
}
function kettle(f:Frame){
  f.carry(16,'kettle','Ketel listrik',[0,.123,0],()=>{
    f.cyl('steel',0,.106,0,.171,.208);
    f.cyl('char',0,.218,0,.176,.022);
    f.ball('brass',0,.238,0,.039);
    f.rod('steel',[-.069,.148,0],[-.135,.216,0],.048);
    f.rod('char',[.061,.193,0],[.143,.192,0],.021);
    f.rod('char',[.143,.192,0],[.143,.061,0],.021);
    f.rod('char',[.143,.061,0],[.066,.057,0],.021);
  },'kettle');
}
function island(f:Frame){
  // Negative-Z service front faces oven, positive-Z overhang for knees.
  for(const sign of sides)f.box('marble',sign*1.84,.472,0,.095,.944,1.193,true);
  f.box('walnut',0,.431,.288,3.609,.862,.084,true);
  f.box('wenge',0,.057,-.093,3.54,.114,.698,true);
  const counter=(x:number,z:number,w:number,d:number)=>f.box('marble',x,.921,z,w,.098,d,true);
  // 0.72 × 0.46 m genuine opening. Level, drain and faucet are independently targetable.
  counter(-1.4085,0,.956,1.193);
  counter(.8385,0,2.097,1.193);
  counter(-.57,-.46825,.72,.2565);
  counter(-.57,.35825,.72,.4765);
  f.box('steel',-.57,.738,-.11,.72,.033,.46,true);
  for(const sign of sides){
    f.box('steel',-.57+sign*.353,.852,-.11,.014,.209,.46);
    f.box('steel',-.57,.852,-.11+sign*.223,.72,.209,.014);
  }
  mixer(f.at(-.57,.226,pi,.972),'mixer',5,'tap',.321,.339);
  plug(f.at(-.57,-.11,0,.755),'plug',6,1,[.347,.231,.351]);
  for(let i=0;i<3;i++)chair(f.at((i-1)*1.037,1.001,pi),'stool.'+i,12,'counterStool');
  const run=f.at(0,-.536,pi,.116);
  for(const side of sides){
    casework(run.at(side*1.341,0),.891,.752,.761);
    for(let k=0;k<2;k++)drawer(run.at(side*1.341,0,0,.205+k*.348),'island.'+side+'.'+k,4,'Laci pulau dapur',.809,.325,.641);
  }
  f.box('timber',0,.502,-.49,1.796,.734,.095,true);
  const board=f.at(.662,-.102,.103,.974);
  board.bind(19,'cutting','appliance','Talenan',[0,.021,0],()=>{
    board.soft('oak',0,.019,0,.524,.038,.381,true);
    board.soft('bark',.039,.02,0,.47,.016,.389);
    board.rod('steel',[.192,.047,-.117],[.192,.047,.038],.019);
    board.rod('bark',[.192,.047,.034],[.192,.047,.145],.026);
  },{effect:'board',detail:'Talenan kayu bersih untuk menyiapkan bahan masakan.'});
  for(let k=0;k<3;k++)food(board.at(-.109+.104*k,.076*Math.cos(k*3),0,.039),'produce.'+k,14,k);
  const pot=f.at(1.431,.064,0,.974);
  pot.carry(13,'pot','Panci',[0,.086,0],()=>{
    pot.cyl('nickel',0,.079,0,.277,.153);
    pot.cyl('char',0,.155,0,.261,.013);
    for(const sign of sides)pot.rod('char',[sign*.127,.096,0],[sign*.213,.096,0],.039);
  },'pot');
}
export function kitchen(f:Frame){
  fridge(f.at(-1.794,-7.154));
  const wall=f.at(.66,-7.188);
  wall.box('marble',0,1.657,-.668,3.913,1.599,.061);
  wall.box('marble',0,.891,-.323,3.917,.066,.72,true);
  wall.box('bark',0,.056,-.348,3.859,.109,.571,true);
  const mod=.976;
  for(let i=0;i<4;i++){
    const m=wall.at((i-1.5)*mod,0,0,.111);
    if(i===0)appliance(m,'dishwasher',10,.956,.744,.684);
    else if(i===3)cupboard(m,'pots',.971,.745,.671,1);
    else{
      casework(m,.971,.745,.679);
      for(let k=0;k<3;k++)drawer(m.at(0,0,0,.144+k*.227),'drawer.'+i+'.'+k,4,'Laci dapur',.89,.207,.586);
    }
  }
  for(const side of sides){
    cupboard(wall.at(side*1.438,-.283,0,1.788),'upper.'+side,.994,.901,.399,side);
    wall.box('walnut',side*1.438,2.872,-.483,.996,.357,.402,true);
  }
  const tower=f.at(3.119,-7.141);
  tower.box('timber',0,.193,-.294,.994,.386,.596,true);
  appliance(tower.at(0,0,0,.388),'oven',8,.982,.749,.702);
  appliance(tower.at(0,0,0,1.146),'microwave',9,.982,.548,.702);
  cupboard(tower.at(0,-.029,0,1.712),'tall',.984,.946,.677,1);
  tower.box('walnut',0,2.866,-.343,.981,.412,.682,true);
  wall.bind(11,'hood','appliance','Pengisap asap',[0,1.876,-.067],()=>{
    wall.soft('steel',0,1.887,-.364,1.571,.116,.589,true);
    wall.box('steel',0,2.479,-.529,.544,1.074,.247);
    for(let i=0;i<13;i++)wall.box('char',0,1.825,-.1-.039*i,1.173,.008,.014);
    wall.box('pilot',.588,1.874,-.067,.117,.008,.009);
  },{effect:'hood'});
  cooktop(wall.at(0,-.333,0,.925));
  coffeeStation(wall.at(-1.318,-.278,0,.925));
  kettle(wall.at(1.271,-.267,0,.925));
  const block=f.at(.63,-4.631);
  island(block);
  const power=f.at(3.881,-3.215,-half);
  power.lamp(17,'light','Lampu kerja dapur',[0,1.21,.03],()=>{
    for(let i=0;i<3;i++){
      const x=(i-1)*1.101,y=2.108+.068*(i%2);
      block.ball('light',x,y,0,.189);
      block.cyl('brass',x,y+.083,0,.237,.074);
      block.rod('brass',[x,y+.111,0],[x,3.564,0],.009);
      block.cyl('brass',x,3.531,0,.109,.048);
    }
    for(const side of sides)wall.box('light',side*1.429,1.774,-.388,.939,.022,.036);
    wallSwitch(power);
  });
  const bin=f.at(3.394,-5.372);
  bin.cyl('steel',0,.313,0,.381,.619,.381,true);
  bin.cyl('char',0,.629,0,.364,.019);
  bin.bind(18,'bin','hinge','Tempat sampah',[0,.673,.151],()=>{
    bin.cyl('slate',0,.664,0,.392,.048,.392,true);
  },{effect:'bin',axis:'x',angle:-1.214,pivot:bin.p(0,.652,-.181)});
}
