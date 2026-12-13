import { Frame, pi, sides } from './joinery.ts';
import type { V3 } from '../../src/contract.ts';

export function plant(f:Frame,key:string,ref=0,s=1){
  f.bind(ref,key,'inspect','Helikonia dalam pot',[0,.68*s,0],()=>{
    f.kit('planter',0,0,0,s,{},'porcelain');f.kit('heliconia',0,.404*s,0,s);
  },{detail:'Daun lebar ini tumbuh menghadap cahaya. Pot keramiknya dibuat dengan bibir tebal.'});
}
export function wallSwitch(f:Frame){
  f.soft('brass',0,1.21,0,.138,.148,.026);
  f.soft('char',0,1.21,.016,.113,.126,.018);
  f.soft('bone',0,1.212,.032,.078,.077,.021);
  f.box('pilot',0,1.189,.044,.023,.004,.005);
}
export function thermostat(f:Frame,ref:number){
  f.bind(ref,'thermostat','appliance','Suhu ruangan',[0,1.36,.048],()=>{
    f.soft('porcelain',0,1.36,0,.241,.15,.052);
    f.soft('screen',-.028,1.36,.028,.153,.104,.014);
    for(const i of sides)f.ball('nickel',.082,1.36+.028*i,.032,.036,.036,.016);
    for(const i of [-1,0,1])f.box('pilot',-.034+.029*i,1.38,.036,.018,.004,.004);
  },{effect:'ac'});
}
export function tableLamp(f:Frame,key:string,ref:number,style:'linen'|'desk'|'floor'='linen'){
  const high=style==='floor',arm=style==='desk', y=high?1.423:.456;
  f.lamp(ref,key,high?'Lampu baca':arm?'Lampu kerja':'Lampu meja',[0,y,0],()=>{
    f.cyl('light',0,y,0,arm?.145:high?.387:.279,arm?.098:high?.31:.226);
    f.cyl('brass',0,.018,0,high?.323:.189,.036);
    if(arm){
      f.rod('brass',[0,.029,0],[.113,.249,0],.015);
      f.rod('brass',[.113,.249,0],[0,.431,0],.015);
      f.ball('brass',.113,.249,0,.041);
      f.cyl('brass',0,y+.057,0,.154,.027);
    }else{
      f.cyl('brass',0,y/2,0,.021,y);
      if(!high)f.kit('vase',0,.034,0,.84,{glaze:'celadon'});
      for(const i of sides)f.cyl('cord',0,y+i*(high?.154:.111),0,high?.391:.283,.007);
      f.ball('brass',0,y+(high?.178:.129),0,.034);
    }
  },false,high?0:1);
}
export function rug(f:Frame,w:number,d:number,tone='rug'){
  const y=.013;
  f.box('rugTrim',0,y,0,w,.018,d);
  f.box(tone,0,y+.011,0,w-.063,.007,d-.063);
  for(const i of sides){
    f.box('rugTrim',0,y+.016,i*(d/2-.104),w-.18,.003,.013);
    f.box('rugTrim',i*(w/2-.104),y+.016,0,.013,.003,d-.18);
  }
}
export function slats(f:Frame,w:number,h:number,n:number,start=.01){
  f.box('wenge',0,start+h/2,0,w,h,.032);
  for(let k=0;k<n;k++){
    const x=-w/2+w/n*(k+.5);
    f.box(k%4===1?'timber':'walnut',x,start+h/2,.038,.67*w/n,h,.047);
  }
}
/** Layered canvas relief. Original geometric brush shapes are extruded by
 * millimetres and occlude each other, not an image of the supplied board. */
