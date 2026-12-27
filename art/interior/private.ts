import { Frame, half, pi, sides } from './joinery.ts';
import { art, book, casework, chair, cove, curtains, downlights, drawer, mug, plant, rug, slats, tableLamp, thermostat, vase, wallSwitch } from './common.ts';
import { library } from './salons.ts';

export function master(f:Frame){
  const wall=f.at(11.862,4.122,-half);
  wall.box('walnut',0,1.747,0,6.815,3.486,.043,true);
  slats(wall.at(0,.053),2.982,3.456,39);
  for(const s of sides){
    wall.box('ambient',s*1.535,1.746,.056,.018,3.381,.013);
    wall.box('brass',s*2.903,1.726,.028,.009,3.396,.012);
  }
  rug(wall.at(0,1.954),3.861,3.495);
  const bed=wall.at(0,1.321,0,.022);
  bed.seat(1,'bed','Tempat tidur utama',[0,.688,-.39],()=>{
    bed.kit('king',0,0,0,1,{},'mushroom');
    bed.kit('quilt');
  },true);
  for(const s of sides){
    const pillow=bed.at(s*.438,-.709,s*.062,.761);
    pillow.carry(8,'pillow.'+s,'Bantal tidur',[0,0,0],()=>pillow.kit('pillow'));
    const throwP=bed.at(s*.306,-.406,-s*.118,.881);
    throwP.carry(8,'pillow.square.'+s,'Bantal hias',[0,0,0],()=>throwP.kit('scatter',0,0,0,.841,{mushroom:s>0?'olive':'cushion'}));
    const side=wall.at(s*1.833,.722,0,.074);
    casework(side,.786,.527,.616);
    side.soft('stone',0,.552,-.301,.827,.052,.652,true);
    for(const k of sides)side.box('bark',k*.304,-.036,-.307,.072,.073,.493,true);
    drawer(side.at(0,0,0,.362),'night.drawer.'+s,3,'Laci nakas',.707,.228,.507);
    tableLamp(side.at(s*.114,-.352,0,.58),'night.light.'+s,2);
    if(s>0)book(side.at(-.179,-.145,.051,.581),'bedtime',12,'rust','Bacaan pengantar tidur');
    else{
      const clock=side.at(.141,-.129,-.125,.581);
      clock.bind(10,'alarm','appliance','Jam weker',[0,.061,0],()=>{
        clock.soft('walnut',0,.062,0,.199,.124,.075);
        clock.soft('screen',0,.062,.037,.181,.091,.013);
        for(const i of [-1,0,1])clock.box('pilot',.039*i,.061,.047,.019,.006,.005);
        clock.soft('brass',0,.129,0,.085,.013,.027);
      },{effect:'clock'});
    }
  }
  bed.slide(9,'blanket','Selimut tenun',[0,.738,.577],[0,0,-.526],()=>bed.kit('throw'),'blanket');
  cove(f.at(7.968,4.049),7.281,7.048,3.514);
  curtains(f.at(7.718,7.721,pi),'curtain',4,6.515,3.228);
  thermostat(f.at(6.654,.122),11);
  chair(f.at(8.813,6.747,-2.246),'window.seat',6,'armchair');
  plant(f.at(11.124,6.937),'plant',0,.798);
  const divan=f.at(8.169,4.064,-half);
  chair(divan,'bench',6,'ottoman',1.052);
  const low=f.at(4.762,3.858,half);
  low.box('walnut',0,.339,-.279,2.413,.187,.474,true);
  low.box('marble',0,.476,-.271,2.486,.087,.514,true);
  low.box('wenge',0,.146,-.32,2.189,.239,.336,true);
  art(f.at(4.151,3.886,half,1.856),'art',0,1.769,1.827,2);
  vase(low.at(-.634,-.273,0,.519),'flowers',0,true,1.052);
  downlights(f.at(6.336,.122),'room.lights',0,'Lampu kamar',f,[[9.882,3.499,2.255],[9.882,3.499,5.949],[6.229,3.499,2.255],[6.229,3.499,5.949]],true);
}

