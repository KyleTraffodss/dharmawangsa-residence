import * as T from 'three';
import type { V3,World,Quality,Entity,Piece } from '../../contract.ts';
import { Shop,pi,both } from './workshop.ts';
import { seed } from './atmosphere.ts';
import { furnishNeighborRoom, NEIGHBOR_INTERIOR_MATERIALS } from './neighbor-interiors.ts';
import type { NeighborRoomType, RoomRect } from './neighbor-interiors.ts';

type Species='kelapa'|'kamboja'|'pakis'|'pisang'|'semak';
type Plant={species:Species;base:V3;scale:number;yaw:number;far:boolean};
const GOLDEN=pi*(3-Math.sqrt(5));
const isTree=(s:Species)=>s==='kelapa'||s==='kamboja';
const rootHeight:Record<Species,number>={kelapa:5.25,kamboja:1.83,pakis:0,pisang:0,semak:0};
function plants(){
  const random=seed(2201),items:Plant[]=[];
  function add(species:Species,x:number,y:number,z:number,scale:number,far=false){
    items.push({species,base:[x,y+rootHeight[species]*scale,z],scale,yaw:random()*pi*2,far});
  }
  // Keep the prepared landing, garage and 2 m side walks clear.
  add('kelapa',-14.915,-.027,7.89,1.25);add('kelapa',14.925,-.027,10.03,1.16);
  add('kelapa',-14.92,-.027,-5.85,1.13);add('kelapa',11.23,-.027,-11.672,1.41);
  add('kamboja',2.65,-.027,10.856,.937);add('kamboja',-14.95,-.027,1.98,1.24);
  add('kamboja',-8.21,-.027,-11.641,1.26);add('kamboja',14.967,-.027,-8.906,1.31);
  add('kamboja',-14.822,-.027,15.24,1.15);add('kamboja',14.85,-.027,15.17,1.1);
  for(const s of both){
    for(let i=0;i<25;i++){
      const z=-12.2+i*1.132;
      if(s>0&&Math.abs(z+3.9)<1.05)continue;
      const x=s*(14.68+random()*.61);
      add(i%3===2?'pisang':i%3===0?'pakis':'semak',x,-.024,z,.69+random()*.58);
      add('pakis',s*(14.35+random()*.37),-.024,z+.39,.39+random()*.23);
    }
  }
  for(let i=0;i<29;i++){
    const x=-14.2+i*1.01;
    if(Math.abs(x)<2.16)continue;
    add(i%3===0?'pisang':i%2===0?'pakis':'semak',x,-.023,-12.067+random()*.48,.78+random()*.61);
    add('pakis',x,-.023,-10.95+random()*.31,.49+random()*.3);
  }
  for(const [a,b] of [[-15.3,-1.86],[1.89,4.415],[11.857,15.617]]){
    for(let i=a;i<b;i+=.657){
      if(Math.abs(i+2.9)>.41)add((random()>.53?'pakis':'semak'),i,.08,17.92+random()*.19,.49+random()*.35);
      if(i<-3.5||i>12)add('pakis',i,.08,17.707,.74+random()*.43);
      if(i<-4||i>12||i>2.1&&i<3.92)add('semak',i,.082,18.267,.54+random()*.14);
      if(i<-12.41||i>13.1)add('pisang',i,.08,17.67,.64+random()*.19);
    }
  }
  for(const [x,y,z] of [[1.89,-.023,10.51],[2.748,-.023,11.474],[3.452,-.023,10.357],[1.931,-.023,11.535],[2.068,-.023,14.377],[2.931,-.023,14.763],[3.639,-.023,14.341]]){
    add('pakis',x,y,z,.76+random()*.2);
  }
  // Fictional adjoining plots beyond the boundary, visible through glazing.
  for(const s of both)for(let k=0;k<10;k++){
    const x=s*(17.4+random()*2.9),z=k===9?43.2:-15.4+k*4.18;
    // Last pair belongs behind the opposite neighbor houses, not in street asphalt.
    add(k%4===0?'kelapa':'kamboja',x,k===9?-.079:0,z,1.23+random()*(k%4===0?.39:1.04),true);
  }
  for(const s of both)for(let k=0;k<10;k++){
    add(k%5===2?'kelapa':'kamboja',-20+k*4.51,0,s<0?-17.57-random()*2.13:27.17+random()*1.95,1.32+random()*(k%5===2?.36:1.28),true);
  }
  // The enlarged legacy villas reuse lots that once held only flat scenery.
  // Preserve the 50 deterministic trees, species, yaw and original two
  // relocated road-regression trunks; move/reduce individual crowns using
  // measured rendered vertex extents versus all real house and road hulls.
  // Coordinates below are actual supported lawn roots; factors retain a
  // mature canopy where it fits and make narrow villa-garden trees ornamental.
  // Indices are seeded TREE order (not world piece indices).
  const safeRoots:readonly (readonly [number,number,number,number]|null)[]=[
    [-14.915,-0.027,7.89,0.85],
    [15,-0.027,10.25,0.9],
    [-14.92,-0.027,-5.85,0.9],
    [11.23,-0.027,-11.672,0.75],
    [2.4,-0.027,10.856,0.55],
    [-15.45,-0.027,0.48,0.55],
    [-8.21,-0.027,-11.391,0.5],
    [15.467,-0.027,-10.156,0.55],
    [-15.5,-0.027,14.5,0.55],
    [15.25,-0.027,14.5,0.55],
    [-18.337,0.001,-15.4,1],
    [-16.5,0.001,-10,1],
    [-23.5,0.001,-13,1],
    [-19.5,0.001,4,1],
    [-25.5,0.001,4,1],
    [-18.64,0.001,5.5,1],
    [-30.5,0.001,4,1],
    [-15.5,-0.078,29,1],
    [-15.5,-0.078,34,1],
    null,
    [18.5,-0.078,-15,1],
    [21.5,-0.078,-12,1],
    [16.5,-0.078,-3,0.9],
    [19.5,-0.078,4,1],
    [23.5,-0.078,4,0.7],
    [28.5,-0.078,4,1],
    [32.5,-0.078,8,0.8],
    [24.4,-0.078,34,0.9],
    [22.5,-0.078,29,0.7],
    null,
    [-21.5,0.001,-21,1],
    [-12.5,-0.078,-15,1],
    [-7.5,-0.078,-15,0.95],
    [-2.5,-0.078,-16,0.95],
    [2.5,-0.078,-16,1],
    [7.5,-0.078,-16,0.8],
    [7.5,-0.078,-34,0.95],
    [12.5,-0.078,-16,0.9],
    [24.5,-0.078,-15,1],
    [29.5,-0.078,-15,1],
    [-23.5,0.001,44,1],
    [-11.5,-0.078,43,1],
    [-10.98,-0.078,27.742,1],
    [4.5,-0.078,30,0.8],
    [3.5,-0.078,36,0.95],
    [2.5,-0.078,44,1],
    [9.5,-0.078,44,1],
    [28.5,-0.078,38,1],
    [30.5,-0.078,44,1],
    [24.5,-0.078,42,0.95],
  ];
  const treeItems=items.filter(p=>isTree(p.species));
  if(treeItems.length!==safeRoots.length)throw Error('Native tree clearance plan count drift');
  for(const [i,p] of treeItems.entries()){
    const adjustment=safeRoots[i];if(!adjustment)continue;
    const [x,y,z,factor]=adjustment;
    p.scale*=factor;p.base=[x,y+rootHeight[p.species]*p.scale,z];
  }
  return items;
}
const flora=plants();