export function art(f:Frame,key:string,ref:number,w:number,h:number,v=0){
  f.bind(ref,key,'inspect',['Pasang Surut','Sela','Tanah Merah'][v%3],[0,0,.06],()=>{
    f.box('bark',0,0,0,w,h,.055);
    f.box('paper',0,0,.029,w-.048,h-.048,.022);
    f.box('brass',0,-h*.485,.043,w-.042,.007,.006);
    const paints=[
      ['sepia','stone','terra','ink','slateBlue','brass'],
      ['vellum','olive','sepia','char','slate','honey'],
      ['slateBlue','rust','terra','wenge','brass','paper']
    ][v%3];
    const groups=[
      [.097,.167,.222,.186],[-.04,.095,.185,.259],[-.212,-.081,.127,.076],
      [.235,.234,.114,.174],[-.126,-.268,.139,.124],[-.011,-.098,.058,.24]
    ];
    for(let j=0;j<groups.length;j++){
      const [x,y,a,b]=groups[j],points:V3[]=[[w*x,h*y,.042+j*.002]];
      const faces:number[][]=[];
      for(let n=0;n<19;n++){
        const t=2*pi*n/19;
        const r=.869+.119*Math.sin(8*t+j*4)+.054*Math.cos(13*t+j);
        const u=r*Math.cos(t)*a,vv=r*Math.sin(t)*b;
        points.push([w*(x+u+vv*.28),h*(y+vv-u*.21),.042+j*.002]);faces.push([0,n+1,(n+1)%19+1]);
      }
      f.ribbon(paints[j],points,faces);
    }
    for(let i=0;i<7;i++){
      const x=-w*(.116+i*.009);
      f.rod(i%2?'paper':'brass',[x,-h*(.18+.027*(i%3)),.056],[x+.155*w,h*(.16+.038*(i%4)),.056],.0029*w);
    }
  },{detail:'Bidang pigmen tanah, kertas gading, dan garis kuningan membentuk satu kolase relief.'});
}
/** Recessed perimeter and shadow gap. Height is FLOOR to soffit. */
export function cove(f:Frame,w:number,d:number,h:number,timber=false){
  for(const sign of sides){
    f.box('bone',0,h-.106,sign*(d/2-.122),w,.196,.245);
    f.box('bone',sign*(w/2-.122),h-.106,0,.245,.196,d-.48);
    f.box('ambient',0,h-.11,sign*(d/2-.253),w-.49,.045,.015);
    f.box('ambient',sign*(w/2-.253),h-.11,0,.015,.045,d-.51);
  }
  if(timber){
    const n=Math.floor((w-.55)/.222),a=(w-.55)/n;
    for(let j=0;j<n;j++)f.box(j%4?'walnut':'timber',(j-(n-1)/2)*a,h-.028,0,a-.006,.045,d-.55);
  }
}
export function downlights(f:Frame,key:string,ref:number,label:string,sw:Frame,ctrl:V3[],dim=false){
  f.lamp(ref,key,label,[0,1.21,.034],()=>{
    for(const [x,y,z] of ctrl){
      sw.cyl('light',x,y,z,.106,.021);
      sw.cyl('brass',x,y+.012,z,.143,.018);
    }
    wallSwitch(f);
  },dim);
}
export function curtains(f:Frame,key:string,ref:number,width:number,height:number){
  f.box('bronze',0,height-.028,-.01,width+.066,.053,.067);
  const panel=width/4;
  function fabric(x:number,z:number,w:number,mat:string){
    const a:V3[]=[],faces:number[][]=[];
    const steps=Math.max(20,Math.round(w/.154)*4);
    for(let i=0;i<=steps;i++){
      const u=i/steps;
      const zz=z+.038*Math.cos(u*2*pi*steps/4)+.009*Math.sin(19*u);
      const xx=x+(u-.5)*w;
      a.push([xx,.038+.011*Math.cos(u*44),zz+.013],[xx,height-.043,zz]);
      if(i>0){const j=2*i;faces.push([j-2,j,j+1,j-1]);}
    }
    f.ribbon(mat,a,faces,false,true);
  }
  for(const sign of sides){
    fabric(sign*panel*1.5,-.056,panel,'drape');
    f.bind(ref,key+(sign<0?'.west':'.east'),'curtain','Tirai linen',[sign*panel*.08,1.36,.08],()=>{
      fabric(sign*panel*.5,.052,panel,'linen');
      f.rod('brass',[sign*.032,.59,.085],[sign*.032,1.49,.085],.016);
    },{initial:1,effect:'curtain',travel:f.v(sign*panel*.977,0,0)});
  }
}
export function book(f:Frame,key:string,ref:number,color='spine',label='Buku arsitektur'){
  f.carry(ref,key,label,[0,.021,0],()=>f.kit('volume',0,.021,0,1,{spine:color}),'book','Esai tentang cahaya, naungan, dan rumah tropis.');
}
export function mug(f:Frame,key:string,ref:number){
  f.carry(ref,key,'Cangkir keramik',[0,.045,0],()=>f.kit('mug'),'drink');
}
export function vase(f:Frame,key:string,ref:number,flower=false,s=1){
  f.carry(ref,key,flower?'Vas anggrek':'Vas keramik',[0,.18*s,0],()=>{
    f.kit('vase',0,0,0,s,flower?{glaze:'celadon'}:{});
    if(flower)for(let k=0;k<6;k++){
      const x=Math.sin(k*2.28)*.123*s,z=Math.cos(k*2.28)*.119*s,y=(.53+.057*(k%3))*s;
      f.rod('leaf',[0,.306*s,0],[x,y,z],.005*s);
      f.ball('bone',x,y,z,.079*s,.064*s,.086*s);
      f.ball('honey',x,y+.021*s,z+.018*s,.032*s);
    }
  },undefined,flower?'Anggrek pucat dalam vas keramik seladon berglasir.':'Vas tanah liat putar dengan glasir warna madu.');
}
/** Physical carcass, interior returns and rail clearance; 'f' is front face. */
export function casework(f:Frame,width:number,height:number,depth:number,m='walnut',board=.034){
  f.box(m,0,height/2,-depth+board/2,width,height,board,true);
  for(const side of sides){
    f.box(m,side*(width-board)/2,height/2,-depth/2,board,height,depth,true);
    f.box(m,0,height/2+side*(height-board)/2,-depth/2,width-board*2,board,depth,true);
  }
}
/** Origin at drawer face centre. Its tray, interior and stowed linen slide
 * with the front. Contents are part of this fitted organiser, not loose props. */
