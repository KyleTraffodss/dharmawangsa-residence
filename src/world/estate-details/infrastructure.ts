import type { V3, World } from '../../contract.ts';
import { ESTATE_LAYOUT } from '../estate.ts';
import { PARKING_LAYOUT } from '../facilities/parking.ts';
import { ESTATE_DETAIL_LOTS, ESTATE_DETAIL_CLEARANCE } from './layout.ts';

type Span = readonly [number, number];
type Axis = 'x' | 'z';

/**
 * Visual wear/utility detailing on the existing metre-accurate surfaces.
 * No new physics surface, collider, route, zone, light, or individual paver.
 */
export function buildInfrastructure(world: World): void {
  const walk = 'EXT_ESTATE_WALK';
  const site = 'EXT_ESTATE';
  let serial = 0;
  const mm = (v: number) => Math.round(v * 1e6) / 1e6;
  function add(stem: string, zone: string, p: V3, size: V3, material: string) {
    world.pieces.push({
      id: 'estate.detail.' + stem + '.' + (++serial), zone,
      position: p.map(mm) as V3, size: size.map(mm) as V3, material,
      collider: false, role: 'STATIC_STRUCTURE',
    });
  }
  function strip(stem: string, zone: string, axis: Axis, edge: number, run: Span,
    width: number, bottom: number, thickness: number, material: string) {
    if (run[1] - run[0] < .025) return;
    const p = (run[0] + run[1]) / 2;
    add(stem, zone,
      axis === 'z' ? [edge, bottom + thickness / 2, p] : [p, bottom + thickness / 2, edge],
      axis === 'z' ? [width, thickness, run[1] - run[0]] : [run[1] - run[0], thickness, width], material);
  }

  // Opening runs were derived from the real plot anchor transform and fixed
  // parking layout rather than painting a continuous belt across crossings.
  const cuts = (facing: 'west' | 'east'): Span[] => {
    const intervals: Span[] = [];
    for (const lot of ESTATE_DETAIL_LOTS) {
      if (lot.facing !== facing) continue;
      const sign = facing === 'west' ? 1 : -1;
      for (const opening of [ESTATE_DETAIL_CLEARANCE.walk, ESTATE_DETAIL_CLEARANCE.drive]) {
        const a = lot.centerZ + sign * opening.minX;
        const b = lot.centerZ + sign * opening.maxX;
        intervals.push([Math.min(a,b) - .12, Math.max(a,b) + .12]);
      }
    }
    if (facing === 'west') intervals.push([PARKING_LAYOUT.entry[1] - .14, PARKING_LAYOUT.entry[2] + .14]);
    return intervals;
  };
  function cutRun(run: Span, holes: readonly Span[]): Span[] {
    let output: Span[] = [run];
    for (const [a,b] of holes) {
      output = output.flatMap(([lo,hi]): Span[] =>
        b <= lo || a >= hi ? [[lo,hi]] :
          [...(a > lo ? [[lo,a] as Span] : []), ...(b < hi ? [[b,hi] as Span] : [])]);
    }
    return output;
  }

  function grate(zone: string, axis: Axis, edge: number, run: number) {
    // Flush modular cover (.35 x .60 m): asphalt support remains unchanged.
    // Frame and dark recess have distinct heights; ribs sit inside recess only.
    // True border ring leaves its interior open, removing the large
    // stacked coplanar cover faces at long camera distances.
    for(const side of [-1,1])
      strip('drain.frame', zone, axis, edge+side*.1575, [run-.30,run+.30], .035, .001, .005, 'aFrame');
    strip('drain.frame', zone, axis, edge, [run-.30,run-.265], .28, .001, .005, 'aFrame');
    strip('drain.frame', zone, axis, edge, [run+.265,run+.30], .28, .001, .005, 'aFrame');
    strip('drain.recess', zone, axis, edge, [run-.265,run+.265], .28, .006, .002, 'dark');
    for (const delta of [-.15,0,.15]) {
      strip('drain.rib', zone, axis, edge, [run+delta-.018,run+delta+.018], .255, .008, .002, 'aRoofEdge');
    }
  }

  for (const [name, r] of ESTATE_LAYOUT.roads) {
    if (name === 'APPROACH' || name === 'GATE') continue;
    const [x0,x1,z0,z1] = r;
    const zone = 'EXT_ESTATE_ROAD_' + name;
    const vertical = name === 'WEST' || name === 'EAST';
    const axis: Axis = vertical ? 'z' : 'x';
    const lowInner = name === 'EAST' || name === 'SOUTH';
    const lo = vertical ? z0 : x0;
    const hi = vertical ? z1 : x1;
    const inner = vertical ? (lowInner ? x0 : x1) : (lowInner ? z0 : z1);
    const outer = vertical ? (lowInner ? x1 : x0) : (lowInner ? z1 : z0);
    // The continuous inner sidewalk begins at z=-25 and ends at z=51.
    const along: Span = vertical ? [-24.8,50.8] : [51.2,96.8];
    const openings: Span[] = vertical ? cuts(name === 'WEST' ? 'west' : 'east') : [];
    const pavement = cutRun(along, openings);
    const outward = lowInner ? -1 : 1;
    for (const [a,b] of pavement) {
      // Broken kerb cap at each real driveway/footpath: max top +.089m.
      // Lengths are modular with narrow seams exposing the underlying paver.
      for (let start=a; start<b-.03; start+=3.6) {
        const end=Math.min(b,start+3.6);
        strip('kerb.cap', walk, axis, inner + outward*.095,
          [start+.008,end-.008], .18, .075, .014, 'aKerb');
      }
      strip('gutter.edge', zone, axis, inner-outward*.15, [a,b], .24, .001, .002, 'concrete');
      // One grate per sufficiently long segment, plus another on long frontage.
      for (let run=a+1.45;run<b-.6;run+=13.1) {
        grate(zone, axis, inner-outward*.23, run);
      }
    }
    // Outer verge drainage stops short of branch mouths and 7m corner joins.
    const outside: Span = vertical ? [lo+7.2,hi-7.2] : [lo+2.1,hi-2.1];
    const links: Span[] = vertical ? [[18.4,26.4]] : [];
    for (const [a,b] of cutRun(outside, links)) {
      strip('gutter.outer', zone, axis, outer+outward*.17, [a,b], .29, .001, .002, 'concrete');
      for(let run=a+2.35;run<b-.6;run+=19.5)
        grate(zone, axis, outer+outward*.23, run);
    }
    // Narrow transverse surface joints near block divisions; leave the
    // pre-existing short centre dashes unmodified. Not painted highway lanes.
    const jointRuns = vertical ? [-17.4,2.6,38.6] : [67.4,86.6];
    for (const run of jointRuns) {
      const edge = Math.min(inner,outer);
      const span = Math.max(inner,outer) - edge;
      const left: Span = [edge+.46,edge+span/2-.13];
      const right: Span = [edge+span/2+.13,edge+span-.46];
      const across: Axis = vertical ? 'x' : 'z';
      for(const half of [left,right]) strip('asphalt.joint', zone, across, run, half, .022, .001, .002, 'roof');
    }
  }

  // Low-profile utility lids on straight sections, away from junctions and
  // the pre-existing centre stripes. Square access covers are common too.
  for (const [name,x,z] of [
    ['WEST',47.3,-12.8],['WEST',47.1,36.9],['EAST',100.5,-13.9],['EAST',100.65,38.1],
    ['NORTH',64.2,-26.65],['NORTH',88.1,-26.7],['SOUTH',64.8,52.8],['SOUTH',88.5,52.7],
  ] as const) {
    const zone='EXT_ESTATE_ROAD_'+name;
    for(const side of [-1,1]){
      add('utility.frame',zone,[x+side*.295,.0035,z],[.05,.005,.64],'aFrame');
      add('utility.frame',zone,[x,.0035,z+side*.295],[.54,.005,.05],'aFrame');
    }
    add('utility.lid',zone,[x,.007,z],[.54,.002,.54],'aRoofEdge');
    for(const d of [-.16,.16])
      add('utility.grip',zone,[x,.009,z+d],[.22,.002,.038],'dark');
  }

  // Visual transition bands across only the known driveway and pedestrian
  // crossings. The underlying 75mm sidewalk remains continuous.
  for (const lot of ESTATE_DETAIL_LOTS) {
    const west=lot.facing==='west', sign=west?1:-1;
    const center=west?50:98;
    for(const opening of [ESTATE_DETAIL_CLEARANCE.walk,ESTATE_DETAIL_CLEARANCE.drive]) {
      const a=lot.centerZ+sign*opening.minX,b=lot.centerZ+sign*opening.maxX;
      const left=Math.min(a,b),right=Math.max(a,b);
      for(const z of [left+.04,right-.04])
        strip('arrival.paver-joint',walk,'x',z,[center-.87,center+.87],.025,.075,.003,'aReveal');
    }
  }
  // Parking entry is not pinched by a raised curb, bollard, or obstruction.
  // Two noncollision stop/yield bands indicate side-road entry only.
  strip('approach.stop', 'EXT_ESTATE_ROAD_APPROACH','z',41.1,[19.06,22.1],.12,.001,.004,'white');
  strip('gate.stop','EXT_ESTATE_ROAD_GATE','z',106.9,[22.7,25.74],.12,.001,.004,'white');

  // The structural wall/pier bottoms are at grade zero but the visual base
  // tops out at -55 mm. Fill the measured air seam with flush concrete
  // plinths, slightly buried in the base, without changing collision or routes.
  const boundarySupports=world.pieces.filter(p=>/^estate\.(boundary|gate-pier)\./.test(p.id));
  for(const p of boundarySupports) {
    world.pieces.push({id:'estate.continuity.footing.'+p.id,zone:p.zone,
      position:[p.position[0],-.028,p.position[2]], size:[p.size[0],.056,p.size[2]],
      material:'concrete',collider:false,role:'STATIC_STRUCTURE'});
  }

  // Small parking wayfinding plaque, on the existing north grass strip:
  // x > 51 (outside sidewalk), z < 13 (outside parking, no entry sweep).
  const x=51.65,z=12.50;
  add('parking.sign.foot',site,[x,.055,z],[.26,.11,.26],'aKerb');
  add('parking.sign.post',site,[x,.86,z],[.065,1.58,.065],'aFrame');
  add('parking.sign.panel',site,[x,1.62,z],[.065,.40,.34],'aRoofEdge');
  // West-facing P glyph from four high-contrast bars, no external decal.
  const glyphX=x-.035;
  add('parking.sign.P.stem',site,[glyphX,1.62,z-.063],[.007,.23,.034],'white');
  add('parking.sign.P.top',site,[glyphX,1.722,z+.015],[.007,.028,.15],'white');
  add('parking.sign.P.mid',site,[glyphX,1.622,z+.015],[.007,.028,.15],'white');
  add('parking.sign.P.side',site,[glyphX,1.674,z+.076],[.007,.097,.028],'white');
}
