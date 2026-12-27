import type { Entity, Piece, V3, World } from '../../contract.ts';

/** Low-rise communal clubhouse: a shaded east porch and three usable rooms.
 * All dimensions are world metres; the pedestrian spine is kept clear. */
export function buildClubhouse(w: World): void {
  const prefix = 'facility.clubhouse.';
  let seq = 0;
  const zone = (suffix: string, label: string, bounds: [number,number,number,number], anchor: V3) => {
    const id = 'EXT_FACILITY_CLUBHOUSE' + (suffix ? '_' + suffix : '');
    w.zones.push({ id, label, min:[bounds[0],-.08,bounds[2]], max:[bounds[1],3.6,bounds[3]], floor:0, anchor });
    return id;
  };
  const main = zone('', 'Clubhouse Dharmawangsa', [63,71.5,14,29], [70.9,.12,22.4]);
  const porch = zone('VERANDA','Veranda clubhouse',[70.05,71.5,14.3,28.7],[71,.12,22.4]);
  const living = zone('LOUNGE','Lobi dan lounge',[63.4,70.05,19.4,25.1],[67.9,.12,22.4]);
  const multi = zone('MULTIPURPOSE','Ruang serbaguna',[63.4,70.05,14.65,19.4],[67.7,.12,17.6]);
  const bath = zone('BATH','Kamar kecil clubhouse',[63.4,70.05,25.1,28.55],[67.8,.12,26.8]);
  const box = (name:string, z:string, p:V3, size:V3, material:string, collider=false, surface?:string):Piece => {
    const piece:Piece={id:prefix+name+'.'+String(++seq).padStart(3,'0'),zone:z,position:p,size,shape:'box',material,role:'STATIC_STRUCTURE',collider,...(surface?{surface}:{})};
    w.pieces.push(piece);return piece;
  };
  const bind=(id:string,z:string,kind:Entity['kind'],label:string,position:V3,parts:Piece[],extra:Partial<Entity>={})=>{
    const key=prefix+id;
    for(const part of parts){part.parent=key;part.role='FUNCTIONAL';}
    w.entities.push({id:key,zone:z,kind,label,position,pieces:parts.map(p=>p.id),...extra});
  };
  // Native, collision-aware hinges. Pivot at the lower end of each wall opening;
  // sign controls opening into the room, avoiding the public circulation path.
  const door=(name:string,z:string,axis:'x'|'z',cx:number,cz:number,width:number,angle:number)=>{
    const id=prefix+'door.'+name,height=2.45;
    const size:V3=axis==='x'?[width-.024,height-.024,.075]:[.075,height-.024,width-.024];
    const leaf=box(name+'-leaf',z,[cx,.12+height/2,cz],size,'oak',true,'wood');
    const pivot:V3=axis==='x'?[cx-width/2+.018,.12,cz]:[cx,.12,cz-width/2+.018];
    const handle=box(name+'-handle',z,axis==='x'?[cx+width/2-.15,1.14,cz]:[cx,1.14,cz+width/2-.15],axis==='x'?[.045,.20,.14]:[.14,.20,.045],'bronze');
    for(const part of [leaf,handle]){part.parent=id;part.role='FUNCTIONAL';}
    w.entities.push({id,zone:z,kind:'hinge',label:'Pintu '+name,position:leaf.position,pivot,axis:'y',angle,pieces:[leaf.id,handle.id],detail:'Pintu kayu berengsel dengan pegangan perunggu.'});
  };
  box('foundation',main,[67.25,.02,21.65],[8.5,.20,14.7],'travertine',true,'stone');
  box('roof',main,[67.24,3.52,21.5],[8.48,.24,15],'roof',true);
  box('soffit',porch,[70.75,3.36,21.5],[1.48,.08,14.94],'oak');
  box('fascia-east',porch,[71.46,3.51,21.5],[.08,.3,14.96],'dark');
  for(const z of [14.55,18.3,26.6,28.45])
    box('porch-pier',porch,[71.25,1.75,z],[.25,3.26,.25],'limestone',true);
  // Solid privacy elevations, glazed east frontage cut out around the entry.
  box('west-masonry',main,[63.23,1.75,21.65],[.22,3.26,14.26],'limestone',true);
  box('north-masonry',multi,[66.64,1.75,14.53],[6.6,3.26,.20],'limestone',true);
  box('south-masonry',bath,[66.64,1.75,28.77],[6.6,3.26,.20],'limestone',true);
  const facade = (name:string,z:string,min:number,max:number,opaque=false)=>{
    const mid=(min+max)/2,len=max-min;
    if(opaque)box(name+'-masonry',z,[70.05,1.75,mid],[.19,3.26,len],'limestone',true);
    else {
      box(name+'-plinth',z,[70.05,.35,mid],[.20,.46,len],'travertine',true);
      box(name+'-glazing',z,[70.05,1.88,mid],[.065,2.6,len],'glass',true);
      for(let i=0;i<=Math.ceil(len/1.7);i++)
        box(name+'-mullion',z,[70.05,1.88,min+i*len/Math.ceil(len/1.7)],[.12,2.63,.065],'bronze');
    }
  };
  facade('north-glass',multi,14.63,19.4);
  facade('lounge-left',living,19.4,21.48);
  facade('lounge-right',living,23.32,25.1);
  facade('restroom',bath,25.1,28.68,true);
  box('entry-header',living,[70.05,3.02,22.4],[.20,.72,1.84],'limestone',true);
  door('utama clubhouse',living,'z',70.05,22.4,1.84,-Math.PI/2);
  // The partition doorway is wide and near the east circulation axis.
  const divider=(name:string,z:string,wallZ:number)=>{
    box(name+'-west',z,[65.08,1.75,wallZ],[3.7,3.26,.15],'limestone',true);
    box(name+'-east',z,[69.55,1.75,wallZ],[1.1,3.26,.15],'limestone',true);
    box(name+'-header',z,[67.97,3.02,wallZ],[2.06,.72,.15],'limestone',true);
  };
  divider('north-divider',multi,19.4);
  divider('south-divider',bath,25.1);
  door('serbaguna',multi,'x',67.97,19.4,2.06,Math.PI/2);
  door('kamar kecil',bath,'x',67.97,25.1,2.06,-Math.PI/2);

  // Furniture is set against walls: the 67.6..69.6m circulation aisle and porch
  // remain clear even with the three native doors open.
  box('lounge-rug',living,[65.72,.126,22.35],[3.6,.012,3.18],'linen');
  const sofa=[
    box('sofa-base',living,[64.05,.35,22.3],[.85,.46,3.05],'oak',true),
    box('sofa-seat',living,[64.05,.61,22.3],[.84,.20,3.0],'linen',true),
    box('sofa-back',living,[63.68,.92,22.3],[.18,.52,3.05],'linen',true)
  ];
  bind('lounge.sofa',living,'seat','Sofa clubhouse',[64.05,.61,22.3],sofa,
    {anchor:[64.05,.71,22.3],exit:[64.88,.12,22.3],angle:-Math.PI/2,detail:'Tempat duduk lounge menghadap meja kopi.'});
  box('coffee-table',living,[65.6,.45,22.3],[.75,.66,1.5],'walnut',true);
  box('reception-desk',living,[65.1,.58,24.4],[2.4,.92,.68],'walnut',true);
  box('desk-top',living,[65.1,1.08,24.4],[2.5,.09,.78],'travertine');
  box('wall-art',living,[63.37,1.85,21.8],[.06,1.1,2.0],'dark');
  // Multipurpose meeting tables and storage; central and east aisle clear.
  box('meeting-table',multi,[65.05,.52,16.7],[1.25,.8,2.0],'oak',true);
  for(const [row,z] of [16.1,17.3].entries())for(const [side,x] of [63.95,66.15].entries()){
    const left=side===0,chair=[
      box('meeting-chair',multi,[x,.40,z],[.48,.56,.48],'linen',true),
      box('meeting-chair-back',multi,[x+(left?-.18:.18),.85,z],[.09,.35,.48],'oak',true)
    ];
    bind('meeting.chair.'+row+'.'+side,multi,'seat','Kursi rapat '+(row*2+side+1),[x,.40,z],chair,
      {anchor:[x,.68,z],exit:left?[x,.12,row===0?15.55:18.06]:[66.94,.12,z],angle:left?-Math.PI/2:Math.PI/2,detail:'Kursi rapat menghadap meja serbaguna.'});
  }
  // Real hollow cabinet instead of a solid decorative block; fixed shelves
  // and two independently hinged leaves retain the former storage envelope.
  box('storage-back',multi,[64.7,.7,14.70],[2.3,1.16,.04],'walnut',true);
  for(const x of [63.57,64.18,65.22,65.83])box('storage-side',multi,[x,.7,14.94],[.04,1.16,.45],'walnut',true);
  for(const y of [.14,.52,.89,1.26])box('storage-shelf',multi,[64.7,y,14.94],[2.22,.04,.45],'walnut',true,'wood');
  for(const side of [-1,1]){
    // Narrow central cupboard doors, flanked by open shelving. Their
    // swept radius stays entirely clear of the nearby meeting chairs/table.
    const x=64.7+side*.255,id=side<0?'west':'east';
    const leaf=box('storage-door',multi,[x,.70,15.175],[.49,1.09,.046],'oak',true);
    const handle=box('storage-handle',multi,[x-side*.18,.72,15.21],[.035,.15,.035],'bronze');
    bind('storage.door.'+id,multi,'hinge','Pintu lemari '+(side<0?'barat':'timur'),leaf.position,[leaf,handle],
      {pivot:[x+side*.238,.14,15.175],axis:'y',angle:side*Math.PI/2,effect:'cabinet'});
  }
  box('presentation-board',multi,[63.39,1.75,17.9],[.07,1.12,1.8],'white');
  // Accessible restroom, conventional sink and WC fixtures, clear turning area.
  box('basin-counter',bath,[65.03,.59,28.28],[2.6,.94,.64],'travertine',true);
  // Counter-mounted open basin, drain and chrome tap: the visual plumbing
  // system reads the actual outlet and drain positions for running/filling.
  const basinX=65.1,basinZ=28.22;
  box('basin-bottom',bath,[basinX,1.08,basinZ],[.70,.04,.54],'white');
  for(const x of [basinX-.325,basinX+.325])box('basin-rim',bath,[x,1.155,basinZ],[.05,.11,.54],'white');
  for(const z of [basinZ-.245,basinZ+.245])box('basin-rim',bath,[basinX,1.155,z],[.60,.11,.05],'white');
  const drain=box('basin-drain',bath,[basinX,1.102,basinZ],[.058,.009,.058],'bronze');
  drain.shape='cylinder';
  bind('restroom.sink',bath,'water','Saluran wastafel',[basinX,1.096,basinZ],[drain],{effect:'sink',initial:1,detail:'Buka atau tutup saluran; air dari keran mengisi mangkuk.'});
  const tapStem=box('tap-stem',bath,[basinX,1.25,28.43],[.05,.22,.05],'garden.steel');tapStem.shape='cylinder';
  const tapSpout=box('tap-spout',bath,[basinX,1.356,28.325],[.05,.21,.05],'garden.steel');tapSpout.shape='cylinder';tapSpout.rotation=[Math.PI/2,0,0];
  const tapKnob=box('tap-knob',bath,[basinX+.04,1.28,28.43],[.10,.026,.035],'bronze');
  bind('restroom.tap',bath,'water','Keran wastafel',[basinX,1.33,basinZ],[tapStem,tapSpout,tapKnob],{effect:'tap'});
  box('mirror',bath,[65.1,1.82,28.64],[1.25,1.05,.035],'glass');
  const toilet=[
    box('wc-body',bath,[64.05,.31,26.2],[.58,.38,.74],'white',true),
    box('wc-rim',bath,[64.13,.535,26.0],[.52,.11,.15],'white',true),
    box('wc-rim',bath,[64.13,.535,26.4],[.52,.11,.15],'white',true),
    box('wc-rim',bath,[64.36,.535,26.2],[.10,.11,.35],'white',true),
    box('wc-rim',bath,[63.91,.535,26.2],[.10,.11,.35],'white',true)
  ];
  box('wc-water',bath,[64.13,.498,26.2],[.34,.018,.26],'glass');
  const cistern=box('wc-cistern',bath,[63.75,.79,26.2],[.32,.42,.65],'white',true);
  const flush=box('wc-flush-button',bath,[63.75,1.013,26.2],[.072,.026,.066],'bronze');flush.shape='cylinder';
  bind('restroom.wc',bath,'seat','Dudukan kloset',[64.13,.55,26.2],toilet,
    {anchor:[64.13,.59,26.2],exit:[64.85,.12,26.2],angle:-Math.PI/2,detail:'Dudukan kloset dengan jalan keluar ke ruang putar.'});
  bind('restroom.flush',bath,'water','Siram kloset',flush.position,[cistern,flush],{effect:'flush',detail:'Tombol pembilas kloset; siklus air berlangsung tiga detik.'});
  box('grab-bar',bath,[63.38,.85,26.2],[.10,.08,.9],'bronze');
  for(const [name,x,z,room,sx,sz] of [
    ['lounge',65.9,22.4,living,69.32,19.50],['meeting',66.0,16.85,multi,69.32,19.30],['restroom',66.4,27.1,bath,69.32,25.20]
  ] as const){
    const fixture=box('ceiling-fixture',room,[x,3.305,z],[1.4,.06,.22],'darkMetal');
    const bulb=box('ceiling-diffuser',room,[x,3.266,z],[1.30,.026,.18],'glow');
    const plate=box('light-switch-plate',room,[sx,1.16,sz],[.10,.16,.045],'bronze');
    const toggle=box('light-switch-rocker',room,[sx,1.16,sz+(name==='meeting'?-.029:.029)],[.065,.085,.018],'white');
    bind(name+'.light',room,'light','Lampu '+(name==='lounge'?'lounge':name==='meeting'?'ruang rapat':'kamar kecil'),toggle.position,[fixture,bulb,plate,toggle],
      {effect:'light',initial:1,detail:'Sakelar dinding dan lampu langit-langit pada rangkaian yang sama.'});
  }
}
