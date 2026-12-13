/** Arrival, grand salon, family salon and dining terrace. */
import { Frame, pi, half, sides } from './joinery.ts';
import { art, book, casework, chair, cove, curtains, downlights, drawer, mug, plant, rug, slats, sofa, tableLamp, thermostat, vase, wallSwitch } from './common.ts';

export function foyer(f:Frame){
  // Floating stairs / high glass are architectural. This grouping deliberately
  // leaves the door swing, stair landing and the whole central axis clear.
  const console=f.at(-3.42,1.79,half);
  casework(console.at(0,0,0,.602),1.678,.237,.432,'walnut',.025);
  console.soft('stone',0,.872,-.211,1.736,.066,.492,true);
  for(const side of sides){
    console.box('bark',side*.701,.304,-.221,.084,.608,.395,true);
    console.box('brass',side*.701,.049,-.222,.092,.054,.399);
    drawer(console.at(side*.407,0,0,.715),'console.'+side,4,'Laci konsol',.794,.17,.367);
  }
  console.carry(7,'bowl','Mangkuk seladon',[.167,.957,-.198],()=>console.kit('bowl',.167,.906,-.198));
  vase(console.at(-.503,-.215,0,.906),'orchid',0,true,1.12);
  art(f.at(-3.863,1.76,half,1.854),'arrival.art',0,1.28,1.44,1);
  chair(f.at(-2.668,6.115,pi),'bench',6,'ottoman');
  plant(f.at(-3.241,.417),'leaves',5,.966);
  const greens=[[2.163,1.132,1.003],[2.749,2.241,.728],[2.175,3.555,.359]];
  for(const [i,[x,z,s]] of greens.entries()){
    const a=f.at(x,z,i*1.793,.254);
    a.bind(5,'understair.'+i,'inspect','Tanaman di bawah tangga',[0,.641*s,0],()=>{
      a.kit('heliconia',0,0,0,s,i%2?{leaf:'leafLight',leafLight:'leaf'}:{});
    },{detail:'Helikonia ditanam langsung di bak batu sepanjang sisi tangga.'});
  }
  const lamp=f.at(-3.874,2.764,half);
  lamp.lamp(3,'lantern','Susunan lampu rotan',[0,1.21,.034],()=>{
    const g=f.at(-.05,3.188);
    for(let i=0;i<4;i++){
      const a=i*2.104,r=.336-i*.03,x=r*Math.cos(a),z=r*Math.sin(a),y=5.924-.688*i,s=1.398-.158*i;
      g.ball('light',x,y,z,.217*s);
      g.rod('brass',[x,7.334,z],[x,y+.076,z],.008);
      g.cyl('brass',x,y+.098,z,.064,.088);
      g.kit('pendant',x,y,z,s);
    }
    g.cyl('brass',0,7.337,0,1.071,.051);
    wallSwitch(lamp);
  });
  cove(f.at(-.062,3.379),7.361,6.01,7.366);
}

