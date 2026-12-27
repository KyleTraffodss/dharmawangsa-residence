import type { Piece, V3, World } from '../../contract.ts';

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
  box('roof',main,[67.25,3.52,21.5],[8.5,.24,15],'roof',true);
  box('soffit',porch,[70.75,3.36,21.5],[1.48,.08,15],'oak');
  box('fascia-east',porch,[71.46,3.51,21.5],[.08,.3,15],'dark');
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
  box('sofa-base',living,[64.05,.35,22.3],[.85,.46,3.05],'oak',true);
  box('sofa-seat',living,[64.05,.61,22.3],[.84,.20,3.0],'linen',true);
  box('sofa-back',living,[63.68,.92,22.3],[.18,.52,3.05],'linen',true);
  box('coffee-table',living,[65.6,.45,22.3],[.75,.66,1.5],'walnut',true);
  box('reception-desk',living,[65.1,.58,24.4],[2.4,.92,.68],'walnut',true);
  box('desk-top',living,[65.1,1.08,24.4],[2.5,.09,.78],'travertine');
  box('wall-art',living,[63.37,1.85,21.8],[.06,1.1,2.0],'dark');
  // Multipurpose meeting tables and storage; central and east aisle clear.
  box('meeting-table',multi,[65.05,.52,16.7],[1.25,.8,2.0],'oak',true);
  for(const z of [16.1,17.3])for(const x of [63.95,66.15]){
    box('meeting-chair',multi,[x,.40,z],[.48,.56,.48],'linen',true);
    box('meeting-chair-back',multi,[x,.85,z-.18],[.48,.35,.09],'oak',true);
  }
  box('meeting-storage',multi,[64.7,.7,14.92],[2.3,1.16,.48],'walnut',true);
  box('presentation-board',multi,[63.39,1.75,17.9],[.07,1.12,1.8],'white');
  // Accessible restroom, conventional sink and WC fixtures, clear turning area.
  box('basin-counter',bath,[65.03,.59,28.28],[2.6,.94,.64],'travertine',true);
  box('basin',bath,[65.1,1.08,28.25],[.65,.18,.45],'white');
  box('mirror',bath,[65.1,1.82,28.64],[1.25,1.05,.035],'glass');
  box('wc-body',bath,[64.05,.38,26.2],[.62,.52,.80],'white',true);
  box('wc-cistern',bath,[63.75,.79,26.2],[.32,.42,.65],'white',true);
  box('grab-bar',bath,[63.38,.85,26.2],[.10,.08,.9],'bronze');
  for(const [x,z,room] of [[65.9,22.4,living],[66.0,16.85,multi],[66.4,27.1,bath]] as const)
    box('ceiling-fixture',room,[x,3.31,z],[1.4,.06,.22],'white');
}