// The CPU compatibility renderer gets a deliberately different mesh budget.
// These low-resolution leaf silhouettes retain the same roots and profile.
function fallback(f:Shop,p:Plant){
  const {species,scale:s,base,yaw}=p;
  const vs:V3[]=[],fs:number[][]=[];
  const count=species==='kelapa'?10:species==='kamboja'?12:7;
  for(let i=0;i<count;i++){
    const a=i*GOLDEN+yaw;
    const radius=s*(species==='kelapa'?1.86:species==='kamboja'?1.38:species==='semak'?.44:.61);
    const height=s*(species==='kelapa'?.91:species==='kamboja'?1.36:species==='pisang'?1.44:.56);
    const tipX=Math.cos(a)*radius,tipZ=Math.sin(a)*radius;
    const j=vs.length,mid=height*(.46+i/count*.62);
    const w=(species==='kamboja'?.41:.19);
    vs.push([0,0,0],[tipX*.58-tipZ*w,mid,tipZ*.58+tipX*w],[tipX*.58+tipZ*w,mid,tipZ*.58-tipX*w],
      [tipX,(species==='kelapa'?-.48:.5)*height,tipZ]);
    fs.push([j,j+1,j+2],[j+1,j+3,j+2],[j+2,j+1,j],[j+2,j+3,j+1]);
  }
  const proxy=f.mesh('garden.canopy',vs.map(v=>[v[0]+base[0],v[1]+base[1],v[2]+base[2]]),fs);
  proxy.surface='foliage-proxy';
}
export function landscapeGeometry(w:World){
  Object.assign(w.palette,{
    'garden.canopy':{color:'#657b40',roughness:.88},
    'garden.trunk':{color:'#79634f',texture:'walnut',repeat:[1.3,.58],roughness:.94},
    'garden.bark':{color:'#766855',roughness:.87},
    'garden.road':{color:'#b2ae9b',roughness:.89},
    'garden.ochre':{color:'#876653',roughness:.83},
  });
  const garden=new Shop(w,'EXT_GARDEN'),street=new Shop(w,'EXT_STREET');
  let index=0;
  for(const p of flora){
    const {species,scale,base:[x,y,z],far}=p;
    const f=far||z>17?street:garden;
    if(isTree(species)){
      const h=scale*rootHeight[species],d=scale*(species==='kelapa'?.206:.218);
      const trunk=()=>{
        f.post('garden.trunk',[x,y-h*.5,z],d,h,!far);
        f.post('garden.bark',[x,y-h+.087,z],d*1.37,.244);
        if(species==='kelapa')f.post('garden.bark',[x,y-.248*scale,z],d*1.45,.492*scale);
        else for(let i=0;i<3;i++){
          const a=i*GOLDEN+p.yaw;
          f.rod('garden.bark',[x,y-.631*scale,z],[x+Math.cos(a)*.614*scale,y+.464*scale,z+Math.sin(a)*.614*scale],d*.47);
        }
      };
      if(far)trunk();
      else garden.bind(4,'garden.tree.'+(++index),'inspect',species==='kelapa'?'Palem kelapa':'Kamboja putih',[x,1.22,z],trunk,
        {detail:species==='kelapa'?'Tajuk palem menaungi jalur samping rumah.':'Batang bercabang rendah dan bunga putih di ujung-ujung ranting.'});
    }
    // Collection of low-poly proxies for phone/CPU compatibility. The native
    // renderer replaces their material with the instanced blade meshes below.
    if(!far||isTree(species))fallback(f,p);
  }
  for(const s of both){
    const f=new Shop(w,'EXT_GARDEN',[s*3.132,.003,7.412]);
    f.bind(4,'garden.pot.'+s,'inspect','Pot batu dengan daun tropis',[0,.468,0],()=>{
      f.post('garden.pebble',[0,.252,0],.658,.51,true);
      f.ring('limestone',[0,.51,0],.309,.032);
      f.post('soil',[0,.511,0],.553,.014);
    },{detail:'Pot andesit di sisi foyer. Daun lebar melindungi pangkal tanaman dari matahari.'});
    fallback(f,{base:[0,.513,0],scale:.68,yaw:.811,species:'pisang',far:false});
  }
  const n=new Shop(w,'EXT_STREET');
  // Ten legacy neighbors around the original house are the actual plain
  // beige hip-roof scenery visible from the connector. Retain the existing
  // material batching for trim and furnished room detail. All ten original
  // legacy villas now fit the explicit native western extension; each gets
  // wall/floor/door/stair collision. The 46 distant backdrop villas remain
  // nonplayable scenery, and the original house lot envelopes are unchanged.
  type NeighborMaterial='walls'|'stone'|'roof'|'timber'|'frame'|'glass'|'interior';
  const neighborMaterials:NeighborMaterial[]=['walls','stone','roof','timber','frame','glass','interior'];
  Object.assign(w.palette,{
    'garden.neighbor.walls.0':{color:'#e0d7c6',texture:'limestone',repeat:[2.7,2.1],roughness:.82},
    'garden.neighbor.walls.1':{color:'#c5c9c5',texture:'limestone',repeat:[2.7,2.1],roughness:.82},
    'garden.neighbor.walls.2':{color:'#cbbfae',texture:'limestone',repeat:[2.7,2.1],roughness:.82},
    'garden.neighbor.walls.3':{color:'#dfd8cb',texture:'limestone',repeat:[2.7,2.1],roughness:.82},
    'garden.neighbor.stone':{color:'#a69b88',texture:'travertine',repeat:[2.1,1.3],roughness:.74},
    'garden.neighbor.roof':{color:'#3c3b36',roughness:.67,metalness:.20},
    'garden.neighbor.timber':{color:'#926342',texture:'teak',repeat:[2.1,1.3],roughness:.68},
    'garden.neighbor.frame':{color:'#383f3e',roughness:.36,metalness:.41},
    'garden.neighbor.glass':{color:'#7faaa9',roughness:.15,metalness:.16,opacity:.37},
    'garden.neighbor.interior':{color:'#857565',roughness:.89},
  });
  Object.assign(w.palette,NEIGHBOR_INTERIOR_MATERIALS);
  function buildNeighbor(x:number,z:number,oldHeight:number,variant:number){
    const accessible=true,id='legacyvilla.'+String(variant+1).padStart(2,'0');
    const lowerZone='LEGACY_VILLA_'+String(variant+1).padStart(2,'0')+'_GF';
    const upperZone='LEGACY_VILLA_'+String(variant+1).padStart(2,'0')+'_L2';
    const axis=z<0&&z>-18?'x':'z',direction=axis==='x'?-Math.sign(x):z>=28?-1:1;
    const uLimit=(axis==='x'?11.30:13.16)*.5,vLimit=(axis==='x'?13.16:11.30)*.5;
    const shapes=Object.fromEntries(neighborMaterials.map(material=>[material,{vertices:[] as V3[],faces:[] as number[][]}])) as Record<NeighborMaterial,{vertices:V3[];faces:number[][]}>;
    const toWorld=(u:number,y:number,v:number):V3=>axis==='x'?[x+direction*v,y,z-direction*u]:[x+direction*u,y,z+direction*v];
    const details=new Map<string,{vertices:V3[];faces:number[][]}>();let serial=0;
    const shellKey=(material:NeighborMaterial)=>'garden.neighbor.'+material+(material==='walls'?'.'+(variant%4):'');
    const bounds=(u1:number,u2:number,y1:number,y2:number,v1:number,v2:number)=>{
      const a=toWorld(u1,y1,v1),b=toWorld(u2,y2,v2);
      const min=a.map((v,i)=>Math.min(v,b[i])) as V3,max=a.map((v,i)=>Math.max(v,b[i])) as V3;
      return {min,max};
    };
    const native=(material:string,key:string,u1:number,u2:number,y1:number,y2:number,v1:number,v2:number,solid:boolean,zone='EXT_STREET')=>{
      const {min,max}=bounds(u1,u2,y1,y2,v1,v2);
      const p=n.box(material,min.map((v,i)=>(v+max[i])*.5) as V3,min.map((v,i)=>max[i]-v) as V3,solid);
      p.id=id+'.'+key+'.'+serial++;p.zone=zone;
      if(solid)p.surface=material.includes('timber')||material.includes('wood')?'wood':'stone';
      return p;
    };
    const add=(shape:{vertices:V3[];faces:number[][]},material:string,key:string,u1:number,u2:number,y1:number,y2:number,v1:number,v2:number,solid=false,zone='EXT_STREET')=>{
      if(u2-u1<.004||y2-y1<.004||v2-v1<.004)return;
      if(u1<-uLimit-.00001||u2>uLimit+.00001||v1<-vLimit-.00001||v2>vLimit+.00001)throw Error('Neighbor envelope '+variant+' '+key);
      if(solid&&accessible){native(material,key,u1,u2,y1,y2,v1,v2,true,zone);return;}
      const i=shape.vertices.length;
      shape.vertices.push(toWorld(u1,y1,v1),toWorld(u2,y1,v1),toWorld(u2,y2,v1),toWorld(u1,y2,v1),toWorld(u1,y1,v2),toWorld(u2,y1,v2),toWorld(u2,y2,v2),toWorld(u1,y2,v2));
      for(const face of [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2]])shape.faces.push(face.map(k=>i+k));
    };
    const prism=(material:NeighborMaterial,u1:number,u2:number,y1:number,y2:number,v1:number,v2:number,solid=false,zone='EXT_STREET')=>add(shapes[material],shellKey(material),material,u1,u2,y1,y2,v1,v2,solid,zone);
    const interior=(material:string,key:string,u1:number,u2:number,y1:number,y2:number,v1:number,v2:number,solid=false,zone='EXT_STREET')=>{
      let shape=details.get(material);if(!shape){shape={vertices:[],faces:[]};details.set(material,shape);}
      add(shape,material,key,u1,u2,y1,y2,v1,v2,solid,zone);
    };
    const facePrism=(material:NeighborMaterial,axis:'u'|'v',side:number,at:number,a:number,b:number,y1:number,y2:number,d1:number,d2:number,solid=false)=>{
      const lo=at+Math.min(side*d1,side*d2),hi=at+Math.max(side*d1,side*d2);
      if(axis==='v')prism(material,a,b,y1,y2,lo,hi,solid);else prism(material,lo,hi,y1,y2,a,b,solid);
    };
    type Opening={a:number;b:number;bottom:number;top:number;door?:boolean;screen?:boolean;entry?:boolean;open?:boolean};
    const wall=(axis:'u'|'v',side:number,at:number,a:number,b:number,y1:number,y2:number,openings:Opening[],clad=false)=>{
      const solid=clad?'stone':'walls',p=(material:NeighborMaterial,lo:number,hi:number,bot:number,top:number,n1:number,n2:number,collides=material===solid||material==='glass')=>facePrism(material,axis,side,at,lo,hi,bot,top,n1,n2,collides);
      let cursor=a;
      for(const o of [...openings].sort((l,r)=>l.a-r.a)){
        p(solid,cursor,o.a,y1,y2,-.18,.04);
        p(solid,o.a,o.b,y1,o.bottom,-.18,.04);
        p(solid,o.a,o.b,o.top,y2,-.18,.04);
        // Deep perimeter reveals and dark aluminum members surround real
        // apertures. Glazing is recessed behind the projecting stone edge.
        const k=.065;
        p('frame',o.a,o.a+k,o.bottom,o.top,-.075,.055);
        p('frame',o.b-k,o.b,o.bottom,o.top,-.075,.055);
        if(!o.door&&!o.open)p('frame',o.a,o.b,o.bottom,o.bottom+k,-.075,.055);
        p('frame',o.a,o.b,o.top-k,o.top,-.075,.055);
        if(o.open){
          // Interior opening has a real unobstructed threshold.
        }else if(o.door){
          if(o.entry&&accessible){
            n.bind(0,id+'.frontdoor','hinge','Pintu masuk vila '+String(variant+1).padStart(2,'0'),toWorld((o.a+o.b)*.5,(o.bottom+o.top)*.5,at),()=>{
              native(shellKey('timber'),'door',o.a+k,o.b-k,o.bottom+.025,o.top-k,at-.10,at-.045,true,lowerZone);
              native(shellKey('frame'),'handle',o.b-.19,o.b-.13,o.bottom+.91,o.bottom+1.16,at-.04,at+.025,false,lowerZone);
            },{pivot:toWorld(o.a+k,o.bottom,at-.0725),axis:'y',angle:Math.PI*.5,initial:1,detail:'Pintu utama menuju foyer, ruang keluarga, dapur dan tangga vila.'});
          }else{
            p('timber',o.a+k,o.b-k,o.bottom+.025,o.top-k,-.10,-.06);
            p('frame',o.b-.19,o.b-.13,o.bottom+.84,o.bottom+1.17,-.025,.02);
          }
        }else{
          p('glass',o.a+k,o.b-k,o.bottom+k,o.top-k,-.055,-.02);
          const mullions=o.b-o.a>2.15?2:1;
          for(let j=1;j<=mullions;j++){
            const mid=o.a+(o.b-o.a)*j/(mullions+1);
            p('frame',mid-.028,mid+.028,o.bottom+k,o.top-k,-.065,.028);
          }
          // Projecting sill is stone rather than a floating colored pane.
          p('stone',o.a-.05,o.b+.05,o.bottom-.055,o.bottom+.018,-.12,.10);
          if(o.screen){
            const width=(o.b-o.a)*.39,from=(variant%2?o.b-width:o.a);
            p('timber',from,from+width,o.bottom,o.bottom+.045,.09,.175);
            p('timber',from,from+width,o.top-.045,o.top,.09,.175);
            for(let u=from+.04;u<=from+width-.04;u+=.155)p('timber',u-.037,u+.037,o.bottom+.045,o.top-.045,.085,.155);
          }
        }
        cursor=o.b;
      }
      p(solid,cursor,b,y1,y2,-.18,.04);
    };
    const windows=(a:number,b:number,y1:number,y2:number,count:number,style:boolean,screen=false):Opening[]=>{
      const span=(b-a)/count,margin=Math.max(.24,span*(style?.13:.19));
      return Array.from({length:count},(_,i)=>({a:a+i*span+margin,b:a+(i+1)*span-margin,bottom:y1+(style?.23:.46),top:y2-.29,screen:screen&&i===variant%count}));
    };
    const ground=-.079;
    // Even the shortest old house gets two actual levels; the total height
    // remains below its previous hip-roof apex.
    const roofTop=Math.min(oldHeight+1.70,Math.max(5.52,oldHeight+.52));
    const first=Math.min(2.88+(variant%3)*.14,roofTop-.23-.29-.135-2.08);
    const lowU1=-uLimit+.54+(variant%2)*.12,lowU2=uLimit-.55;
    const lowV1=-vLimit+.54,lowV2=vLimit-1.65-(variant%3)*.12;
    const doorCenter=variant%2===0?-.55:.55,entryHalf=.66+(variant%3)*.06;
    const split=(variant%3-1)*.72,left=lowU1+.06,right=lowU2-.06,highFloor=first+.035,upperFoot=highFloor+.10;
    const stairU1=split+.46,stairU2=stairU1+1.43,stairStart=lowV2-.98,stairEnd=lowV1+1.65;
    const hole={a:stairU1-.055,b:stairU2+.055,c:stairEnd-.045,d:stairStart+.045};
    const floorSlab=(material:NeighborMaterial,a:number,b:number,c:number,d:number,y1:number,y2:number,zone:string)=>{
      const l=Math.max(a,hole.a),r=Math.min(b,hole.b),n=Math.max(c,hole.c),f=Math.min(d,hole.d);
      if(l>=r||n>=f){prism(material,a,b,y1,y2,c,d,true,zone);return;}
      prism(material,a,l,y1,y2,c,d,true,zone);prism(material,r,b,y1,y2,c,d,true,zone);
      prism(material,l,r,y1,y2,c,n,true,zone);prism(material,l,r,y1,y2,f,d,true,zone);
    };
    const entrance:Opening={a:doorCenter-entryHalf,b:doorCenter+entryHalf,bottom:.20,top:first-.24,door:true,entry:true};
    const frontage:Opening[]=[
      {a:lowU1+.53,b:entrance.a-.38,bottom:.29,top:first-.25,screen:variant%2===0},
      entrance,
      {a:entrance.b+.38,b:lowU2-.52,bottom:.25,top:first-.25,screen:variant%2===1},
    ];
    prism('stone',lowU1-.12,lowU2+.12,ground,.10,lowV1-.12,lowV2+.12,true,lowerZone);
    prism('walls',lowU1,lowU2,.10,.20,lowV1,lowV2,true,lowerZone);
    wall('v',1,lowV2,lowU1,lowU2,.20,first,frontage);
    wall('v',-1,lowV1,lowU1,lowU2,.20,first,windows(lowU1,lowU2,.20,first,variant%2+2,true,variant%3===0));
    for(const side of both)wall('u',side,side===-1?lowU1:lowU2,lowV1,lowV2,.20,first,windows(lowV1,lowV2,.20,first,2+(variant%2),variant%3===1,variant%3===2),variant%4===side+1);
    // Actual transverse ceiling/floor assembly leaves the full stair atrium
    // open, not a painted seam. Every furnished room has distinct finishes.
    floorSlab('stone',lowU1-.16,lowU2+.16,lowV1-.16,lowV2+.25,first-.13,highFloor,upperZone);
    prism('interior',lowU1+.22,lowU1+.31,.20,first-.15,-.14,.14);
    const room=(kind:NeighborRoomType,r:RoomRect,key:string,zone:string)=>{
      const roomZone=zone+'_'+key.toUpperCase();
      type Fixture={name:string;kind:Entity['kind'];effect:string;label:string;focus?:V3;parts:Piece[]};
      const fixtures=new Map<string,Fixture>();
      function fixture(k:string):Fixture|undefined{
        let f:Omit<Fixture,'parts'>|undefined;
        if(/^living\.(base|seat|back|arm\.|cushion)/.test(k))f={name:'sofa',kind:'seat',effect:'sofa',label:'Sofa ruang keluarga'};
        else if(/^bedroom\.(bed\.frame|mattress|cover|headboard|pillow\.)/.test(k))f={name:'bed',kind:'lie',effect:'bed',label:'Tempat tidur'};
        else if(/^study\.chair(?:back)?$/.test(k))f={name:'studyseat',kind:'seat',effect:'studyseat',label:'Kursi ruang kerja'};
        else if(/^kitchen\.chair\.(?:back\.)?-?1$/.test(k))f={name:'diningseat.'+k.split('.').at(-1),kind:'seat',effect:'diningseat',label:'Kursi meja makan'};
        else if(/^(kitchen\.sink|bath\.basin)\./.test(k))f={name:'sink',kind:'water',effect:'sink',label:'Wastafel'};
        else if(/^(kitchen\.faucet|bath\.tap)\./.test(k))f={name:'tap',kind:'water',effect:'tap',label:'Keran air'};
        else if(/^kitchen\.hob(?:\.|$)/.test(k))f={name:'cooktop',kind:'appliance',effect:'cooktop',label:'Kompor'};
        else if(/^bath\.(toilet\.|cistern$)/.test(k))f={name:'toilet',kind:'water',effect:'flush',label:'Kloset'};
        if(!f)return;
        let group=fixtures.get(f.name);if(!group){group={...f,parts:[]};fixtures.set(f.name,group);}
        return group;
      }
      furnishNeighborRoom(kind,r,(material,k,a,b,y1,y2,c,d,solid)=>{
        // Only one actual pooled light circuit per room, never dozens of new
        // renderer lights. Other decorative diffusers share static batches.
        if(accessible&&material==='neighbor.int.light'&&k==='ceiling.diffuser'){
          const circuit=id+'.light.'+key;
          const p=native(material,key+'.'+k,a,b,y1,y2,c,d,false,roomZone);
          p.role='FUNCTIONAL';p.parent=circuit;
          w.entities.push({id:circuit,zone:roomZone,kind:'light',label:'Lampu '+key,position:p.position,pieces:[p.id],initial:1,
            detail:'Lampu plafon ruangan vila; dapat dinyalakan atau dimatikan.'});
        }else{
          const group=accessible?fixture(k):undefined;
          if(!group){interior(material,key+'.'+k,a,b,y1,y2,c,d,solid,zone);return;}
          const part=native(material,key+'.'+k,a,b,y1,y2,c,d,!!solid,roomZone);
          group.parts.push(part);
          // Actual interaction anchor belongs to the visible seat, mattress,
          // sink floor or water outlet, not a floating room-wide trigger.
          if(k==='living.seat'||k==='bedroom.mattress'||k==='study.chair'||/^kitchen\.chair\.-?1$/.test(k)||k.endsWith('sink.bottom')||k.endsWith('basin.bottom')||k==='kitchen.hob'||k==='bath.toilet.bowl')
            group.focus=toWorld((a+b)/2,y2,(c+d)/2);
          if(k.endsWith('spout'))group.focus=toWorld((a+b)/2,(y1+y2)/2,(c+d)/2);
        }
      },variant);
      // Room-local obstacle list once per room; no exhaustive world scan for
      // every trial exit. This keeps startup and tests bounded on the laptop.
      const roomBounds=bounds(r.u1,r.u2,r.floor,r.floor+1.77,r.v1,r.v2);
      const obstacles=w.pieces.filter(b=>b.collider&&[0,1,2].every(i=>
        b.position[i]+b.size[i]/2>roomBounds.min[i]-(i===1?0:.315)&&
        b.position[i]-b.size[i]/2<roomBounds.max[i]+(i===1?0:.315)));
      function standExit(anchor:V3):V3|undefined{
        let best:V3|undefined,score=Infinity;
        for(let u=r.u1+.34;u<=r.u2-.34;u+=.16)for(let v=r.v1+.34;v<=r.v2-.34;v+=.16){
          const p=toWorld(u,r.floor,v),distance=Math.hypot(p[0]-anchor[0],p[2]-anchor[2]);if(distance>.05&&distance<score){
            const blocked=obstacles.some(b=>{
              if(!b.collider)return false;
              const top=b.position[1]+b.size[1]/2,base=b.position[1]-b.size[1]/2;
              if(top<=p[1]+.001||base>=p[1]+1.77-.001)return false;
              const dx=Math.max(0,Math.abs(p[0]-b.position[0])-b.size[0]/2),dz=Math.max(0,Math.abs(p[2]-b.position[2])-b.size[2]/2);
              return dx*dx+dz*dz<.315*.315;
            });
            if(!blocked){best=p;score=distance;}
          }
        }
        return best;
      }
      for(const f of fixtures.values()){
        if(!f.focus)continue;
        const rest=f.kind==='seat'||f.kind==='lie';
        // The original villa 04 sofa was reachable by a ray from a cramped
        // side gap, but the front corridor gives a much better real approach.
        const exit=rest?(variant===3&&key==='living'&&f.name==='sofa'?toWorld(r.u1+1.4,r.floor,r.v2-.63):standExit(f.focus)):undefined;
        if(rest&&!exit)continue; // Never advertise a rest action without a legal standing route.
        const entityId=id+'.'+key+'.'+f.name,position=f.focus;
        for(const p of f.parts){p.role='FUNCTIONAL';p.parent=entityId;}
        const forward=toWorld(1,0,0),origin=toWorld(0,0,0),angle=Math.atan2(-(forward[0]-origin[0]),-(forward[2]-origin[2]));
        w.entities.push({id:entityId,zone:roomZone,kind:f.kind,effect:f.effect,label:f.label,position,pieces:f.parts.map(p=>p.id),
          initial:0,...(rest?{anchor:position,exit,angle}:{}),detail:rest?'Gunakan furnitur dan berdiri kembali di jalur yang bebas.':'Perlengkapan rumah yang dapat dioperasikan.'});
      }
      if(accessible){
        const b=bounds(r.u1,r.u2,r.floor-.03,r.ceiling,r.v1,r.v2);
        w.zones.push({id:zone+'_'+key.toUpperCase(),label:kind==='living'?'Ruang keluarga':kind==='kitchen'?'Dapur dan ruang makan':kind==='bedroom'?'Kamar tidur':kind==='bath'?'Kamar mandi':'Ruang kerja',...b,anchor:toWorld((r.u1+r.u2)/2,r.floor,(r.v1+r.v2)/2),floor:r.floor});
      }
    };
    const partition=(axis:'u'|'v',at:number,a:number,b:number,door:number,y1:number,y2:number,zone:string)=>{
      const emit=(lo:number,hi:number,bot:number,top:number)=>axis==='v'?
        interior('neighbor.int.plaster','partition',lo,hi,bot,top,at-.065,at+.065,true,zone):
        interior('neighbor.int.plaster','partition',at-.065,at+.065,bot,top,lo,hi,true,zone);
      // Keep >1m clear doorway, including the shared corridor by the stairs.
      emit(a,door-.56,y1,y2);emit(door+.56,b,y1,y2);emit(door-.56,door+.56,y1+2.02,y2);
    };
    const gCeil=first-.13,gFoot=.20,midV=(lowV1+lowV2)*.5;
    const lr=stairU1-.72,rr=stairU2+.32;
    const leftHall=Math.min(lr-.48,doorCenter-entryHalf-.38);
    partition('v',midV,lowU1+.20,leftHall,lowU1+(leftHall-lowU1)*.73,gFoot,gCeil,lowerZone);
    partition('u',leftHall,lowV1+.25,lowV2-.25,midV+.80,gFoot,gCeil,lowerZone);
    room('living',{u1:lowU1+.22,u2:leftHall-.09,v1:midV+.10,v2:lowV2-.22,floor:gFoot,ceiling:gCeil},'living',lowerZone);
    room('kitchen',{u1:lowU1+.22,u2:leftHall-.09,v1:lowV1+.22,v2:midV-.10,floor:gFoot,ceiling:gCeil},'kitchen',lowerZone);
    // The compact ground-level guest/study wing is independent from the
    // entrance to the 1.43m stair and its landing.
    const rmid=(lowV1+lowV2)*.5-.54;
    partition('v',rmid,rr,lowU2-.20,rr+(lowU2-rr)*.31,gFoot,gCeil,lowerZone);
    room('study',{u1:rr+.07,u2:lowU2-.22,v1:rmid+.10,v2:lowV2-.22,floor:gFoot,ceiling:gCeil},'study',lowerZone);
    room('bedroom',{u1:rr+.07,u2:lowU2-.22,v1:lowV1+.22,v2:rmid-.10,floor:gFoot,ceiling:gCeil},'guest',lowerZone);
    // All houses, including distant non-enterable ones, get physical-looking
    // stairs and handrails. Playable six also expose the shared continuous
    // native stair slope and safe upper landing.
    const rise=upperFoot-gFoot,steps=Math.ceil(rise/.172),run=(stairStart-stairEnd)/steps;
    for(let j=0;j<steps;j++){
      const v=stairStart-(j+1)*run,y=gFoot+(j+1)*rise/steps;
      prism('timber',stairU1,stairU2,y-.105,y,v,v+run+.01);
      prism('frame',stairU1-.018,stairU1+.012,y,y+.83,v+.08,v+.125);
      prism('frame',stairU2-.012,stairU2+.018,y,y+.83,v+.08,v+.125);
      prism('timber',stairU1-.05,stairU1+.01,y+.82,y+.89,v,v+run+.015);
      prism('timber',stairU2-.01,stairU2+.05,y+.82,y+.89,v,v+run+.015);
    }
    if(accessible){
      const b=bounds(stairU1,stairU2,gFoot,upperFoot,stairEnd,stairStart);
      w.stairs.push({...b,from:gFoot,to:upperFoot,direction:axis==='x'?(direction===1?'x-':'x+'):(direction===1?'z-':'z+')});
      for(const [zone,a,b,c,d,floor,ceiling,label] of [
        [lowerZone,lowU1,lowU2,lowV1,lowV2,gFoot,gCeil,'Lantai dasar vila'],
        [upperZone,left,right,lowV1+.12,lowV2+.05,upperFoot,roofTop-.52,'Lantai atas vila'],
      ] as const)w.zones.push({id:zone,label,...bounds(a,b,floor-.035,ceiling,c,d),anchor:toWorld((a+b)*.5,floor,(c+d)*.5),floor});
    }
    // Vary the location of the entry loggia and the canopy's bay. All outer
    // columns, canopy edges, screen fins and balcony ledges stay in lot bounds.
    const canopyV=vLimit-.16,carSide=variant%2===0?1:-1;
    const ca=carSide===1?doorCenter-.13:lowU1-.18,cb=carSide===1?lowU2+.18:doorCenter+.13;
    const canopyY=first-.23+(variant%3)*.025;
    prism('timber',ca,cb,canopyY-.12,canopyY,lowV2-.15,canopyV);
    prism('roof',ca-.06,cb+.06,canopyY,canopyY+.19,lowV2-.19,canopyV+.06);
    for(const u of [carSide===1?cb-.19:ca+.19,doorCenter+carSide*(entryHalf+.36)])prism('stone',u-.14,u+.14,.10,canopyY-.12,canopyV-.39,canopyV-.11,true);
    // Two upper volumes share a closed party wall but intentionally differ
    // in front setback, width, eave height and cladding across ten villas.
    for(const wing of [0,1] as const){
      const ua=wing===0?left:split,ub=wing===0?split:right;
      const va=lowV1+.18+(variant+wing)%3*.12;
      const vb=lowV2-.12+((variant+wing*2)%4)*.28;
      const top=roofTop-((variant+wing)%2)*.29;
      const shellTop=top-.23;
      floorSlab('walls',ua,ub,va,vb,highFloor,upperFoot,upperZone);
      const clad=(variant+wing)%3===1;
      wall('v',1,vb,ua,ub,highFloor+.10,shellTop,windows(ua,ub,highFloor+.10,shellTop,1+(variant+wing)%2,true,(variant+wing)%2===0),clad);
      wall('v',-1,va,ua,ub,highFloor+.10,shellTop,windows(ua,ub,highFloor+.10,shellTop,1+(variant+wing)%2,false,(variant+wing)%3===0),!clad&&variant%3===0);
      const side=wing===0?-1:1;
      wall('u',side,wing===0?ua:ub,va,vb,highFloor+.10,shellTop,windows(va,vb,highFloor+.10,shellTop,2+(variant%2),variant%2===1,(variant+wing)%3===0),clad);
      const partyDoor=(stairEnd+va)*.5,door:Opening={a:partyDoor-.55,b:partyDoor+.55,bottom:upperFoot,top:Math.min(shellTop-.06,upperFoot+2.02),open:true};
      if(wing===0)wall('u',1,split,va,vb,upperFoot,shellTop,[door]);
      else{
        // The shared wall is authored once; close only protruding end returns.
        const commonVa=lowV1+.18+variant%3*.12,commonVb=lowV2-.12+(variant%4)*.28;
        if(va<commonVa)wall('u',-1,split,va,commonVa,upperFoot,shellTop,[]);
        if(vb>commonVb)wall('u',-1,split,commonVb,vb,upperFoot,shellTop,[]);
      }
      const ceiling=shellTop-.015,upperMid=(va+vb)*.5;
      if(wing===0){
        const corridor=ub-1.05;
        partition('v',upperMid,ua+.22,corridor,ua+(corridor-ua)*.66,upperFoot,ceiling,upperZone);
        room('bedroom',{u1:ua+.24,u2:corridor-.07,v1:upperMid+.10,v2:vb-.22,floor:upperFoot,ceiling},'master',upperZone);
        room('living',{u1:ua+.24,u2:corridor-.07,v1:va+.22,v2:upperMid-.10,floor:upperFoot,ceiling},'upperlounge',upperZone);
      } else {
        const rightRoom=stairU2+.82;
        partition('v',upperMid, rightRoom,ub-.20,rightRoom+(ub-rightRoom)*.4,upperFoot,ceiling,upperZone);
        room('bedroom',{u1:rightRoom+.04,u2:ub-.22,v1:upperMid+.10,v2:vb-.22,floor:upperFoot,ceiling},'secondary',upperZone);
        room('bath',{u1:rightRoom+.04,u2:ub-.22,v1:va+.22,v2:upperMid-.10,floor:upperFoot,ceiling},'bath',upperZone);
        // The landing guard is physical, alongside rather than across stairs.
        for(const [a,b] of [[stairU1-.08,stairU1-.025],[stairU2+.025,stairU2+.08]]){
          prism('frame',a,b,upperFoot,upperFoot+.96,stairEnd+.06,Math.min(stairStart,vb-.14),true,upperZone);
        }
      }
      const roofA=wing===0?ua-.31:ua,roofB=wing===0?ub:ub+.31;
      const roofV1=va-.31,roofV2=vb+.41+((variant+wing)%3)*.055;
      prism('timber',roofA,roofB,shellTop-.005,shellTop+.085,roofV1,roofV2,true,upperZone);
      prism('roof',roofA-.02,roofB+.02,shellTop+.085,top,roofV1-.03,roofV2+.03);
      // Split balcony / raised planter ledge under one full-height upper bay.
      if(wing===variant%2){
        const a=ua+.24,b=ub-.24,v=vb+.34;
        prism('stone',a,b,highFloor-.11,highFloor+.085,vb-.12,v);
        prism('frame',a,b,highFloor+.83,highFloor+.89,v-.05,v);
        for(const u of [a+.06,b-.06])prism('frame',u-.027,u+.027,highFloor+.085,highFloor+.83,v-.05,v);
        prism('glass',a+.09,b-.09,highFloor+.12,highFloor+.82,v-.047,v-.027);
      }
    }
    for(const material of neighborMaterials){
      const p=shapes[material];if(p.vertices.length){const mesh=n.mesh(shellKey(material),p.vertices,p.faces);mesh.id=id+'.shell.'+material;}
    }
    for(const [material,p] of details)if(p.vertices.length){const mesh=n.mesh(material,p.vertices,p.faces);mesh.id=id+'.furnishings.'+material;}

  }
  let neighbour=0;
  for(const [x,z,ht] of [[-26,-5,5.54],[26,-4,6.46],[-24,13,4.02],[24,13,5.6],[-11,-24,5.6],[6,-25,6.1],[22,-24,7.12],[14,34,6.44],[-6,34,5.08],[-25,34,5.5]])buildNeighbor(x,z,ht,neighbour++);
}

