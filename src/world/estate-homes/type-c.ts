import type { HomeKit } from './kit.ts';

/** Low, broad contemporary family pavilion, with an asymmetric canopy and a warm
 * timber entrance. Room walls and furniture remain solid; glazing is not a passage. */
export function buildTypeC(k: HomeKit): void {
  const terrace = k.zone('veranda','Veranda teduh', -5.6, 5.6, .45, 2.15, [1,.10,1.5]);
  const living = k.zone('living','Ruang keluarga', -5.4, 5.4, -4.15,.35,[1,.10,-1.4]);
  const bedroom = k.zone('bedroom','Kamar utama',2.45,5.4,-8.92,-2.8,[4,.10,-3.65]);
  const bath = k.zone('bath','Kamar mandi',-5.4,-2.25,-8.92,-4.15,[-3.7,.10,-5.05]);
  const kitchen = k.zone('kitchen','Dapur dan makan',-2.2,2.4,-7.20,-4.15,[0,.10,-5.15]);

  // The service strip is an actual continuation of the kitchen, not a scenic
  // facade. Keep all former room/door IDs and anchors stable.
  const service = k.zone('service','Area servis dapur',-2.14,2.24,-8.92,-7.20,[1,.10,-7.62]);
  const box = k.box;
  // Level thresholds: front path at z=2.1 meets the continuous veranda slab.
  box('interior-floor',living,[0,.02,-4.35],[11.2,.16,9.60],'travertine',true,'stone');
  box('veranda-floor',terrace,[0,.02,1.3],[11.2,.16,1.7],'limestone',true,'stone');
  // Distinct wide low roof with a taller, offset central band and deep front shade.
  box('roof-main',living,[0,3.26,-4.275],[11.75,.24,9.85],'roof',true);
  box('roof-raised-band',living,[-1.15,3.46,-3.1],[5.7,.16,5.95],'dark');
  box('veranda-canopy',terrace,[.95,2.91,1.16],[9.3,.18,2.03],'aTimber');
  box('canopy-edge',terrace,[.95,2.89,2.13],[9.322,.23,.10],'dark');
  box('veranda-post-left',terrace,[-3.55,1.5,1.85],[.22,2.84,.22],'bronze',true);
  box('veranda-post-right',terrace,[5.38,1.5,1.85],[.22,2.84,.22],'bronze',true);
  box('veranda-soffit',terrace,[.95,2.795,1.16],[9.25,.045,1.99],'aTimber');
  for (const x of [-3.30,-2.10,-.90,.30,1.50,2.70,3.90,5.10])
    box('soffit-rib',terrace,[x,2.75,1.16],[.065,.07,1.91],'aFrame');
  box('post-foot-left',terrace,[-3.55,.185,1.85],[.33,.17,.33],'aStone');
  box('post-foot-right',terrace,[5.38,.185,1.85],[.33,.17,.33],'aStone');
  box('entry-threshold',terrace,[1,.112,.56],[1.36,.025,.25],'aStone');
  // Side gutters and downpipes stay within the existing villa plot.
  k.roofDrain('roof-west',living,[-5.83,3.13,-4.33],9.52,'z',-1,.15,'aRoofEdge',-1);
  k.roofDrain('roof-east',living,[5.83,3.13,-4.33],9.52,'z',1,.15,'aRoofEdge',-1);
  // Front facade: wide glazing to the left; sheltered timber entry at x=1.
  const facade = (name:string,x1:number,x2:number) => {
    const x=(x1+x2)/2, w=x2-x1;
    box(name+'-sill',living,[x,.40,.35],[w,.6,.24],'limestone',true);
    box(name+'-header',living,[x,2.84,.35],[w,.72,.24],'aLime',true);
    box(name+'-glass',living,[x,1.59,.33],[w-.012,1.767,.07],'glass',true);
    k.windowDetails(name,living,[x,1.59,.35],w,1.78,'x',1,.24,'aFrame','aStone',2);
  };
  facade('west-picture',-5.5,.31);
  facade('east-picture',1.69,5.5);
  box('entry-lintel',living,[1,2.82,.35],[1.38,.76,.2],'aTimber',true);
  k.door('masuk',living,[1,1.15,.35],1.38,2.30,'x');
  box('entry-trim-left',living,[.27,1.21,.49],[.073,2.288,.10],'dark');
  box('entry-trim-right',living,[1.73,1.21,.49],[.073,2.288,.10],'dark');

  for (const x of [-5.10,-.08,2.06,5.10])
    box('front-curtain',living,[x,1.60,.10],[.53,2.30,.07],'linen');
  // Thick perimeter walls, segmented openings and high privacy glazing.
  // Major envelope stems are retained for the distance shell/proxy.
  const rearSolid = (zone:string,x1:number,x2:number) =>
    box('back-wall',zone,[(x1+x2)/2,1.65,-9.05],[x2-x1,3.10,.22],'aLime',true);
  const rearWindow = (name:string,zone:string,x1:number,x2:number,low:number,high:number) => {
    const x=(x1+x2)/2, w=x2-x1, h=high-low;
    box('back-wall',zone,[x,(low+.10)/2,-9.05],[w,low-.10,.22],'aStone',true);
    box('back-wall',zone,[x,(high+3.20)/2,-9.05],[w,3.20-high,.22],'aLime',true);
    box('back-wall',zone,[x,(low+high)/2,-9.025],[w,h,.07],'glass',true);
    k.windowDetails(name,zone,[x,(low+high)/2,-9.05],w,h,'x',-1,.22,'aFrame','aStone',1);
  };
  rearSolid(bath,-5.6,-2.25);
  rearSolid(service,-2.25,-1.55);
  rearWindow('service-window',service,-1.55,1.65,1.48,2.57);
  rearSolid(service,1.65,2.35);
  rearSolid(bedroom,2.35,3.00);
  rearWindow('bed-rear-window',bedroom,3.0,5.02,1.78,2.61);
  rearSolid(bedroom,5.02,5.6);
  // Bathroom ventilation grille and service utilities read from the rear lane.
  box('rear-vent-frame',bath,[-4.25,2.56,-9.17],[.65,.39,.04],'aFrame');
  for (let i=0;i<4;i++)
    box('rear-vent-louver',bath,[-4.25,2.43+i*.08,-9.19],[.54,.034,.02],'aEave');
  const sideSolid = (x:number,zone:string,z1:number,z2:number) =>
    box('side-solid',zone,[x,1.65,(z1+z2)/2],[.24,3.1,z2-z1],'aLime',true);
  const sideWindow = (name:string,x:number,zone:string,z1:number,z2:number,low:number,high:number) => {
    const z=(z1+z2)/2,w=z2-z1,h=high-low;
    box('side-base',zone,[x,(low+.10)/2,z],[.24,low-.10,w],'aStone',true);
    box('side-top',zone,[x,(high+3.20)/2,z],[.24,3.20-high,w],'aLime',true);
    box('side-glass',zone,[x-Math.sign(x)*.025,(low+high)/2,z],[.07,h,w],'glass',true);
    k.windowDetails(name,zone,[x,(low+high)/2,z],w,h,'z',x<0?-1:1,.24,'aFrame','aStone',1);
  };
  for (const x of [-5.5,5.5]) {
    sideSolid(x,living,-.34,.35);
    sideWindow(x<0?'west-living-window':'east-living-window',x,living,-3.25,-.34,.96,2.44);
    sideSolid(x,living,-4.25,-3.25);
  }
  sideSolid(-5.5,bath,-9.05,-7.62);
  sideWindow('bath-clerestory',-5.5,bath,-7.62,-6.04,2.15,2.61);
  sideSolid(-5.5,bath,-6.04,-4.25);
  sideSolid(5.5,bedroom,-9.05,-7.20);
  sideWindow('bed-side-window',5.5,bedroom,-7.20,-4.25,1.05,2.44);
  for (const x of [-5.5,5.5])
    box('side-pier',living,[x,1.65,-3.67],[.26,3.1,.18],'aTimber');
  for (const z of [-7.00,-4.45])
    box('bed-side-curtain',bedroom,[5.28,1.68,z],[.07,2.25,.49],'linen');
  // Modest real reveal/trim outside blank wall, with clean plinth join.
  for (const x of [-5.63,5.63])
    box('side-plinth',living,[x,.25,-4.35],[.055,.28,9.27],'aStone');
  // Internal bedroom and bath. Door leaves fill actual openings, not solid walls.
  box('bed-separation',bedroom,[2.35,1.65,-5.925],[.18,3.1,6.25],'white',true);
  box('bed-front-left',bedroom,[2.86,1.65,-2.8],[1.02,3.1,.18],'white',true);
  box('bed-front-right',bedroom,[5.06,1.65,-2.8],[.90,3.1,.18],'white',true);
  box('bed-lintel',bedroom,[3.94,2.82,-2.8],[1.26,.76,.18],'white',true);
  k.door('kamar',bedroom,[3.94,1.15,-2.8],1.26,2.30,'x');
  box('bath-separation',bath,[-2.25,1.65,-6.60],[.18,3.1,4.90],'white',true);
  box('bath-front-left',bath,[-4.99,1.65,-4.15],[1.02,3.1,.18],'white',true);
  box('bath-front-right',bath,[-2.74,1.65,-4.15],[1.04,3.1,.18],'white',true);
  box('bath-lintel',bath,[-3.86,2.82,-4.15],[1.24,.76,.18],'white',true);
  k.door('mandi',bath,[-3.86,1.15,-4.15],1.24,2.30,'x');

  // Furniture colliders reserve real walking space. Main path runs at x=1.
  // The previous base and oak arms shared the exposed end plane over
  // 0.35 m² each. Adjoining upholstery and inset wood now form real seams.
  // Seat height remains y=.62. Carpet sits on floor and feet sit either
  // on its top or on bare floor, without overlapping its raised surface.
  box('rug',living,[-3.34,.111,-2.34],[2.96,.022,2.60],'linen');
  box('sofa-base',living,[-3.6,.33,-1.24],[2.48,.34,.92],'linen',true);
  box('sofa-back',living,[-3.6,.765,-.84],[2.48,.53,.17],'linen',true);
  box('sofa-arm-left',living,[-4.9075,.555,-1.24],[.135,.79,.91],'linen',true);
  box('sofa-arm-right',living,[-2.2925,.555,-1.24],[.135,.79,.91],'linen',true);
  box('sofa-arm-inlay-left',living,[-4.9875,.54,-1.24],[.025,.55,.79],'oak',true);
  box('sofa-arm-inlay-right',living,[-2.2125,.54,-1.24],[.025,.55,.79],'oak',true);
  for(let i=0;i<3;i++){
    const cushion=box('sofa-seat-cushion-'+i,living,[-3.6+(i-1)*.824,.56,-1.32],[.802,.12,.75],'linen',true);
    cushion.shape='bevel';
  }
  for(const [i,x] of [-4.73,-2.47].entries()){
    for(const [j,z] of [-1.56,-.90].entries()){
      const bottom=j===0?.122:.10,top=.16;
      box('sofa-foot-'+i+'-'+j,living,[x,(bottom+top)/2,z],[.10,top-bottom,.10],'walnut',true);
    }
  }
  box('coffee-table-top',living,[-3.52,.56,-2.42],[1.72,.12,.76],'walnut',true);
  box('coffee-table-base',living,[-3.52,.311,-2.42],[.86,.378,.40],'dark',true);
  box('media-console',living,[-5.13,.42,-2.60],[.52,.65,1.55],'oak',true);
  box('media-panel',living,[-5.31,1.28,-2.60],[.07,.95,1.35],'dark');
  // The service extension opens directly from the dining room; cabinet bank sits against the new rear wall.
  box('kitchen-cabinet',service,[.05,.54,-8.54],[3.98,.88,.64],'oak',true);
  box('kitchen-counter',service,[.05,1.01,-8.54],[4.1,.08,.72],'limestone',true);
  box('cooking-panel',service,[1.02,1.06,-8.54],[.66,.018,.48],'dark');
  box('sink',service,[-1.18,1.06,-8.54],[.72,.025,.46],'bronze');
  box('upper-cabinets',service,[.05,2.88,-8.73],[3.9,.46,.35],'white');
  for (const x of [-1.45,-.48,.49,1.46])
    box('cabinet-pull',service,[x,.80,-8.19],[.27,.045,.05],'aFrame');
  box('sink-faucet',service,[-1.18,1.23,-8.80],[.035,.30,.045],'bronze');
  box('sink-faucet-spout',service,[-1.18,1.37,-8.70],[.035,.035,.22],'bronze');
  box('service-shelf',service,[-1.95,.97,-7.66],[.33,.07,.93],'aTimber');
  box('service-tray',service,[-1.94,1.04,-7.71],[.26,.07,.56],'aStone');
  // Keep the bedroom approach clear of dining chairs. The dining set belongs
  // in the broad kitchen/dining zone, with usable passages on both sides.
  box('dining-top',kitchen,[0,.85,-5.2],[1.65,.10,.86],'walnut',true);
  box('dining-base',kitchen,[0,.48,-5.2],[.86,.70,.45],'oak',true);
  for (const x of [-.52,.53]) {
    box('chair-seat',kitchen,[x,.52,-4.51],[.45,.12,.46],'linen',true);
    box('chair-back',kitchen,[x,.79,-4.29],[.45,.48,.08],'oak',true);
    box('chair-seat',kitchen,[x,.52,-5.90],[.45,.12,.46],'linen',true);
    box('chair-back',kitchen,[x,.79,-6.12],[.45,.48,.08],'oak',true);
  }
  // Bedroom: clear landing around the door; bed and night tables at far end.
  box('bed-base',bedroom,[4.14,.37,-7.73],[1.58,.54,1.96],'oak',true);
  box('bed-mattress',bedroom,[4.14,.73,-7.73],[1.56,.18,1.94],'linen',true);
  box('bed-headboard',bedroom,[4.14,1.08,-8.70],[1.62,1.22,.12],'walnut',true);
  box('nightstand',bedroom,[5.12,.46,-8.42],[.42,.67,.43],'oak',true);
  box('nightstand',bedroom,[3.16,.46,-8.42],[.42,.67,.43],'oak',true);
  box('wardrobe',bedroom,[2.73,1.24,-4.42],[.55,2.25,1.44],'oak',true);
  box('bed-pillow',bedroom,[3.74,.88,-8.33],[.61,.10,.36],'white');
  box('bed-pillow',bedroom,[4.54,.88,-8.33],[.61,.10,.36],'white');
  box('bed-throw',bedroom,[4.14,.83,-7.05],[1.52,.05,.49],'aTimber');
  // Wet room: fixtures on perimeter, open access down centre.
  box('vanity',bath,[-4.80,.66,-8.25],[.83,1.1,.58],'oak',true);
  box('vanity-top',bath,[-4.8,1.25,-8.25],[.91,.08,.64],'limestone',true);
  box('mirror',bath,[-4.8,1.95,-8.91],[.84,.85,.06],'glass');
  box('toilet-base',bath,[-2.9,.36,-8.08],[.43,.52,.7],'white',true);
  box('shower-tray',bath,[-3.86,.13,-8.32],[1.00,.06,.80],'concrete',true,'stone');
  box('shower-screen',bath,[-3.36,1.15,-8.35],[.06,2.08,.76],'glass',true);
  // Terraced lounge: seating out of the main x=1 walking corridor.
  box('veranda-bench-base',terrace,[-2.04,.32,1.20],[2.24,.42,.64],'aTimber',true);
  box('veranda-bench-cushion',terrace,[-2.04,.57,1.20],[2.20,.12,.63],'linen',true);
  box('veranda-planter',terrace,[4.47,.43,1.36],[.78,.70,.60],'limestone',true);
  box('veranda-planter-soil',terrace,[4.47,.79,1.36],[.69,.025,.50],'soil');
  // Layered, varied planting is contained by the real planter edge.
  for (const [dx,y,dz,w,h] of [[-.16,.91,-.06,.24,.24],[.07,1.04,.03,.24,.44],[.22,.94,-.09,.19,.31],[-.08,1.13,.09,.19,.45]] as const) {
    box('veranda-foliage',terrace,[4.47+dx,y,1.36+dz],[w,h,.19],'grass');
  }
  box('veranda-seat-back',terrace,[-2.04,.82,.94],[2.18,.39,.12],'aTimber');
  box('veranda-cushion',terrace,[-2.70,.78,1.06],[.40,.36,.13],'linen');
}
