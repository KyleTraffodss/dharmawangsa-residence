import type { Piece,World } from '../../contract.ts';
import type { HomeKit } from '../estate-homes/kit.ts';
import { detailWorldPosition,type EstateDetailLot } from './layout.ts';

/** The open access corridors are intentionally left free. Native static
 * masonry has collision; mounted hardware and planter soil are visual only. */
export function buildFrontage(world:World,kit: HomeKit, lot: EstateDetailLot): void {
  const b = kit.box;
  const z = lot.zone;
  const type = String(lot.type).toUpperCase();
  // Different street-wall palettes and proportions for each household, without
  // moving the arrival corridors or the existing planter/utility positions.
  const wallMat = ['aLime','limestone','aStone','limestone','aLime','travertine'][lot.seed-1];
  const capMat = ['aStone','travertine','aStone','aSand','aStone','aRoofEdge'][lot.seed-1];
  const metal = type === 'B' ? 'bronze' : 'aFrame';
  const wallHeight = [.86,.72,.96,1.06,.82,.92][lot.seed-1];
  const front = 9.85;
  const bands = [[-lot.halfWidth + .3, -6.4], [-2.6, -.4], [2.4, lot.halfWidth - .3]] as const;

  for (const [i, [left, right]] of bands.entries()) {
    const width = right - left;
    const center = (left + right) / 2;
    const name = 'detail-front-band-' + i;
    const pillarHeight = wallHeight + .38;
    const pillarCenters = [left + .19, right - .19];
    // Stone plinth and coping, with short boundary piers fully inside lot.
    b(name + '-plinth', z, [center, .09, front], [width - .04, .18, .31], capMat, true);
    b(name + '-masonry', z, [center, (wallHeight + .18) / 2, front], [width - .04, wallHeight - .18, .24], wallMat, true);
    b(name + '-coping', z, [center, wallHeight + .045, front], [width - .025, .09, .30], capMat);
    for (const [j, x] of pillarCenters.entries()) {
      b(name + '-pier-' + j, z, [x, pillarHeight / 2, front], [.32, pillarHeight, .32], wallMat, true);
      b(name + '-pier-cap-' + j, z, [x, pillarHeight + .045, front], [.36, .09, .36], capMat);
    }
    // Permeable infill between piers: not a closed gate in either clear opening.
    const infill = width - .76;
    if (infill > .35) {
      const railY = wallHeight + .31;
      b(name + '-screen-rail', z, [center, railY, front], [infill, .045, .05], metal);
      const n = Math.max(2, Math.min(8, Math.round(infill / (type === 'B' ? .37 : .5))));
      for (let j = 0; j < n; j++) {
        const x = center - infill / 2 + infill * (j + .5) / n;
        b(name + '-screen-upright-' + j, z, [x, wallHeight + .19, front], [type === 'A' ? .055 : .034, .24, .055], metal);
      }
    }
  }

  // Street-facing house number; native shared-material segmented lettering,
  // no unique textures or personal names. The access-facing pier hosts bell.
  const plaqueX = -.59;
  const plaqueY = wallHeight + .07;
  const plaqueZ = front + .178;
  b('detail-front-house-number-plate', z, [plaqueX, plaqueY, plaqueZ], [.265, .16, .026], 'dark');
  const digits = [
    [0,1,2,3,4,5], [1,2], [0,1,6,4,3], [0,1,6,2,3], [5,6,1,2],
    [0,5,6,2,3], [0,5,6,4,2,3], [0,1,2], [0,1,2,3,4,5,6], [0,1,2,3,5,6],
  ];
  const segments = [
    [0,.051,.052,.012], [.031,.025,.012,.042], [.031,-.025,.012,.042],
    [0,-.051,.052,.012], [-.031,-.025,.012,.042], [-.031,.025,.012,.042], [0,0,.052,.012],
  ];
  const number = String(lot.seed).padStart(2, '0').slice(-2);
  for (const [i, char] of [...number].entries()) {
    const x = plaqueX + (i === 0 ? -.055 : .055);
    for (const s of digits[Number(char)] ?? []) {
      const [dx,dy,w,h] = segments[s];
      b('detail-front-house-digit-' + i + '-' + s, z, [x + dx, plaqueY + dy, plaqueZ + .017], [w,h,.008], 'travertine');
    }
  }
  const hardwareX = -.92;
  b('detail-front-doorbell-plate', z, [hardwareX, wallHeight - .06, front + .14], [.09,.14,.035], metal);
  b('detail-front-doorbell-button', z, [hardwareX, wallHeight - .065, front + .166], [.042,.042,.016], 'travertine');
  b('detail-front-mailbox-body', z, [-1.72, wallHeight - .24, front + .18], [.36,.30,.23], metal);
  b('detail-front-mailbox-slot', z, [-1.72, wallHeight - .155, front + .302], [.23,.025,.014], 'dark');

  // Entrance pier lamp and raised CCTV mounting post, clear of both paths.
  const lampX = -2.41;
  const top = wallHeight + .47;
  b('detail-front-pier-lamp-base', z, [lampX, top + .025, front], [.19,.05,.19], metal);
  b('detail-front-pier-lamp-glazing', z, [lampX, top + .14, front], [.14,.18,.14], 'travertine');
  b('detail-front-pier-lamp-cover', z, [lampX, top + .245, front], [.20,.03,.20], metal);
  const cctvX = lot.halfWidth - .65;
  b('detail-front-cctv-post', z, [cctvX, 1.48, front - .12], [.075,1.66,.075], metal);
  b('detail-front-cctv-arm', z, [cctvX, 2.27, front + .03], [.07,.065,.30], metal);
  b('detail-front-cctv-housing', z, [cctvX, 2.24, front + .20], [.15,.13,.23], wallMat);
  b('detail-front-cctv-lens', z, [cctvX, 2.24, front + .322], [.087,.082,.014], 'dark');

  // Furnishing the garden-side of the boundary with varied raised planters.
  // Landscape pass can plant them; the soil is separate from the masonry.
  const large = type === 'B';
  const planterX = 3.28 + ((lot.seed % 3) * .28);
  const planterWidth = large ? 1.3 : .82;
  const planterHeight = type === 'C' ? .44 : .36;
  b('detail-front-planter-body', z, [planterX, planterHeight / 2, 8.95], [planterWidth, planterHeight, .62], capMat, true);
  b('detail-front-planter-soil', z, [planterX, planterHeight + .013, 8.95], [planterWidth - .10,.026,.52], 'soil');
  if (lot.seed % 2 === 0) {
    b('detail-front-planter-companion', z, [lot.halfWidth - 1.07,.23,8.95], [.66,.46,.66], wallMat, true);
    b('detail-front-planter-companion-soil', z, [lot.halfWidth - 1.07,.473,8.95], [.54,.026,.54], 'soil');
  }
  buildPremiumArrival(world,kit, lot, wallMat, capMat, metal, wallHeight);
}