function media(f:Frame,up:boolean){
  const h=up?3.472:7.331,w=up?4.1:6.02;
  f.box(up?'walnut':'stone',0,h/2,0,w,h,.04,true);
  if(!up){
    for(const side of sides){
      slats(f.at(side*2.398,.044),1.219,h-.022,15);
      f.box('brass',side*1.695,h/2,.026,.011,h,.015);
      f.box('ambient',side*1.769,h/2,.049,.012,h-.1,.015);
    }
    art(f.at(0,.078,0,3.854),'wall.art',14,1.977,2.297,0);
  }else{
    for(let i=-2;i<=2;i++)f.box(i%2?'stone':'marble',i*.589,h/2,.037,.585,h,.032);
    for(const side of sides)slats(f.at(1.737*side,.039),.532,h-.03,7);
  }
  const y=up?1.542:1.778,wTV=up?1.904:2.204;
  f.bind(up?2:4,'tv','screen','Televisi',[0,y,.139],()=>{
    f.soft('ink',0,y,.096,wTV,wTV*.5625,.069,true);
    f.box('screen',0,y,.133,wTV-.029,wTV*.5625-.028,.008);
    f.box('pilot',wTV*.439,y-wTV*.282,.137,.014,.005,.005);
  },{effect:'tv'});
  if(!up){
    f.soft('stone',0,.341,.352,5.813,.222,.634,true);
    f.box('wenge',0,.158,.254,5.457,.232,.406,true);
    f.bind(6,'hearth','appliance','Perapian linear',[0,.727,.178],()=>{
      f.box('ink',0,.706,.112,2.734,.41,.192,true);
      f.box('char',0,.707,.214,2.622,.318,.022);
      f.box('pilot',0,.579,.241,2.487,.042,.034);
      for(let k=0;k<25;k++)f.ball(k%2?'slate':'bark',(k-12)*.099,.551+Math.sin(k*7)*.017,.253,.121,.066,.105);
    },{effect:'fireplace'});
    vase(f.at(-2.149,.37,0,.453),'earth',0,false,1.25);
    vase(f.at(1.92,.393,0,.453),'vessel',0,true,1.35);
  }else{
    const unit=f.at(0,.512,0,.148);
    casework(unit,3.696,.423,.445);
    for(let i=0;i<4;i++){
      drawer(unit.at((i-1.5)*.904,0,0,.209),'console.'+i,8,'Laci rak televisi',.893,.341,.378);
    }
    vase(f.at(-1.431,.267,0,.571),'stoneware',7,false,.894);
  }
}
function coffee(f:Frame,up=false){
  f.bind(up?0:3,'lowTable','slider','Meja kopi',[0,.404,0],()=>{
    for(const sign of sides){
      f.box('walnut',sign*.46,.171,0,.214,.327,.596,true);
      f.box('brass',sign*.46,.012,0,.22,.023,.602);
    }
    f.soft(up?'timber':'marble',0,.373,0,1.556,.101,.868,true);
  },{effect:'table',travel:f.v(0,0,.285),detail:'Dua kaki kenari menyangga daun meja bertepi tumpul.'});
  const table=f.at(0,0,0,.425);
  book(table.at(-.294,.121,.176),'journal',up?7:11,'slateBlue','Jurnal desain');
  mug(table.at(.457,.164,-.132),'cup',up?7:12);
  vase(table.at(.24,-.179),'flowers',up?7:0,true,.665);
  const remote=table.at(-.538,-.172,-.243);
  remote.carry(up?7:5,'remote','Remote TV',[0,.016,0],()=>{
    remote.soft('ink',0,.014,0,.056,.028,.174);
    remote.cyl('terra',-.012,.031,-.064,.012,.007);
    remote.cyl('steel',0,.03,-.019,.038,.006);
    for(let j=0;j<3;j++)remote.box('cord',0,.031,.018+j*.017,.032,.005,.008);
  },'remote');
}
export function living(f:Frame){
  media(f.at(-11.868,3.376,half),false);
  rug(f.at(-8.469,3.491),4.622,4.862);
  sofa(f.at(-6.604,3.492,-half,.024),'long',3,13);
  sofa(f.at(-8.538,1.192,0,.023),'short',2,13);
  chair(f.at(-9.981,5.695,2.367,.022),'side',2,'armchair');
  chair(f.at(-7.848,5.553,pi,.023),'foot',2,'ottoman');
  coffee(f.at(-8.461,3.493,-half,.024));
  tableLamp(f.at(-5.733,1.027),'light.floor',9,'floor');
  const side=f.at(-6.52,5.658);
  side.cyl('brass',0,.284,0,.036,.528);
  side.cyl('bark',0,.027,0,.382,.051,.382,true);
  side.cyl('walnut',0,.521,0,.578,.057,.578,true);
  tableLamp(side.at(0,0,0,.55),'light.table',9);
  plant(f.at(-10.943,6.872),'palm',0,1.178);
  thermostat(f.at(-4.133,2.627,-half),10);
  // Align the unobstructed middle gap with the real pool slider.
  curtains(f.at(-7.607,7.703,pi),'curtain',7,6.67,7.046);
  cove(f.at(-8.029,3.853),7.158,7.082,7.366);
  downlights(f.at(-4.134,2.293,-half),'light.ceiling',0,'Lampu ruang tamu',f,[[-9.63,7.322,3.36],[-6.318,7.322,2.58],[-6.318,7.322,5.78],[-9.63,7.322,5.78]],true);
}

export function dining(f:Frame){
  const t=f.at(-7.791,-4.021);
  t.bind(2,'table','inspect','Meja makan kenari',[0,.768,0],()=>{
    t.soft('walnut',0,.738,0,3.424,.093,1.167,true);
    t.box('bark',0,.675,0,3.246,.037,.974);
    for(const sign of sides){
      t.box('timber',sign*1.066,.331,0,.178,.668,.872,true);
      t.box('brass',sign*1.066,.037,0,.188,.047,.879);
      for(let k=-2;k<=2;k++)t.box('bark',sign*1.066,.35,k*.158,.19,.591,.014);
    }
  },{detail:'Daun meja kenari utuh, delapan tempat duduk, dan kaki panel dengan sepatu kuningan.'});
  for(const sign of sides){
    for(let i=-1;i<=1;i++)chair(t.at(i*.94,sign*.94,sign<0?0:pi),'chair.'+sign+'.'+i,1,'diningChair');
    chair(t.at(sign*1.99,0,-sign*half),'end.'+sign,1,'diningChair');
    const setting=t.at(.869*sign,sign*.355,sign<0?pi:0,.787);
    setting.carry(4,'setting.'+sign,'Alas makan',[0,.003,0],()=>setting.soft('linen',0,.003,0,.531,.006,.361));
    setting.carry(5,'plate.'+sign,'Piring porselen',[0,.019,0],()=>setting.kit('plate',0,.006,0));
    setting.carry(5,'spoon.'+sign,'Sendok',[.169,.014,0],()=>{
      setting.rod('nickel',[.169,.011,.078],[.169,.014,-.047],.009);
      setting.ball('nickel',.169,.016,-.067,.032,.011,.048);
    });
    setting.carry(6,'glass.'+sign,'Gelas air',[.184,.061,-.246],()=>setting.kit('tumbler',.184,0,-.246,1,{celadon:'celadon'}),'drink');
  }
  vase(t.at(.16,.041,0,.787),'centrepiece',8,true,.892);
  t.carry(7,'bowl','Mangkuk saji',[-.376,.839,.013],()=>t.kit('bowl',-.376,.787,.013));
  const wall=f.at(-4.121,-7.881);
  wall.lamp(3,'constellation','Lampu meja makan',[0,1.21,.034],()=>{
    for(let j=0;j<9;j++){
      const a=j*2*pi/9,x=.894*Math.cos(a),z=.436*Math.sin(a),y=2.053+.144*(j%3);
      t.ball('light',x,y,z,.172);
      t.rod('brass',[0,2.236,0],[x,y,z],.015);
      t.cyl('brass',x,y+.089,z,.069,.066);
    }
    t.cyl('brass',0,2.876,0,.022,1.353);
    t.cyl('brass',0,3.535,0,.268,.054);wallSwitch(wall);
  },true);
  cove(t,6.79,6.984,3.561);
  curtains(f.at(-7.829,-7.719),'curtain',0,6.628,3.223);
  plant(f.at(-10.986,-6.637),'heliconia',0,.974);
}