function wardrobe(f:Frame,key:string,i:number,side:number,short=false){
  const w=.64;
  casework(f,w,2.842,.543,'walnut',.024);
  f.box('wenge',0,1.427,-.513,.594,2.776,.012);
  for(const h of [.285,.663,2.224,2.463])f.box('timber',0,h,-.262,.591,.028,.506,true);
  f.box('ambient',0,2.193,-.133,.573,.018,.026);
  for(const j of sides)f.box('ambient',j*.288,1.439,-.258,.008,1.473,.023);
  f.rod('brass',[-.292,2.054,-.249],[.292,2.054,-.249],.023);
  const color=['bone','linen','olive','char','cord','ivory','cushion'][(i+1)%7];
  const hang=f.at(0,-.248,0,1.939);
  // Rail is parallel to the wall. Each garment and hanger can be removed.
  if(!short){
    for(const j of [-1,0,1]){
      const length=[1.054,1.301,1.481,1.162][(i+j+1)%4];
      const item=hang.at(j*.174,0,half,-.11*(length-1));
      item.carry(2,key+'.garment.'+j,'Kemeja dan gantungan',[0,-.224*length,0],()=>{
        item.kit('shirt',0,0,0,[1,length,1],{ivory:j===0?color:j<0?'bone':i%2?'mushroom':'cushion'});
      },'garment');
    }
  }else{
    for(let j=0;j<3;j++){
      const h=.697+j*.328;
      f.box('walnut',0,h,-.289,.571,.027,.432,true);
      f.carry(2,key+'.fold.'+j,'Kemeja terlipat',[0,h+.068,-.247],()=>{
        f.soft(j%2?'ivory':color,0,h+.059,-.247,.372,.092,.261);
        f.box('cord',0,h+.111,-.247,.083,.013,.263);
      });
    }
  }
  f.carry(8,key+'.shoes','Sepasang sepatu',[0,.354,-.22],()=>f.kit('loafer',0,.302,-.22,1,{leather:i%3?'leather':'char'}));
  if(i%3===0)f.kit('loafer',0,.027,-.227,1,{leather:'bark'});
  for(const sign of sides){
    f.soft(sign<0?'bone':'cord',sign*.142,2.605,-.243,.246,.207,.398);
    f.box('bark',sign*.142,2.604,-.04,.072,.039,.011);
  }
  const panel=f.at(-.315,.017,0,.048);
  panel.hinge(1,key,'Pintu kaca lemari',[side<0?.565:.071,1.163,.049],[side<0?0:.63,0,0],side,()=>{
    panel.box('smoke',.315,1.065,0,.608,2.116,.017,true);
    // Mirror the right-hand frame across its local centre, including the
    // grip. Reflection reverses winding; normalize that in the kit decoder.
    panel.kit('wardrobeFrame',side<0?0:.63,0,0,side<0?1:[-1,1,1]);
  },'wardrobe',1.597);
}
export function closet(f:Frame){
  for(let i=0;i<4;i++)wardrobe(f.at(5.037+.642*i,-7.307),'back.'+i,i,i%2?-1:1,i===2);
  for(let i=0;i<6;i++)wardrobe(f.at(4.681,-6.917+i*.642,half),'left.'+i,i+4,i%2?1:-1,i===0||i===5);
  for(let i=0;i<3;i++)wardrobe(f.at(7.322,-6.917+i*.642,-half),'right.'+i,i+10,i%2?1:-1,i===2);
  rug(f.at(6,-5.301),1.992,2.936);
  const island=f.at(5.983,-5.657,half,.026);
  const module=island.at(0,.432,0,.056);
  casework(module,1.217,.759,.853);
  island.box('wenge',0,.037,0,1.092,.074,.769,true);
  island.soft('marble',0,.856,0,1.271,.073,.899,true);
  for(let i=0;i<3;i++)drawer(module.at(0,0,0,.148+.23*i),'jewel.drawer.'+i,5,'Laci pulau busana',1.141,.211,.688);
  const box=island.at(-.123,.012,0,.896);
  casework(box.at(0,.133),.319,.116,.267,'leather',.013);
  box.box('leather',0,.06,.13,.315,.116,.014);
  box.kit('bowl',0,.017,.001,.512,{celadon:'brass'});
  box.bind(9,'jewel.case','hinge','Kotak perhiasan',[0,.143,.12],()=>{
    box.soft('bark',0,.132,0,.325,.049,.273,true);
    box.box('brass',0,.111,.143,.049,.037,.009);
  },{effect:'box',pivot:box.p(0,.107,-.129),axis:'z',angle:1.424,detail:'Kotak berlapis beludru, dengan mangkuk kuningan di dalamnya.'});
  chair(f.at(5.989,-4.424,0,.021),'bench',4,'ottoman',.718);
  const vanity=f.at(7.419,-4.002,-half);
  vanity.box('walnut',0,.769,-.211,1.561,.079,.456,true);
  vanity.box('wenge',0,.343,-.373,1.463,.685,.073,true);
  for(const i of sides)vanity.box('bark',i*.702,.366,-.208,.09,.732,.437,true);
  drawer(vanity.at(0,0,0,.633),'vanity.drawer',3,'Laci meja rias',1.281,.182,.362);
  vanity.bind(6,'vanity.mirror','inspect','Cermin rias',[0,1.746,-.371],()=>{
    vanity.soft('brass',0,1.712,-.391,1.318,1.623,.068);
    vanity.soft('mirror',0,1.712,-.354,1.264,1.571,.023);
    for(const sign of sides)vanity.box('ambient',sign*.677,1.714,-.39,.026,1.61,.03);
  },{detail:'Cermin berbingkai kuningan dengan lampu tepi dan pantulan lingkungan.'});
  vase(vanity.at(.527,-.171,0,.812),'vanity.vase',0,false,.727);
  const control=f.at(6.903,-2.637,pi);
  control.lamp(7,'lights','Lampu ruang busana',[0,1.21,.032],()=>{
    const spot=f.at(5.983,-5.377);
    spot.ball('light',0,2.562,0,.176);
    spot.kit('pendant',0,2.57,0,1.053,{honey:'brass'});
    spot.cyl('brass',0,3.051,0,.015,.919);
    spot.cyl('brass',0,3.475,0,.181,.06);
    wallSwitch(control);
  },true);
  cove(f.at(6,-5.219),3.432,4.823,3.509);
}

