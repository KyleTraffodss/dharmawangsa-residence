// Portable, no external fonts or raster references. Draw from the play meshes.
import { writeFileSync } from 'node:fs';
import { buildArchitecture } from '../../src/world/architecture.ts';
const world={zones:[],pieces:[],entities:[],stairs:[],palette:{}};
buildArchitecture(world);
const out=[];
const add=s=>out.push(s),paper='#f8f6ef',ink='#302e29',bronze='#916643',sage='#61705a',muted='#706b62';
add(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1580 1100" width="1580" height="1100" role="img" aria-labelledby="name info">
<title id="name">Dharmawangsa Residence · Denah permainan</title>
<desc id="info">Tapak dan lantai dasar di kiri; galeri dan kamar di lantai dua di kanan. Arah jalan di bawah.</desc>
<defs><pattern id="void" patternUnits="userSpaceOnUse" width="11" height="11" patternTransform="rotate(45)"><line x1="0" x2="0" y1="0" y2="11" stroke="#e5dfd2" stroke-width="2"/></pattern></defs>
<rect width="100%" height="100%" fill="${paper}"/>`);
function text(x,y,s,size=15,c=ink,align='start',bold=false,serif=false,tracking=0){
  add(`<text x="${x}" y="${y}" font-size="${size}" fill="${c}" font-family="${serif?'DejaVu Serif,serif':'DejaVu Sans,sans-serif'}" font-weight="${bold?650:400}" text-anchor="${align}" letter-spacing="${tracking}">${s}</text>`);
}
const line=(x,y,x2,y2,c=ink,w=1,dash='')=>add(`<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}" ${dash?'stroke-dasharray="'+dash+'"':''}/>`);
const rect=(x,y,w,h,fill,stroke='none',th=1)=>add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="${th}"/>`);
const circle=(x,y,r,c)=>add(`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`);
text(62,56,'Dharmawangsa Residence',37,ink,'start',false,true);
text(1518,33,'A1   /   DENAH PERMAINAN',13,bronze,'end',true,false,2);
text(1518,57,'Rekonstruksi konseptual   ·   12.12.2026',15,muted,'end');
line(62,85,1518,85);
text(65,135,'01   Tapak dan lantai dasar',24,ink,'start',false,true);
text(836,135,'02   Galeri dan lantai atas',24,ink,'start',false,true);
text(750,134,'± 0,00 m',15,muted,'end');text(1518,134,'+ 3,85 m',15,muted,'end');
line(789,114,789,956,'#cfc7b8');
function draw(up,cx,cz,scale){
  const X=u=>+(cx+u*scale).toFixed(3),Z=v=>+(cz+v*scale).toFixed(3);
  const box=(a,b,c,d,color,stroke='none',th=1)=>rect(X(a),Z(b),X(c)-X(a),Z(d)-Z(b),color,stroke,th);
  const tag=(x,z,label,sz=15,c=ink)=>text(X(x),Z(z)+5,label,sz,c,'middle',false);
  const path=(xs,c,width,dash)=>add(`<polyline points="${xs.map(([u,v])=>X(u)+','+Z(v)).join(' ')}" stroke="${c}" stroke-width="${width}" stroke-dasharray="${dash}" stroke-linecap="round" fill="none"/>`);
  if(!up){
    box(-16,-13,16,17,'#d9dfcd');box(-16,17,16,19,'#e0dccc');box(-16,19,16,24,'#d3d1c9');
    box(-14,-10,14,-8,'#e7e3d9');box(-14,-8,-12,8,'#e7e3d9');box(12,-8,14,16,'#e7e3d9');
    box(-12,-8,12,6.8,'#f7f2e6');box(-12,6.8,-4,8,'#f7f2e6');box(4,6.8,12,8,'#eae4d8');
    box(-14,8,-1.45,16,'#d4bca4');box(-11,10,-1.8,14.3,'#a0c7c5',paper,5);
    box(4,8,12,17,'#e9e5da');box(4,-8,12,0,'#efe7da');box(4,0,12,8,'#eae4d8');
    box(-4,6.8,4,8,'#eae2ce');
    for(const p of world.pieces.filter(p=>/\.approach\./.test(p.id))){
      const [x,,z]=p.position,[w,,d]=p.size;box(x-w/2,z-d/2,x+w/2,z+d/2,paper);
    }
    for(let i=0;i<7;i++)line(X(-1.8-.265*i),Z(11.2),X(-1.8-.265*i),Z(13.1),'#638c89',1);
    for(const [x,z,r] of [[-14.75,7.62,1.07],[14.8,10.1,1.08],[14.77,-7.2,.87],[-14.81,-5.6,1.1],[2.6,10.9,.86],[-8.2,-11.7,.87],[11.1,-11.4,1.24]]){
      circle(X(x),Z(z),r*scale,'#bac4a9');circle(X(x),Z(z),r*scale*.4,'#a4b093');
    }
  } else {
    box(-12,-8,12,0,'#eee4d1');box(4,0,12,8,'#f4e9d7');box(4,8,12,10,'#d3c3a9');
    box(-12,0,-4,8,'url(#void)','#bcb6a9');box(-4,0,4,6.8,'url(#void)','#bcb6a9');
    box(-4,-2.5,8,0,'#f7f2e6');box(8,-8,12,0,'#e9e3d6');
  }
  const [a,b,z]=up?[-12,12,-9.16]:[-16,16,-14.27];
  line(X(a),Z(z),X(b),Z(z),muted);
  for(const i of [a,b])line(X(i),Z(z)-7,X(i),Z(z)+7,muted);
  rect(cx-39,Z(z)-10,78,20,paper);text(cx,Z(z)+5,up?'24 m':'32 m',15,muted,'middle');
  for(const p of world.pieces){
    if(!p.collider||p.rotation||p.shape==='mesh')continue;
    const [x,y,z]=p.position,[w,h,d]=p.size;
    if(y+h*.5<(up?4.75:1.01)||y-h*.5>(up?4.75:1.01))continue;
    if(up ? x< -12.1||x>12.1||z< -8.15||z>10.22 : x< -16.1||x>16.1||z< -13.15||z>23.55)continue;
    if(/\.newel\.|\.stair-knee\./.test(p.id))continue;
    const glass=p.material==='glass';
    const tone=p.parent&&!['INSPECT'].includes(p.role)?'#aa7748':glass?'#4a8091':'#393936';
    const ww=Math.max(w,glass?.063:.11),dd=Math.max(d,glass?.063:.11);
    box(x-ww/2,z-dd/2,x+ww/2,z+dd/2,tone);
  }
  for(const e of world.entities){
    if(e.kind!=='hinge'||(e.zone.startsWith('L2_')!==up)||e.axis!=='y')continue;
    const [a,,b]=e.pivot,[u,,v]=e.position;
    const start=Math.atan2(v-b,u-a),r=2*Math.hypot(u-a,v-b);
    const sweep=Array.from({length:13},(_,k)=>[a+r*Math.cos(start-e.angle*k/12),b+r*Math.sin(start-e.angle*k/12)]);
    path(sweep,bronze,1,'3 3');path([[a,b],sweep.at(-1)],bronze,1.1,'');
  }
  box(1.5,0,3.3,5.94,'#e4d0b7','#806344',1);
  for(let i=1;i<22;i++)line(X(1.5),Z(i*.27),X(3.3),Z(i*.27),'#b59775',.9);
  path([[2.4,5.55],[2.4,.28]],ink,1.6,'');path([[2.16,.76],[2.4,.28],[2.64,.76]],ink,1.7,'');
  if(!up){
    tag(-8.12,-4.55,'Ruang makan');tag(.31,-4.55,'Dapur');
    tag(5.48,-5.41,'WC',14);tag(9.53,-5.41,'Utilitas',14);tag(9.22,-1.45,'Servis',12);
    tag(-8.4,3.29,'Ruang tamu');tag(-1.59,1.63,'Foyer');tag(7.97,3.56,'Garasi');
    tag(-7.13,12.1,'Kolam');tag(8,12.34,'Carport');tag(0,-11.56,'Taman belakang',14,sage);
    tag(-7.1,15.24,'Dek',12,bronze);tag(5.58,21.63,'Jalan depan',16,muted);
    path([[0,19],[0,4.44],[-5.0,4.44],[-5,6.86],[-6.71,6.86],[-6.71,9.31]],sage,2.5,'5 5');
    path([[0,5.76],[2.4,5.76]],sage,2.5,'5 5');
    circle(X(0),Z(19),6,sage);circle(X(-6.71),Z(9.31),4,sage);
    tag(0,20.29,'Mulai',13,sage);tag(-6.39,18.1,'Gerbang pejalan kaki  →',12,bronze);
    tag(8.19,18.1,'Gerbang mobil',12,bronze);
  }else{
    tag(-8.1,-4.6,'Ruang keluarga',16);tag(.06,-5.54,'Ruang kerja',16);tag(5.99,-5.38,'Busana',14);tag(9.99,-4.57,'Spa',15);
    tag(.14,-1.02,'Galeri',14);tag(8,3.95,'Kamar utama',17);tag(8,9.04,'Balkon',15);
    tag(-8,3.35,'Void ruang tamu',15,muted);tag(-1.07,3.35,'Void foyer',14,muted);
    path([[2.4,.24],[2.4,-1.28],[5.5,-1.28],[5.5,1.32]],sage,2.5,'5 5');
  }
}
draw(false,405,475,19.4);
draw(true,1176,444,26.1);
text(853,771,'Keputusan rekonstruksi',23,ink,'start',false,true);
const notes=[
  'Gerbang pejalan kaki segaris dengan foyer, bukan di depan kolam.',
  'Tangga jati naik 22 anak tangga ke galeri. Pagar kaca membatasi',
  'dua ruang terbuka setinggi dua lantai. Balkon lewat kamar utama.',
  'Panel luar dan denah kecil berbeda orientasi. Ukuran, fasad belakang',
  'dan susunan ruang servis merupakan asumsi untuk permainan.'
];
for(let i=0;i<notes.length;i++)text(854,806+25*i,notes[i],15,muted);
line(62,974,1518,974);
const legend=[['Dinding',ink],['Kaca','#4a8091'],['Pintu geser / ayun','#aa7748'],['Rute contoh',sage]];
for(const [i,[txt,c]] of legend.entries()){const x=[67,231,356,603][i];line(x,1015,x+32,1015,c,3.5,i===3?'5 4':'');text(x+44,1020,txt,15,ink);}
text(1516,1020,'+X ke kanan     /     +Z ke jalan     /     +Y ke atas',15,ink,'end');
text(66,1061,'Denah berasal dari geometri permainan. Gambar ini bukan survei tapak atau dokumen konstruksi.',14,muted);
text(1518,1061,'D H A R M A W A N G S A     /     A 1',12,bronze,'end',true);
add('</svg>');writeFileSync(new URL('../../docs/architecture/denah.svg',import.meta.url),out.join('\n')+'\n');
