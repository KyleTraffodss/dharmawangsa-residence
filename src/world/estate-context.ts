import { ESTATE_LAYOUT, ESTATE_EXIT_LAYOUT } from './estate.ts';

/** Render-only neighborhood context. Values are metres, in the same world
 * coordinate frame as the authoritative estate layout. No entries become
 * World pieces, zones, colliders, support surfaces, or interactive objects. */
export interface ContextTerrain {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly y: number; // top surface
  readonly seed: number;
  readonly kind: 'grass' | 'road';
}
export type ContextVillaStyle='modern'|'tropical'|'limestone'|'urban'|'courtyard'|'gallery';
export type ContextInteriorLayout=0|1|2;
export interface ContextBuilding {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly height: number; // wall/eaves height above terrain
  readonly roofHeight: number;
  readonly rotation: number;
  readonly seed: number;
  readonly roof: 'hip' | 'gable' | 'flat';
  readonly floors:2;
  readonly style:ContextVillaStyle;
  readonly interior:ContextInteriorLayout;
}
export interface ContextTree {
  readonly x: number;
  readonly z: number;
  readonly height: number;
  readonly width: number; // full horizontal crown diameter
  readonly seed: number;
}

const [, estateRight, estateNorth, estateSouth] = ESTATE_LAYOUT.bounds;
// Original garden/street EXT zones and the estate EXT bounds determine the
// existing SceneIndex clamp rectangle. Do not make the landscape traversable.
export const CONTEXT_PLAYABLE_BOUNDS = [-35, estateRight, estateNorth, estateSouth] as const;
// Original architecture.ts distant lawn extends to these edges. Add only
// exterior ground; the native house, pool holes and estate slabs stay intact.
export const CONTEXT_NATIVE_LAWN_BOUNDS = [-78, 78, -76, 74] as const;
export const CONTEXT_OUTER_BOUNDS = [-250, 350, -275, 300] as const;
const [lawnLeft, lawnRight, lawnNorth, lawnSouth] = CONTEXT_NATIVE_LAWN_BOUNDS;
const [outerLeft, outerRight, outerNorth, outerSouth] = CONTEXT_OUTER_BOUNDS;
const grassY = -.079;
const [crossLeft,crossRight,crossNorth,crossSouth]=ESTATE_EXIT_LAYOUT.crossroad;

function groundRect(a: number, b: number, c: number, d: number, index: number, kind: ContextTerrain['kind'] = 'grass'): ContextTerrain {
  return {
    x: (a + b) / 2, z: (c + d) / 2,
    width: b - a, depth: d - c, y: kind === 'road' ? 0 : grassY,
    seed: index, kind,
  };
}
const terrain: ContextTerrain[] = [
  // Four exterior strips and the two corners between old and new site edges.
  groundRect(outerLeft, lawnLeft, lawnNorth, lawnSouth, 1),
  groundRect(estateRight, outerRight, lawnNorth, lawnSouth, 2),
  groundRect(outerLeft, outerRight, outerNorth, lawnNorth, 3),
  groundRect(outerLeft, outerRight, lawnSouth, outerSouth, 4),
  groundRect(lawnRight, estateRight, lawnNorth, estateNorth, 5),
  groundRect(lawnRight, estateRight, estateSouth, lawnSouth, 6),
  // The former visual-only connector and centre junction are now native asphalt.
  // Render only the two outer road tails, touching at exact native edges.
  groundRect(crossLeft, crossRight, -200, crossNorth, 7, 'road'),
  groundRect(crossLeft, crossRight, crossSouth, 200, 8, 'road'),
];