class Branchwork{
  vs:number[]=[];rgb:number[]=[];faces:number[]=[];rand:()=>number;
  color=new T.Color();
  constructor(key:number){this.rand=seed(key);}
  point(p:V3,c:number,k:number){
    this.vs.push(...p);this.color.setHex(c).multiplyScalar(k);
    this.rgb.push(this.color.r,this.color.g,this.color.b);
    return this.vs.length/3-1;
  }
  triangle(a:number,b:number,c:number){this.faces.push(a,b,c);}
  blade(at:V3,a:number,len:number,up:number,arch:number,width:number,shade:number,c:number,segments=4){
    let left=0,center=0,right=0;
    const cos=Math.cos(a),sin=Math.sin(a),rip=this.rand()*.23+.045;
    for(let i=0;i<=segments;i++){
      const u=i/segments;
      const delta=arch*u*(1-u)*4;
      const w=width*Math.max(.015,Math.pow(Math.sin(pi*u),.73));
      const x=at[0]+len*cos*u,y=at[1]+up*u+delta,z=at[2]+len*sin*u;
      const exposure=shade*(.42+.74*Math.pow(u,.52));
      const l=this.point([x-w*sin,y+w*rip,z+w*cos],c,exposure*.87);
      const k=this.point([x,y+w*.392,z],c,exposure*1.21);
      const r=this.point([x+w*sin,y-w*rip,z-w*cos],c,exposure*.76);
      if(i>0){this.triangle(left,l,center);this.triangle(center,l,k);this.triangle(center,k,right);this.triangle(right,k,r);}
      left=l;center=k;right=r;
    }
  }
  palm(far=false){
    for(let i=0;i<22;i++){
      const a=GOLDEN*i+this.rand()*.15,c=Math.cos(a),s=Math.sin(a);
      const k=i/22,len=1.72+.67*this.rand()-.62*k*k;
      const elevation=-.92+2.57*k;
      const arch=.67+.29*this.rand()-k*.35;
      this.blade([0,0,0],a,len,elevation,arch,far?.233:.139,.86+k*.23,i%2===0?0x678137:0x547438,7);
      this.blade([0,0,0],a,len*.69,elevation*.68,arch*.81,.123,.72,0x476c37,4);
      // Paired narrow leaflets, independently twisting away from a curved rachis.
      for(let j=1;j<14;j+=far?3:1){
        const u=j/14,origin:V3=[len*c*u,elevation*u+arch*u*(1-u)*4,len*s*u];
        const span=Math.sin(pi*u)*.476+.192;
        for(const side of both){
          this.blade(origin,a+side*(1.01-.42*u+.16*this.rand()),span,-.19+this.rand()*.2-.33*u,.071,
            (far?.16:.093)*(1-u*.52),.64+.43*k+this.rand()*.31,i%3===0?0x729140:0x627e37,2);
        }
      }
    }
  }
  shrub(species:Species){
    const n=species==='pakis'?21:species==='pisang'?12:34;
    for(let i=0;i<n;i++){
      const a=GOLDEN*i,k=i/n,shade=.74+.44*k+.22*this.rand();
      const m=species==='pisang';
      const r=species==='semak'?.36:0;
      const origin:V3=[r*Math.cos(a)*this.rand(),0,r*Math.sin(a)*this.rand()];
      this.blade(origin,a,(m?.74:.53)*(1-.87*k*k)+this.rand()*.11,
        m?.45+1.27*k:.13+.51*k,.12+.19*this.rand(),m?.17:species==='pakis'?.055:.109,shade,
        m?(i%3===0?0x4f753b:0x527e44):species==='pakis'?(i%3?0x798d45:0x607c41):0x496d3c,m?6:3);
    }
  }
  frangipani(far=false){
    for(let i=0;i<13;i++){
      const a=i*GOLDEN+.1,span=.46+this.rand()*.73;
      const base:V3=[Math.cos(a)*span,.32+this.rand()*.67,Math.sin(a)*span];
      this.blade([0,0,0],a,span,base[1],-.025,.062,.95,0x786858,3);
      for(let j=0;j<(far?5:9);j++){
        const b=GOLDEN*j+a,run=.14+this.rand()*.48;
        const tip:V3=[base[0]+Math.cos(b)*run,base[1]+this.rand()*.43,base[2]+Math.sin(b)*run];
        this.blade(base,b,run,tip[1]-base[1],.07,.063,.62,0x668144,2);
        for(let k=0;k<(far?2:4);k++){
          const u=b+k*pi/2;
          this.blade(tip,u,(far?.179:.122)+.208*this.rand(),-.08+.314*this.rand(),.058,far?.21:.051,.72+.46*this.rand(),k%2===0?0x4b6836:0x739451,2);
        }
        if(j%4===0&&!far){
          for(let k=0;k<5;k++)this.blade([tip[0],tip[1]+.078,tip[2]],b+k*pi*.4,.067,.035,.004,.027,1.03,0xffefcb,2);
        }
      }
    }
  }
  geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.vs,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
    g.setIndex(this.faces);g.computeVertexNormals();g.computeBoundingSphere();
    return g;
  }
}