export function drawer(f:Frame,key:string,ref:number,label:string,w:number,h:number,d:number,m='walnut',filled=true){
  f.slide(ref,key,label,[0,0,.048],[0,0,d*.716],()=>{
    f.soft(m,0,0,.006,w,h,.041,true);
    f.box('oak',0,-h*.371,-d/2,w-.043,.021,d-.039,true);
    for(const k of sides){
      f.box('oak',k*(w/2-.029),0,-d/2,.017,.704*h,d-.021,true);
      f.box('brass',k*w*.105,.01,.048,.014,.021,.059);
    }
    f.box('oak',0,0,-d+.019,w-.05,.708*h,.017);
    f.soft('brass',0,.01,.071,w*.254,.021,.018);
    if(filled){
      f.soft('linen',-.113*w,-.102*h,-d*.467,w*.44,h*.383,d*.586);
      f.box('cord',-.113*w,.094*h,-d*.467,w*.072,.009,d*.592);
    }
  });
}
export function chair(f:Frame,key:string,ref:number,type:'armchair'|'counterStool'|'diningChair'|'officeChair'|'ottoman',scale=1){
  const h=({armchair:.494,counterStool:.733,diningChair:.499,officeChair:.491,ottoman:.478})[type];
  const label=({armchair:'Kursi santai',counterStool:'Kursi bar',diningChair:'Kursi makan',officeChair:'Kursi kerja',ottoman:'Bangku empuk'})[type];
  const seat=f.seat(ref,key,label,[0,h*scale,.042],()=>{
    f.kit(type,0,0,0,scale,{},type==='officeChair'?'leather':type==='diningChair'||type==='counterStool'?'mushroom':'ivory');
  });
  if(type==='diningChair'||type==='officeChair'||type==='counterStool'){
    seat.effect='chair';
    seat.travel=f.v(0,0,type==='officeChair'?-.28:-.321);
  }
}
export function sofa(f:Frame,key:string,n:number,throwRef:number,upstairs=false){
  for(let j=0;j<n;j++){
    const x=(j-(n-1)/2)*.939;
    const a=f.at(x,0);
    a.seat(1,key+'.seat'+(j+1),'Sofa linen',[0,.481,.134],()=>{
      a.kit('sofa',0,0,0,1,upstairs?{ivory:'linen'}:{},'ivory');
      if(!j||j===n-1)a.kit('sofaEnd',(!j?-1:1)*.569,0,0,1,upstairs?{ivory:'linen'}:{},'ivory');
    });
    if(!j||j===n-1){
      const b=a.at((!j?-1:1)*.186,.057,!j?-.29:.35,.694);
      b.carry(throwRef,key+'.cushion'+j,'Bantal sofa',[0,0,0],()=>{
        b.kit('scatter',0,0,0,1,{mushroom:!j?'olive':'cushion'});
      });
    }
  }
}
