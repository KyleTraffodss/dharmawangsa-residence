import type { HomeKit } from './kit.ts';

// U-shaped courtyard villa. Two private wings shelter a real open courtyard;
// the deep rear volume contains a separate accessible utility/gallery.
export function buildTypeB(k: HomeKit): void {
  const living=k.zone('living','Ruang keluarga',-5.8,5.8,-6.85,-3.45,[0,.1,-5.4]);
  const left=k.zone('suite','Kamar utama',-5.8,-2.35,-3.45,1.8,[-4.2,.1,-.7]);
  const right=k.zone('dining','Ruang makan',2.35,5.8,-3.45,1.8,[4.2,.1,-.7]);
  const court=k.zone('court','Halaman dalam',-2.35,2.35,-3.45,1.8,[0,.06,.5]);
  const service=k.zone('service','Galeri dan ruang servis',-5.8,4.22,-9.1,-6.85,[0,.1,-7.95]);
  const bath=k.zone('bath','Kamar mandi tamu',4.42,5.8,-9.1,-6.85,[5.03,.1,-7.96]);
  const b=k.box;
  function wall(n:string,z:string,x:number,depth:number,w:number,d:number,mat='limestone') {
    b(n,z,[x,1.7,depth],[w,3.2,d],mat,true);
  }
  function header(n:string,z:string,x:number,depth:number,w:number,d:number) {
    b(n,z,[x,2.82,depth],[w,.96,d],'limestone',true);
    // Fixed head liner closes the 92mm slit with 2mm leaf sweep clearance.
    b(n+'-liner',z,[x,2.295,depth],[w-.004,.09,d+.018],'bronze');
  }
  function window(n:string,z:string,x:number,depth:number,w:number,axis:'x'|'z',outward:1|-1=1) {
    const sx=axis==='x'?w:.24, sz=axis==='x'?.24:w;
    b(n+'-sill',z,[x,.52,depth],[sx,.84,sz],'travertine',true);
    b(n+'-glass',z,[x,1.75,depth],[axis==='x'?w-.008:.045,1.612,axis==='x'?.045:w-.008],'glass',true);
    b(n+'-lintel',z,[x,2.93,depth],[sx,.74,sz],'limestone',true);
    k.windowDetails(n,z,[x,1.75,depth],w,1.62,axis,outward,.24,'bronze','travertine',w>2?1:0);
  }
  // Adjacent supporting slabs, no coplanar overlap. A 1.4m rear service
  // setback remains inside the original lot (-10.5m back edge).
  b('living-floor',living,[0,.05,-5.15],[11.6,.1,3.4],'travertine',true,'stone');
  b('rear-service-floor',service,[0,.05,-7.975],[11.6,.1,2.25],'travertine',true,'stone');
  b('suite-floor',left,[-4.075,.05,-.825],[3.45,.1,5.25],'oak',true,'wood');
  b('dining-floor',right,[4.075,.05,-.825],[3.45,.1,5.25],'travertine',true,'stone');
  b('court-pavers',court,[0,.03,-.825],[4.7,.06,5.25],'travertine',true,'stone');
  b('court-threshold',court,[.45,.035,1.95],[2.8,.07,.3],'travertine',true,'stone');
  b('rear-step',service,[0,.025,-9.6],[1.7,.10,1.0],'travertine',true,'stone');
  // The old blind rear facade becomes a thick, windowed external wall with
  // an actual rear exit. The service partition has a central hinged opening.
  wall('rear-wall-left',service,-5.05,-8.98,1.5,.24);
  wall('rear-wall-right',service,5.05,-8.98,1.5,.24);
  wall('rear-wall',service,-1.375,-8.98,1.45,.24);
  wall('rear-wall',service,1.375,-8.98,1.45,.24);
  for(const x of [-3.2,3.2]) window('rear-window',service,x,-8.98,2.2,'x',-1);
  header('rear-exit-head',service,0,-8.98,1.3,.24);
  k.door('rear-exit',service,[0,1.18,-8.98],1.3,2.16,'x');
  for(const x of [-3.25,3.25]) wall('service-partition',service,x,-6.85,5.1,.18);
  header('service-door-head',service,0,-6.85,1.4,.18);
  k.door('rear-service',service,[0,1.18,-6.85],1.4,2.16,'x');
  // Deep side returns: real apertures and exterior views on every side.
  for(const [z,x,n] of [[left,-5.68,'suite-outer'],[right,5.68,'dining-outer']] as const) {
    wall(n,z,x,-2.6625,.24,1.575);
    wall(n+'-return',z,x,1.0125,.24,1.575);
    window('side-window',z,x,-.825,2.1,'z',x<0?-1:1);
  }
  for(const [x,n] of [[-5.68,'living-left'],[5.68,'living-right']] as const) {
    wall(n,service,x,-7.625,.24,2.95);
    wall(n+'-return',living,x,-3.9,.24,.9);
    window('side-window',living,x,-5.25,1.8,'z',x<0?-1:1);
  }
  // Recessed, stone-lined front glazing. Opaque wall and thin glass collision
  // are separate from visual casing/sill; the rooms remain truly inhabitable.
  for(const [z,x] of [[left,-4.075],[right,4.075]] as const) {
    wall('front-jamb-a',z,x-1.275,1.68,.9,.24);
    wall('front-jamb-b',z,x+1.275,1.68,.9,.24);
    window('front-window',z,x,1.68,1.65,'x');
    b('front-window-curtain',z,[x+(x<0?-.66:.66),1.92,1.51],[.34,1.94,.065],'linen');
  }
  // Courtyard-facing windows, stone plinths and substantial piers.
  for(const [z,x] of [[left,-2.47],[right,2.47]] as const) {
    wall('court-pier-a',z,x,-2.825,.24,1.25);
    wall('court-pier-b',z,x,1.175,.24,1.25);
    window('inner-window',z,x,-.825,2.75,'z',x<0?1:-1);
    b('inner-window-curtain',z,[x+(x<0?-.18:.18),1.91,-1.95],[.07,1.92,.46],'linen');
  }
  // Maintain the original three door IDs and hinge clearances.
  for(const [z,x] of [[left,-4.075],[right,4.075]] as const) {
    wall('wing-jamb-a',z,x-1.2125,-3.45,1.025,.24);
    wall('wing-jamb-b',z,x+1.2125,-3.45,1.025,.24);
    header('wing-door-head',z,x,-3.45,1.4,.24);
    k.door('interior-'+(x<0?'suite':'dining'),z,[x,1.18,-3.45],1.4,2.16,'x');
  }
  wall('entry-flank-a',living,-1.7,-3.45,1.3,.24);
  wall('entry-flank-b',living,1.7,-3.45,1.3,.24);
  header('entry-head',living,0,-3.45,2.1,.24);
  k.door('court-entry',living,[0,1.18,-3.45],2.1,2.16,'x');
  // Articulated flat pavilion and separate wing roof volumes, deep eaves,
  // fascias and real roof-edge gutters/downpipes. Courtyard stays open.
  b('pavilion-roof',living,[0,3.3,-6.15],[11.94,.22,5.94],'roof');
  b('pavilion-fascia',living,[0,3.23,-3.18],[11.90,.19,.16],'dark');
  b('pavilion-soffit',living,[0,3.16,-3.19],[11.88,.10,.4],'oak');
  k.roofDrain('pavilion-rear-drain',service,[0,3.28,-9.13],11.7,'x',-1,.18,'aRoofEdge',1);
  for(const [z,x] of [[left,-4.075],[right,4.075]] as const) {
    b('wing-roof',z,[x,3.27,-.63],[3.84,.24,5.7],'roof');
    b('wing-front-fascia',z,[x,3.22,2.19],[3.80,.22,.18],'dark');
    b('wing-court-eave',z,[x+(x<0?1.72:-1.72),3.14,-.63],[.35,.16,5.65],'oak');
    b('wing-entry-soffit',z,[x,3.12,1.98],[3.78,.1,.44],'oak');
    k.roofDrain('wing-front-drain',z,[x,3.23,2.26],3.7,'x',1,.18,'aRoofEdge',x<0?-1:1);
  }
  b('entry-canopy',court,[0,2.96,-2.85],[2.7,.16,1.22],'oak');
  b('entry-canopy-edge',court,[0,2.91,-2.25],[2.66,.12,.08],'bronze');
  b('entry-lamp',court,[0,2.83,-3.02],[.4,.08,.15],'aFrame');
  // Court margins support drainage and varied planted shade, not obstacles
  // through the central pedestrian route.
  for(const x of [-1.72,1.72]) {
    b('raised-planter',court,[x,.24,.45],[.72,.48,1.65],'limestone',true);
    b('planter-soil',court,[x,.5,.45],[.6,.06,1.53],'soil');
    b('upright-shrub',court,[x,.83,.45],[.45,.62,.72],'grass');
    b('courtyard-lamp',court,[x,.36,-2.65],[.14,.58,.14],'bronze',true);
    b('courtyard-drain',court,[x,.068,-.93],[.10,.016,1.04],'dark');
  }
  // Habitable interiors: all furniture against walls or in separate seating/
  // working clusters, leaving the centre gallery/door axis open.
  b('sofa-base',living,[-3.78,.35,-6.05],[3.1,.45,.9],'linen',true);
  b('sofa-back',living,[-3.78,.85,-6.4],[3.1,.62,.24],'linen',true);
  b('sofa-arm',living,[-5.21,.67,-6.05],[.25,.45,.9],'linen',true);
  b('sofa-arm',living,[-2.35,.67,-6.05],[.25,.45,.9],'linen',true);
  b('low-table',living,[-3.78,.39,-4.98],[1.22,.52,.64],'walnut',true);
  b('media-console',living,[3.78,.38,-6.45],[2.7,.56,.42],'oak',true);
  b('media-panel',living,[3.78,1.13,-6.65],[1.75,.98,.08],'dark');
  b('living-ceiling-light',living,[0,3.13,-5.25],[1.1,.09,.35],'aFrame');
  b('bed-platform',left,[-4.15,.27,.6],[1.85,.34,1.95],'oak',true);
  b('mattress',left,[-4.15,.52,.6],[1.79,.22,1.89],'linen',true);
  b('headboard',left,[-4.15,.86,1.48],[1.9,.74,.14],'walnut',true);
  b('bedside',left,[-5.3,.35,1.25],[.44,.5,.48],'walnut',true);
  b('bedside-light',left,[-5.3,.77,1.25],[.19,.32,.19],'aFrame');
  b('wardrobe',left,[-5.28,1.1,-1.72],[.55,2,1.35],'oak',true);
  b('dining-table',right,[4.1,.79,.38],[1.2,.16,1.45],'walnut',true);
  b('dining-plinth',right,[4.1,.4,.38],[.48,.68,.68],'walnut',true);
  for(const z of [-.62,1.38]) {
    b('chair-seat',right,[4.1,.55,z],[.49,.14,.52],'linen',true);
    b('chair-back',right,[4.1,.88,z+(z<0?-.21:.21)],[.52,.62,.12],'oak',true);
  }
  b('sideboard',right,[5.2,.49,-1.48],[.62,.78,1.5],'oak',true);
  // Compact open kitchenette under the real dining window. Keep the
  // existing sideboard identity and aisle; the extra worktop projects only
  // 3 cm. Sink and hob occupy separate halves, with full counter support.
  b('kitchen-worktop',right,[5.20,.91,-1.48],[.68,.06,1.56],'travertine',true);
  b('kitchen-basin',right,[5.20,.945,-1.88],[.43,.01,.53],'bronze');
  b('kitchen-basin-rim-a',right,[5.20,.966,-2.13],[.44,.032,.028],'bronze');
  b('kitchen-basin-rim-b',right,[5.20,.966,-1.63],[.44,.032,.028],'bronze');
  for(const x of [4.996,5.404]) b('kitchen-basin-rim-side',right,[x,.966,-1.88],[.028,.032,.474],'bronze');
  b('kitchen-tap-stem',right,[5.44,1.06,-1.88],[.045,.24,.045],'aFrame');
  b('kitchen-tap-arm',right,[5.34,1.181,-1.88],[.20,.035,.035],'aFrame');
  b('kitchen-tap-outlet',right,[5.25,1.16,-1.88],[.035,.05,.035],'aFrame');
  b('kitchen-hob',right,[5.20,.955,-1.07],[.49,.03,.56],'dark');
  for(const z of [-1.20,-.93]) b('kitchen-hob-ring',right,[5.20,.973,z],[.17,.006,.17],'bronze');
  for(const z of [-1.94,-1.47,-1.0]) b('kitchen-cabinet-pull',right,[4.865,.77,z],[.035,.032,.23],'bronze');
  b('dining-pendant',right,[4.1,2.62,.38],[.32,.18,.32],'dark');
  b('dining-pendant-stem',right,[4.1,2.94,.38],[.035,.45,.035],'bronze');
  // Rear gallery: laundry cabinet and countertop below glazed rear wall,
  // storage on the opposite end. Both utility and exterior door are usable.
  b('service-laundry-base',service,[-3.66,.48,-8.5],[2.15,.76,.55],'oak',true);
  b('service-laundry-top',service,[-3.66,.90,-8.5],[2.25,.08,.62],'travertine');
  b('service-washer',service,[-5.12,.53,-8.43],[.62,.86,.65],'limestone',true);
  b('service-washer-front',service,[-5.12,.58,-8.09],[.34,.34,.04],'dark');
  // Enclosed guest powder room carved out of the rightmost service bay.
  // Existing rightmost storage cabinet becomes a vanity; its ID is retained.
  // The rear gallery exit at x=0 and window to x=4.3 remain unobstructed.
  // Partition normal x, door leaf run z. An outward-opening hinge clears the fixtures and rear exit.
  const bx=4.32;
  wall('bath-partition-rear',bath,bx,-8.80,.20,.54,'limestone');
  wall('bath-partition-front',bath,bx,-7.05,.20,.40,'limestone');
  b('bath-entry-header',bath,[bx,2.79,-7.89],[.20,1.02,1.28],'limestone',true);
  b('bath-entry-reveal',bath,[bx,2.265,-7.89],[.218,.03,1.276],'bronze');
  k.door('guest-bath',bath,[bx,1.18,-7.89],1.28,2.16,'z');
  b('service-storage',bath,[5.24,.48,-8.67],[.76,.76,.62],'oak',true);
  b('service-storage-pull',bath,[5.24,.73,-8.333],[.24,.04,.045],'bronze');
  b('bath-vanity-worktop',bath,[5.24,.91,-8.67],[.80,.10,.66],'travertine',true);
  b('bath-basin',bath,[5.24,.97,-8.64],[.41,.02,.36],'white');
  for(const x of [5.047,5.433]) b('bath-basin-rim-side',bath,[x,.99,-8.64],[.024,.045,.36],'white');
  for(const z of [-8.808,-8.472]) b('bath-basin-rim-end',bath,[5.24,.99,z],[.36,.045,.024],'white');
  b('bath-tap-stem',bath,[5.24,1.10,-8.905],[.04,.24,.04],'bronze');
  b('bath-tap-spout',bath,[5.24,1.22,-8.80],[.038,.035,.21],'bronze');
  b('bath-mirror-frame',bath,[5.24,1.69,-8.854],[.70,.79,.037],'bronze');
  b('bath-mirror',bath,[5.24,1.69,-8.827],[.65,.74,.016],'glass');
  b('bath-toilet-base',bath,[5.28,.32,-7.18],[.42,.44,.58],'white',true);
  b('bath-toilet-seat',bath,[5.28,.56,-7.20],[.43,.065,.52],'white');
  b('bath-toilet-cistern',bath,[5.28,.75,-7.01],[.43,.34,.18],'white',true);
  b('bath-toilet-flush',bath,[5.28,.938,-7.01],[.08,.036,.06],'bronze');
  b('service-bench',service,[1.95,.35,-8.53],[1.45,.5,.50],'oak',true);
  b('service-ceiling-light',service,[0,3.13,-7.9],[.9,.09,.22],'aFrame');
}