/**
 * Premium street elevation, intentionally detached from the existing habitable
 * villa footprint. All proportions are in metres and bounded by the native lot.
 * The carport roof and columns are genuine world geometry, not a painted
 * facade; the sliding car and pedestrian gates start fully parked/open.
 * Approach width, native road/curb and ground support remain unchanged.
 */
function buildPremiumArrival(world:World,kit: HomeKit, lot: EstateDetailLot, wallMat: string,
  capMat: string, metal: string, wallHeight: number): void {
  const z = lot.zone, n = lot.seed;
  const b = (part: string, p: [number, number, number],
    size: [number, number, number], mat: string, collider = false) =>
    kit.box('detail-premium-' + part, z, p, size, mat, collider);

  // Six bespoke timber/stone canopy profiles. Roof depth and thickness vary,
  // but every post is outside the existing 3.2 m drive clear strip.
  const depth = [4.74,4.42,4.96,4.58,4.80,4.65][n-1];
  const front = [8.22,8.05,8.34,8.14,8.28,8.12][n-1];
  const rear = front-depth, center = (front+rear)/2;
  const roofHeight = [3.14,3.05,3.20,3.10,3.24,3.18][n-1];
  const width = [4.34,4.28,4.40,4.30,4.38,4.32][n-1];
  const fasciaMat = n===2||n===5 ? 'aFrame' : 'aRoofEdge';
  const soffitMat = n%2===0 ? 'aDeck' : 'aEave';
  const stone = n===3||n===6 ? 'aStone' : wallMat;
  const fasciaH = n===3||n===6 ? .22 : .16;
  const roofY = roofHeight+fasciaH/2;
  b('carport-roof',[-4.50,roofY,center],[width,fasciaH,depth],fasciaMat,true);
  b('carport-soffit',[-4.50,roofHeight-.028,center],[width-.09,.056,depth-.09],soffitMat);
  // Continuous narrow shaded reveal around the timber ceiling and black trim.
  for(const [i,x] of [-4.50-width/2+.06,-4.50+width/2-.06].entries())
    b('carport-edge-side-'+i,[x,roofHeight-.065,center],[.105,.07,depth-.12],fasciaMat);
  for(const [i,zp] of [rear+.06,front-.06].entries())
    b('carport-edge-end-'+i,[-4.50,roofHeight-.065,zp],[width-.24,.07,.105],fasciaMat);

  const columnW = n===2||n===5 ? .30 : .36;
  const top = roofHeight-.056;
  const side = width/2-.125-columnW/2;
  for(const [i,x] of [-4.5-side,-4.5+side].entries()) {
    for(const [j,zp] of [rear+.34,front-.35].entries()) {
      b('carport-column-'+i+'-'+j,[x,top/2,zp],[columnW,top,.38],stone,true);
      b('carport-column-base-'+i+'-'+j,[x,.10,zp],[columnW+.075,.20,.445],capMat);
      b('carport-column-head-'+i+'-'+j,[x,top-.047,zp],[columnW+.045,.094,.414],fasciaMat);
      // Dark, narrow movement joints on real stone faces instead of a featureless pier.
      for(const [k,y] of [.58,1.24,1.90,2.56].entries())
        if(y<top-.15) b('carport-column-seam-'+i+'-'+j+'-'+k,
          [x,y,zp+.194],[columnW,.012,.008],'aSand');
    }
  }
  // Recessed linear luminaires in a warm-toned soffit, no extra per-house
  // realtime light objects. Diffuser slivers are supported by the housing.
  for(const [i,x] of [-5.48,-3.52].entries()) {
    b('carport-light-housing-'+i,[x,roofHeight-.083,center],[.11,.054,depth*.56],fasciaMat);
    b('carport-light-lens-'+i,[x,roofHeight-.114,center],[.064,.008,depth*.51],'estate.occupancy.diffuser');
  }
  if(n===1||n===4||n===6) {
    for(const [i,zp] of [rear+.78,front-.78].entries())
      b('carport-timber-crosspiece-'+i,[-4.5,roofHeight-.072,zp],[width-.25,.083,.075],soffitMat);
  }

  // Individual pale stone/grey paver courses, thin visual wear surfaces
  // exactly on top of the existing drive/footpath collider (y=.075).
  const rows = n===3||n===6 ? 6 : 5;
  const run = 6.72/rows;
  for(let j=0;j<rows;j++) {
    for(let i=0;i<2;i++) {
      const tint = (i+j+n)%4===0 ? 'aSand' : n%2 ? 'travertine' : 'aStone';
      b('drive-stone-'+j+'-'+i,[-5.29+i*1.58,.081,3.64+run*(j+.5)],
        [1.562,.012,run-.017],tint);
    }
  }
  // A separate pedestrian path: large ashlar slabs with darker inlay seams;
  // no raised threshold or obstruction underfoot.
  for(let j=0;j<7;j++) {
    const pz = 2.20+(10.36-2.20)*(j+.5)/7;
    b('walk-stone-'+j,[1,.081,pz],[2.10,.012,(10.36-2.20)/7-.022],
      (j+n)%4===0 ? capMat : 'travertine');
  }

  // Stone panel joints on the established frontage masonry. Never pass in
  // front of the house number/intercom/mailbox; their central pier stays free.
  for(const [i,left,right] of [[0,-lot.halfWidth+.47,-6.57],[2,2.58,lot.halfWidth-.48]] as const) {
    const length=right-left;
    const cells=Math.max(1,Math.round(length/(n===2||n===5?.72:.92)));
    for(let j=1;j<cells;j++) {
      const x=left+length*j/cells;
      // Terminate vertical joints at the horizontal course, not over it.
      // Both exposed joint surfaces now occupy disjoint rectangular areas.
      for(const [k,a,c] of [[0,.20,.414],[1,.426,wallHeight-.02]] as const)
        if(c>a+.001)b('street-stone-vjoint-'+i+'-'+j+'-'+k,[x,(a+c)/2,9.974],
          [.014,c-a,.008],'aSand');
    }
    b('street-stone-bed-joint-'+i,[(left+right)/2,.42,9.974],
      [length,.012,.008],'aSand');
  }

  // Actual two-track telescoping drive gate. Rest geometry closes the
  // opening; initial=1 puts both leaves beside the masonry. The native
  // household slider advances paired family members atomically so either
  // handle controls the complete driveway gate and both leaves reverse on
  // obstruction. The pedestrian gate runs on its own track.
  const gateMat = n===2||n===5 ? 'aTimber' : 'walnut';
  const gateH = wallHeight+.49;
  const gatePanel = (tag:string,key:string,x:number,parkX:number,zp:number,w:number,h:number,paired:boolean) => {
    const id='villa.'+lot.id+'.gate.'+key,parts:Piece[]=[];
    // Wheels run at y=.105, above the tiled drive and grounded track bed.
    // The metal leaf is genuinely solid collision geometry: when closed,
    // its underside clearance is .18 m (below walker/car body clearance).
    const base=.18;
    parts.push(b(tag+'-panel',[x,h/2+base,zp],[w,h,.054],metal,true));
    const innerW=w-.14;
    const count=n%2===0?11:9, pitch=innerW/count;
    for(let i=0;i<count;i++)
      parts.push(b(tag+'-slat-'+i,[x-innerW/2+pitch*(i+.5),h/2+base,zp+.035],
          [pitch-.016,h-.14,.016],gateMat));
    parts.push(b(tag+'-pull',[x+w/2-.15,h*.54+base,zp+.055],[.035,.24,.034],'bronze'));
    parts.push(b(tag+'-wheel-left',[x-w/2+.15,.145,zp],[.08,.08,.073],metal));
    parts.push(b(tag+'-wheel-right',[x+w/2-.15,.145,zp],[.08,.08,.073],metal));
    for(const piece of parts){piece.parent=id;piece.role='FUNCTIONAL';}
    const sign=lot.facing==='west'?1:-1;
    world.entities.push({id,zone:z,kind:'slider',effect:paired?'villa-drive-gate':'villa-ped-gate',
      label:paired?'Gerbang mobil':'Gerbang pejalan kaki',position:detailWorldPosition(lot,[x,h/2+base,zp]),
      travel:[0,0,sign*(parkX-x)],initial:1,pieces:parts.map(piece=>piece.id),
      ...(paired?{family:'villa.'+lot.id+'.gate.drive'}:{}),
      detail:paired?'Dua daun geser teleskopik dengan sensor penghalang.':'Daun gerbang geser pada rel tanah, dengan sensor penghalang.'});
  };
  // Retain known piece IDs; closed width is exactly the clear native
  // opening (3.80 m), and parked x spans -2.45..-.55.
  gatePanel('drive-gate-parked-rear','drive-a',-5.45,-1.50,9.385,1.90,gateH,true);
  gatePanel('drive-gate-parked-front','drive-b',-3.55,-1.50,9.53,1.90,gateH,true);
  gatePanel('ped-gate-parked','ped',1.00,4.00,9.49,2.80,gateH-.07,false);
  // Genuine continuous rail lines, with short supported stone sill beds
  // over the lawn where the existing driveway/footpath slab does not run.
  // Visual track lips are low-profile and do not introduce world collision.
  const track=(tag:string,zp:number,left:number,right:number,pavedLeft:number,pavedRight:number)=>{
    for(const [i,a,c] of [[0,left,pavedLeft],[1,pavedRight,right]] as const)
      if(c>a+.01)b(tag+'-bed-'+i,[(a+c)/2,.0435,zp],[c-a,.087,.10],capMat);
    b(tag,[(left+right)/2,.096,zp],[right-left,.018,.045],metal);
  };
  track('drive-gate-rail-rear',9.385,-6.40,-.55,-6.10,-2.90);
  track('drive-gate-rail',9.53,-6.40,-.55,-6.10,-2.90);
  track('ped-gate-rail',9.49,-.40,5.40,-.10,2.10);
  // More architectural depth at the existing ground-floor street-facing
  // apertures: joint lines always sit on known opaque runs, not on glazing.
  const joints = (tag:string,x1:number,x2:number,y:number,h:number,pz:number) => {
    const count=Math.max(1,Math.round((x2-x1)/(n%2===0?.92:1.16)));
    for(let i=1;i<count;i++)
      b(tag+'-'+i,[x1+(x2-x1)*i/count,y,pz],[.011,h,.008],'aSand');
  };
  if(lot.type==='A') {
    for(const [tag,a,c] of [['west',-5.68,-.85],['east',.85,5.68]] as const) {
      joints('facade-plinth-'+tag,a,c,.35,.39,1.904);
      joints('facade-head-'+tag,a,c,2.94,.40,1.904);
    }
  } else if(lot.type==='B') {
    // Timber slats flank the selected private wing, attached to its opaque
    // jambs; the existing real window openings remain clear.
    const sign=n===2?-1:1;
    for(let i=0;i<5;i++)
      b('facade-wing-louvre-'+i,[sign*(5.04+i*.13),1.70,1.832],
        [.075,2.55,.064],gateMat);
    for(const x of [-4.075,4.075]) {
      joints('facade-wing-plinth-'+(x<0?'west':'east'),x-.77,x+.77,.50,.70,1.804);
      joints('facade-wing-head-'+(x<0?'west':'east'),x-.77,x+.77,2.95,.66,1.804);
    }
  } else {
    joints('facade-west-plinth',-5.44,.25,.40,.51,.474);
    joints('facade-east-plinth',1.76,5.44,.40,.51,.474);
    joints('facade-west-head',-5.44,.25,2.84,.59,.474);
    joints('facade-east-head',1.76,5.44,2.84,.59,.474);
  }
  // Rear stone-course seams suggest a continuous, maintained building on the
  // less-photographed elevation. Type B keeps its real service exit clear.
  if(lot.type==='A')
    joints('rear-plinth',-5.72,5.72,.53,.25,-9.104);
  else if(lot.type==='B') {
    joints('rear-plinth-west',-5.68,-.72,.42,.53,-9.104);
    joints('rear-plinth-east',.72,5.68,.42,.53,-9.104);
  } else
    joints('rear-plinth',-5.45,5.45,.43,.55,-9.164);
}
