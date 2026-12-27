import type { V3 } from '../../contract.ts';
import type { HomeKit } from './kit.ts';

/** Type A: single-storey tropical pavilion with a generous open living gallery,
 * shaded entry, split private suite, and textured stone/teak detailing. */
export function buildTypeA(k: HomeKit): void {
  const living = k.zone('living','Galeri keluarga',-5.8,5.8,-3.65,1.95,[0,.12,.85]);
  const bedroom = k.zone('bedroom','Suite taman',-5.8,.6,-8.9,-3.65,[-2.2,.12,-4.6]);
  const kitchen = k.zone('kitchen','Dapur dan pantry',.6,3.25,-8.9,-3.65,[1.35,.12,-4.7]);
  const bath = k.zone('bath','Kamar mandi suite',3.25,5.8,-8.9,-3.65,[4.65,.12,-4.55]);

  // Continuous pavilion slab and deeper occupied private wing.
  const rear=-9.1, front=2, envelopeZ=(rear+front)/2, depth=front-rear;
  k.box('foundation',living,[0,.02,envelopeZ],[12,.2,depth],'aStone',true,'stone');
  k.box('roof-slab',living,[0,3.37,envelopeZ],[12,.28,depth],'roof',true);
  k.box('soffit-front',living,[0,3.18,1.53],[11.85,.09,1.05],'aEave');
  k.box('roof-fascia-front',living,[0,3.40,1.991],[12.034,.30,.05],'aRoofEdge');
  k.box('roof-fascia-west',living,[-5.991,3.40,envelopeZ],[.05,.30,depth-.018],'aRoofEdge');
  k.box('roof-fascia-east',living,[5.991,3.40,envelopeZ],[.05,.30,depth-.018],'aRoofEdge');
  k.box('roof-fascia-rear',living,[0,3.40,rear+.009],[12.034,.30,.05],'aRoofEdge');
  // Sheltered entry: cantilever supported by jamb-side stone piers, outside the arrival path.
  k.box('entry-canopy',living,[0,3.31,2.22],[4.8,.23,.96],'aRoofEdge',true);
  k.box('entry-canopy-soffit',living,[0,3.17,2.21],[4.76,.055,.94],'aEave');
  for (const x of [-2.24,2.24]) k.box('entry-column',living,[x,1.59,2.05],[.26,3.18,.28],'aStone',true);
  // Projecting rear gutter and downpipe discharge beyond the building, not into walkable rooms.
  k.roofDrain?.('rear-drain',living,[0,3.25,-9.14],11.76,'x',-1,.18,'aRoofEdge',1);

  // 200mm masonry returns, genuine window cut-outs and collision-safe recessed glazing.
  // Reusing each shell stem keeps the full-depth walls represented by native distance proxies.
  type Opening = {zone:string; from:number; to:number; low:number; high:number; mullions:number};
  const wall = (stem:string,zone:string,axis:'x'|'z',fixed:number,from:number,to:number,outward:1|-1,openings:Opening[]) => {
    const position = (along:number,y:number,normal=fixed):V3 => axis==='x' ? [along,y,normal] : [normal,y,along];
    const dimensions = (run:number,h:number,d:number):V3 => axis==='x' ? [run,h,d] : [d,h,run];
    const masonry = (l:number,r:number,lo:number,hi:number) => {
      if (r-l>.001 && hi-lo>.001) k.box(stem,zone,position((l+r)/2,(lo+hi)/2),dimensions(r-l,hi-lo,.20),'aLime',true);
    };
    let cursor=from;
    for (const [i,w] of openings.entries()) {
      masonry(cursor,w.from,.12,3.23);
      masonry(w.from,w.to,.12,w.low);
      masonry(w.from,w.to,w.high,3.23);
      const width=w.to-w.from, height=w.high-w.low;
      const c=(w.from+w.to)/2, h=(w.low+w.high)/2;
      k.box(stem+'-glass',w.zone,position(c,h,fixed-outward*.035),dimensions(width,height,.052),'glass',true);
      k.windowDetails?.(stem+'-window-'+i,w.zone,position(c,h),width,height,axis,outward,.20,'aFrame','aStone',w.mullions);
      cursor=w.to;
    }
    masonry(cursor,to,.12,3.23);
  };
  wall('west-wall',living,'z',-5.90,rear,front,-1,[
    {zone:bedroom,from:-8.0,to:-5.6,low:1.10,high:2.58,mullions:1},
    {zone:living,from:-2.65,to:-.70,low:1.02,high:2.64,mullions:1},
  ]);
  wall('east-wall',living,'z',5.90,rear,front,1,[
    {zone:bath,from:-8.30,to:-6.75,low:2.10,high:2.65,mullions:1},
    {zone:living,from:-1.95,to:.95,low:1.02,high:2.64,mullions:1},
  ]);
  wall('rear-wall',bedroom,'x',rear+.10,-5.8,5.8,-1,[
    {zone:bedroom,from:-5.45,to:-2.80,low:1.58,high:2.63,mullions:1},
    {zone:kitchen,from:.85,to:3.00,low:1.13,high:2.48,mullions:1},
    {zone:bath,from:3.90,to:5.45,low:2.10,high:2.65,mullions:1},
  ]);
  for (const x of [-6.006,6.006]) k.box(x<0?'west-stone-plinth':'east-stone-plinth',living,[x,.25,envelopeZ],[.04,.26,depth-.025],'aStone');
  k.box('rear-stone-plinth',bedroom,[0,.25,-9.106],[11.8,.26,.04],'aStone');
  // Restrained privacy louvers on actual clerestory glass, kept off player routes.
  for (const y of [2.19,2.38,2.57]) {
    k.box('rear-bath-privacy',bath,[4.675,y,-9.13],[1.57,.075,.065],'aTimber');
    k.box('side-bath-privacy',bath,[6.03,y,-7.525],[.065,.075,1.55],'aTimber');
  }
  // Recessed glazing and pale linen stacks reveal room depth without blocking entrances.
  for (const x of [-5.38,5.36]) {
    for (let i=0;i<4;i++) k.box('front-curtain',living,[x+(x<0?1:-1)*i*.095,1.62,1.56],[.085,2.06,.075+(i%2)*.025],'linen');
  }
  for (let i=0;i<4;i++) k.box('rear-bedroom-curtain',bedroom,[-5.30+i*.10,2.09,-8.78],[.09,1.05,.07+(i%2)*.025],'linen');

  // Symmetric glazed openings separated by the openable 1.5m main entrance.
  k.box('front-lintel',living,[0,2.91,1.8],[11.8,.54,.2],'aLime',true);
  for (const [tag,cx] of [['left',-3.275],['right',3.275]] as const) {
    k.box('sill-'+tag,living,[cx,.35,1.8],[5.05,.46,.2],'aStone',true);
    k.box('sill-drip-'+tag,living,[cx,.586,1.93],[5.05,.045,.26],'aStone');
    k.box('reveal-head-'+tag,living,[cx,2.72,1.78],[5.05,.055,.23],'aLime');
    k.box('glass-'+tag,living,[cx,1.64,1.8],[4.97,2.1,.052],'glass',true);
    k.box('frame-head-'+tag,living,[cx,2.69,1.8],[5.032,.065,.075],'aFrame');
    k.box('frame-sill-'+tag,living,[cx,.59,1.8],[5.032,.065,.075],'aFrame');
    for (let i=0;i<4;i++)
      k.box('mullion-'+tag+'-'+i,living,[cx-2.5+i*1.6667,1.64,1.8],[.065,2.1,.09],'aFrame');
    k.box('facade-pier-'+tag,living,[cx>0?5.76:-5.76,1.67,1.81],[.22,3.1,.24],'aStone',true);
  }
  k.door('entry',living,[0,1.38,1.8],1.5,2.52,'x');

  // The private rooms share a masonry partition with generous doorway cut-outs.
  const backZ=-3.65;
  const panel = (name:string,l:number,r:number) =>
    k.box(name,living,[(l+r)/2,1.67,backZ],[r-l,3.1,.16],'aLime',true);
  panel('private-west',-5.8,-3.55);
  panel('private-centre',-2.35,.68);
  panel('private-bath-side',3.18,3.95);
  panel('private-east',5.15,5.8);
  k.box('bed-header',living,[-2.95,2.88,backZ],[1.2,.68,.16],'aLime',true);
  k.box('bath-header',living,[4.55,2.88,backZ],[1.2,.68,.16],'aLime',true);
  k.door('bedroom-door',bedroom,[-2.95,1.33,backZ],1.2,2.42,'x');
  k.door('bath-door',bath,[4.55,1.33,backZ],1.2,2.42,'x');
  k.box('suite-partition',bedroom,[.6,1.67,-6.275],[.16,3.1,5.25],'aLime',true);
  k.box('bath-partition',bath,[3.25,1.67,-6.275],[.16,3.1,5.25],'aLime',true);

  // Living gallery: low sofa, rug, table and console keep central aisle unobstructed.
  k.box('rug',living,[-3.55,.125,-.25],[3.0,.01,2.65],'linen');
  k.box('sofa-base',living,[-4.65,.37,-.35],[1.12,.50,2.35],'oak',true);
  k.box('sofa-cushions',living,[-4.56,.69,-.35],[.92,.14,2.22],'linen');
  k.box('sofa-back',living,[-5.12,.93,-.35],[.18,.48,2.35],'linen',true);
  k.box('sofa-arm-front',living,[-4.63,.83,.79],[1.01,.35,.16],'linen',true);
  k.box('sofa-arm-rear',living,[-4.63,.83,-1.49],[1.01,.35,.16],'linen',true);
  k.box('coffee-pedestal',living,[-3.3,.37,-.35],[.48,.48,.72],'walnut',true);
  k.box('coffee-top',living,[-3.3,.65,-.35],[.82,.08,1.26],'aStone',true);
  k.box('media-console',living,[-.9,.38,-3.36],[2.0,.50,.45],'walnut',true);
  k.box('media-screen',living,[-.9,1.15,-3.52],[1.46,.82,.075],'dark',true);

  // Open dining and sculpted cooking cabinetry.
  k.box('dining-table-base',living,[3.45,.43,-.10],[.72,.62,.74],'oak',true);
  k.box('dining-table',living,[3.45,.80,-.10],[2.1,.11,1.02],'walnut',true);
  for (const [i,x] of [2.8,4.1].entries()) {
    for (const [j,z] of [.72,-.92].entries()) {
      k.box('dining-seat-'+i+'-'+j,living,[x,.49,z],[.48,.20,.48],'oak',true);
      k.box('dining-back-'+i+'-'+j,living,[x,.79,z+(z>0?.21:-.21)],[.48,.42,.09],'linen',true);
    }
  }
  k.box('sideboard',living,[5.45,.50,-2.6],[.58,.76,1.5],'walnut',true);
  k.box('kitchen-base',kitchen,[1.93,.52,-8.45],[2.28,.8,.75],'aTimber',true);
  k.box('kitchen-worktop',kitchen,[1.93,.96,-8.45],[2.31,.10,.78],'aStone',true);
  k.box('kitchen-upper',kitchen,[1.93,2.89,-8.67],[2.26,.50,.42],'white',true);
  k.box('sink-basin',kitchen,[1.4,1.03,-8.45],[.62,.04,.44],'bronze');

  // Bedroom and restroom with realistic access clearances.
  k.box('bed-base',bedroom,[-4.15,.37,-7.53],[2.05,.5,2.1],'walnut',true);
  k.box('bed-mattress',bedroom,[-4.15,.72,-7.53],[1.95,.20,2.03],'linen',true);
  k.box('headboard',bedroom,[-4.15,.94,-8.61],[2.06,1.07,.13],'aTimber',true);
  k.box('pillow-left',bedroom,[-4.61,.87,-8.23],[.74,.16,.48],'white');
  k.box('pillow-right',bedroom,[-3.69,.87,-8.23],[.74,.16,.48],'white');
  k.box('nightstand',bedroom,[-2.8,.41,-8.55],[.57,.58,.61],'walnut',true);
  k.box('wardrobe',bedroom,[.15,1.25,-6.1],[.7,2.2,2.55],'aTimber',true);
  k.box('vanity-base',bath,[3.70,.47,-6.12],[.65,.7,1.2],'aTimber',true);
  k.box('vanity-top',bath,[3.7,.86,-6.12],[.69,.10,1.26],'aStone',true);
  k.box('mirror',bath,[3.37,1.66,-6.12],[.03,.94,.96],'glass');
  k.box('shower-screen',bath,[5.11,1.19,-7.35],[1.25,2.14,.045],'glass',true);
  k.box('shower-tray',bath,[5.15,.14,-7.96],[1.2,.04,1.05],'aStone',true,'stone');
  k.box('wc-base',bath,[5.25,.32,-5.1],[.4,.40,.65],'white',true);
  k.box('wc-cistern',bath,[5.25,.64,-5.36],[.42,.51,.18],'white',true);
}