export function planting(scene:T.Scene,materials:Record<string,T.MeshStandardMaterial>){
  if(materials['garden.canopy'])materials['garden.canopy'].visible=false;
  const instances=flora.slice();
  for(const s of both)instances.push({species:'pisang',base:[s*3.132,.516,7.412],scale:.68,yaw:.811,far:false});
  const batches:T.InstancedMesh[]=[];
  const leaf=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:false});
  const wind={value:0},t={value:0};
  leaf.name='Kebun  daun asli';
  leaf.onBeforeCompile=s=>{
    s.uniforms.uWind=wind;s.uniforms.uTime=t;
    s.vertexShader=`uniform float uWind; uniform float uTime;
      `+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float edge=smoothstep(.01,1.8,length(position.xyz));
      float phase=instanceMatrix[3].x*.73+instanceMatrix[3].z*.28;
      transformed.xz+=uWind*edge*vec2(sin(uTime*1.12+phase+position.y),cos(uTime*.69+phase+position.z)*.43);
      `);
  };
  const temp=new T.Object3D();
  let key=79;
  for(const species of ['kelapa','kamboja','pakis','pisang','semak'] as Species[]){
    for(const far of [false,true]){
      const group=instances.filter(p=>p.species===species&&p.far===far);if(!group.length)continue;
      const tree=new Branchwork(key++);
      if(species==='kelapa')tree.palm(far);else if(species==='kamboja')tree.frangipani(far);else tree.shrub(species);
      const g=tree.geometry();
      const mesh=new T.InstancedMesh(g,leaf,group.length);
      mesh.name='Kebun  '+species+(far?'  latar':'');
      for(let i=0;i<group.length;i++){
        const p=group[i];
        temp.position.fromArray(p.base);temp.rotation.y=p.yaw;temp.scale.setScalar(p.scale);temp.updateMatrix();
        mesh.setMatrixAt(i,temp.matrix);
      }
      mesh.receiveShadow=!far;mesh.castShadow=!far;
      scene.add(mesh);batches.push(mesh);
    }
  }
  return {
    update(time:number,rain:number,quality:Quality){
      t.value=time;wind.value=.024+rain*.052;
      for(const mesh of batches)if(mesh.name.endsWith('latar'))mesh.castShadow=false;
      if(quality==='low')wind.value*=.34;
    },
    dispose(){
      for(const mesh of batches){scene.remove(mesh);mesh.geometry.dispose();mesh.dispose();}
      leaf.dispose();
    }
  };
}