const rand = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
};
const rounded = (v: number) => Math.round(v * 1000) / 1000;
const buildings: ContextBuilding[] = [];
const trees: ContextTree[] = [];
const random = rand(30741973);
let serial = 0;
const range = (a: number, b: number) => a + (b - a) * random();
function house(x: number, z: number, rotation: number, distant = false) {
  const roofChoice = random();
  const roof = roofChoice < .57 ? 'hip' : roofChoice < .84 ? 'gable' : 'flat';
  const height = distant ? range(6.7, 9.2) : range(6.25, 8.35);
  const styles:readonly ContextVillaStyle[]=['modern','tropical','limestone','urban','courtyard','gallery'];
  const style=styles[serial%styles.length]!,interior=(Math.floor(serial/styles.length)%3) as ContextInteriorLayout;
  buildings.push({
    x: rounded(x), z: rounded(z), width: rounded(range(8.4, 12)),
    depth: rounded(range(9.8, 13)), height: rounded(height),
    roofHeight: rounded(roof === 'flat' ? range(.28, .46) : range(1.5, 2.7)),
    rotation, roof, floors:2,style,interior, seed: 9100 + serial++,
  });
}
function tree(x: number, z: number, distant = false) {
  // Non-uniform canopy widths and heights; mature trees are mixed into
  // smaller planting belts rather than spacing identical silhouettes.
  trees.push({
    x: rounded(x), z: rounded(z), height: rounded(range(distant ? 8 : 5.8, distant ? 15 : 12)),
    width: rounded(range(distant ? 5.5 : 3.8, distant ? 9.8 : 7.8)),
    seed: 9100 + serial++,
  });
}

// Neighbor lots north/south: setback from wall gives a distinct foliage
// layer and real roof depth. Skip arbitrary structures in the foreground.
for (let x = -42; x <= 112; x += 19) {
  house(x + range(-1.25, 1.25), -65 + range(-2.1, 2.1), 0);
  house(x + range(-1.25, 1.25), 92 + range(-2.1, 2.1), 0);
}
for (const z of [-33, -12, 10, 32, 54]) {
  house(-43 + range(-1.6, 1.6), z + range(-1, 1), Math.PI / 2);
}
for (const z of [-34, -13, 2, 43, 62]) {
  house(135 + range(-1.3, .9), z + range(-.75, .75), Math.PI / 2);
}
// Another set beyond the visible street, with varied massing and open gaps.
for (const z of [-83, -58, -33, -8, 38, 63, 88, 116]) {
  house(171 + range(-1.9, 2.2), z + range(-1.8, 1.8), Math.PI / 2, true);
}
for (const x of [-72, -18, 33, 89, 121]) {
  house(x + range(-3, 3), -102 + range(-5, 5), 0, true);
  house(x + range(-3, 3), 130 + range(-5, 5), 0, true);
}

// Irregular canopy belts and alternating setbacks. No crown crosses the
// playable clamp rectangle, and the eastern road mouth remains unobstructed.
for (let x = -39; x <= 113; x += 11) {
  tree(x + range(-1.3, 1.3), -48.5 + range(-1.0, .2));
  tree(x + range(-1.3, 1.3), 77.1 + range(-.5, .8));
}
for (const z of [-32, -19, -5, 10, 24, 39, 54, 66]) {
  const x = -27.5 + range(-1.5, 1.5), zz = z + range(-.8, .8);
  // The original legacy cluster is now playable from x=-35. Move only this
  // former render-only inner tree belt behind the western context houses.
  // Preserve seed, shape, height and safe z; no crown reaches the native lot
  // or original carriageway. The native planting inside the cluster stays.
  tree((z === 24 ? x - 4.7 : x)-(z===54?28.5:26.5), z === 24 ? zz - 8.6 : zz);
}
for (const z of [-34, -22, -8, 5, 12, 34, 48, 62]) {
  tree(121.6 + range(-.6, .8), z + range(-.6, .6));
}
for (const x of [-57, -7, 50, 99]) {
  tree(x + range(-2, 2), -125 + range(-5, 5), true);
  tree(x + range(-2, 2), 151 + range(-5, 5), true);
}
for (const z of [-75, -36, 4, 48, 95]) {
  tree(192 + range(-3, 3), z + range(-2, 2), true);
}

export const ESTATE_CONTEXT: {
  readonly terrain: readonly ContextTerrain[];
  readonly buildings: readonly ContextBuilding[];
  readonly trees: readonly ContextTree[];
} = {terrain, buildings, trees};