/** A row of accessible titles plus tagged sculptural objects. Shelves
 * are true horizontal placement surfaces, not a texture atlas of books. */
export function library(f:Frame,key:string,ref:number,n:number){
  const cell=1.118, height=2.959, depth=.388;
  for(let i=0;i<n;i++){
    const u=f.at((i-(n-1)/2)*cell,0);
    casework(u,cell-.004,height,depth);
    u.box('wenge',0,1.482,-.346,cell-.079,2.885,.015);
    for(let row=0;row<5;row++){
      const y=.431+.475*row;
      u.box('timber',0,y,-.18,cell-.07,.043,.363,true);
      u.box('ambient',0,y+.417,-.095,cell-.097,.009,.022);
      const q=u.at(0,0,0,y+.022);
      if((row+i)%3===1){
        const s=row>2?.78:.696;
        if(row<4)vase(q.at(.24,-.164),key+'.vase.'+i+'.'+row,0,false,s);
        else q.kit('vase',.24,0,-.164,s);
        q.kit('bowl',-.207,0,-.166,.719,{celadon:'porcelain'});
      }else{
        const offset=((i+row)%2===0?-.45:.04);
        for(let j=0;j<6;j++){
          const b=q.at(offset+j*.075,-.17),h=.219+.017*((j*3+row)%6),w=.056+.007*((j+i)%3);
          const paint=['spine','rust','paper','vellum','slateBlue','bark'][(j+i+row)%6];
          const draw=()=>{
            b.box(paint,0,h/2,0,w,h,.22);
            b.box('paper',0,h-.006,-.008,w-.012,.014,.189);
            for(const k of [.23,.777])b.box(paint==='paper'?'char':'honey',0,h*k,.113,w*.739,.009,.005);
          };
          if(row<4)b.carry(ref,key+'.book.'+i+'.'+row+'.'+j,'Buku koleksi',[0,h/2,0],draw,'book','Catatan perjalanan dan rancangan rumah di Nusantara.');
          else draw();
        }
        if(row<4)book(q.at(offset<0?.273:-.252,-.17,.112),key+'.journal.'+i+'.'+row,ref,'vellum');
        else q.kit('volume',offset<0?.273:-.252,.022,-.17);
      }
    }
    drawer(u.at(0,0,0,.219),key+'.filing.'+i,f.zone==='L2_LOUNGE'?8:0,'Laci rak buku',cell-.086,.347,.311);
  }
}
export function lounge(f:Frame){
  media(f.at(-4.142,-5.041,-half),true);
  rug(f.at(-7.71,-4.265),5.023,4.472);
  sofa(f.at(-9.35,-4.151,half,.025),'sofa',3,7,true);
  chair(f.at(-8.613,-2.341,pi,.024),'pouf',1,'ottoman');
  chair(f.at(-7.384,-6.501,.245),'reading',1,'armchair');
  coffee(f.at(-7.513,-4.201,half,.024),true);
  library(f.at(-11.462,-3.768,half),'library',3,4);
  plant(f.at(-5.184,-6.865),'palm',0,.953);
  cove(f.at(-8.079,-3.977),7.019,6.915,3.518,true);
  downlights(f.at(-4.132,-2.761,-half),'light',6,'Lampu ruang keluarga',f,[[-8.91,3.446,-5.38],[-7.19,3.446,-5.38],[-8.91,3.446,-3.29],[-7.19,3.446,-3.29]],true);
  curtains(f.at(-7.931,-7.718),'curtain',5,6.399,3.217);
}