export function office(f:Frame){
  const shelving=f.at(-3.473,-5.233,half);
  shelving.box('walnut',0,1.493,-.371,4.518,2.986,.056,true);
  library(shelving.at(-1.563,0),'books.front',5,1);
  library(shelving.at(1.563,0),'books.rear',5,1);
  art(shelving.at(0,-.29,0,1.873),'painting',10,1.298,1.573,1);
  shelving.box('timber',0,.788,-.14,2.038,.065,.447,true);
  shelving.box('wenge',0,.39,-.22,2.009,.741,.093,true);
  vase(shelving.at(.738,-.167,0,.827),'library.vase',0,true,.768);
  rug(f.at(-.607,-5.38),3.811,3.747);
  const desk=f.at(-1.032,-5.457,-half,.022);
  desk.bind(0,'writing','inspect','Meja kerja',[0,.736,0],()=>{
    desk.soft('walnut',0,.742,0,2.29,.089,.881,true);
    for(const sign of sides){
      desk.box('walnut',sign*1.001,.359,0,.171,.721,.818,true);
      desk.box('brass',sign*1.001,.038,0,.174,.041,.825);
    }
    desk.box('timber',0,.519,-.328,2.139,.372,.063,true);
    desk.soft('bark',0,.796,.069,1.295,.014,.548);
  },{detail:'Daun kenari dengan alas tulis kulit dan ruang kaki terbuka.'});
  drawer(desk.at(.566,.38,0,.603),'drawer',4,'Laci meja kerja',.601,.152,.643);
  chair(f.at(-1.862,-5.408,half,.026),'task',1,'officeChair');
  // Screen faces the seated user, with the power interaction reachable from
  // either edge of the desk. No connection to an actual account or service.
  const pc=desk.at(0,.017,0,.806);
  pc.bind(2,'computer','screen','Laptop',[0,.16,-.125],()=>{
    pc.soft('steel',0,.013,.011,.436,.027,.299,true);
    pc.box('ink',0,.028,-.031,.393,.007,.148);
    for(let j=0;j<4;j++)pc.box('slate',0,.034,-.084+.031*j,.371,.008,.024);
    pc.soft('slate',0,.031,.09,.143,.009,.061);
    pc.soft('steel',0,.153,-.138,.438,.276,.018);
    pc.box('screen',0,.155,-.127,.407,.242,.007);
    pc.box('pilot',.164,.04,.088,.014,.005,.009);
  },{effect:'computer',detail:'Agenda, catatan rumah, dan jam disimpan di dalam permainan.'});
  const pencil=desk.at(.403,.132,.166,.807);
  pencil.carry(6,'pen','Pena kuningan',[0,.01,0],()=>{
    pencil.rod('brass',[0,.009,-.077],[0,.009,.077],.017);
    pencil.rod('ink',[0,.009,-.084],[0,.009,-.051],.019);
  });
  book(desk.at(.694,-.058,.089,.795),'notes',5,'vellum','Buku catatan');
  mug(desk.at(-.532,.149,.082,.806),'cup',0);
  tableLamp(desk.at(-.858,-.106,.122,.791),'lamp',3,'desk');
  chair(f.at(1.963,-4.141,-1.986),'guest.near',7,'armchair');
  chair(f.at(2.041,-6.477,-1.181),'guest.far',7,'armchair');
  plant(f.at(3.177,-6.914),'foliage',0,.938);
  curtains(f.at(.015,-7.734),'curtain',9,6.936,3.18);
  cove(f.at(0,-5.231),7.261,4.702,3.513);
  downlights(f.at(.97,-2.634,pi),'room.lights',0,'Lampu ruang kerja',f,[[-1.519,3.45,-6.47],[-1.519,3.45,-4.035],[1.585,3.45,-5.25]],true);
}
export function hall(f:Frame){
  const unit=f.at(-2.492,-1.925);
  casework(unit,1.667,2.583,.437);
  for(const height of [.318,.944,1.418,1.871,2.273])unit.box('timber',0,height,-.222,1.604,.037,.402,true);
  for(const k of sides){
    unit.hinge(6,'closet.'+k,'Lemari galeri',[k*.093,1.143,.054],[k*.809,0,0],k,()=>{
      unit.box('timber',k*.407,1.291,.013,.807,2.533,.031,true);
      unit.rod('brass',[k*.073,.922,.069],[k*.073,1.381,.069],.023);
      for(const h of [.931,1.371])unit.box('brass',k*.073,h,.042,.019,.019,.068);
    });
    for(let j=0;j<2;j++){
      const c=unit.at(k*.388,-.201,0,j===0?.964:1.438);
      c.carry(0,'towel.'+k+'.'+j,'Handuk cadangan',[0,.067,0],()=>{
        c.soft(j%2?'cord':'linen',0,.067,0,.407,.131,.282);
        c.box('brass',0,.133,0,.046,.012,.286);
      });
    }
  }
  downlights(f.at(1.217,-2.371),'light',1,'Lampu galeri',f,[[1.985,3.489,-1.312],[-2.835,3.489,-1.312],[6.381,3.489,-1.312]]);
  chair(f.at(9.852,8.886,-.553),'balcony.1',3,'armchair');
  chair(f.at(5.318,8.906,.602),'balcony.2',3,'armchair');
  plant(f.at(11.362,9.247),'balcony.plant',5,.908);
}
