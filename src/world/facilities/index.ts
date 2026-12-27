import type { World } from '../../contract.ts';
import { buildClubhouse } from './clubhouse.ts';
import { buildParking } from './parking.ts';
import { buildPark } from './park.ts';
import { buildCommunalPool } from './pool.ts';

/** Estate common-area envelopes (min X,max X,min Z,max Z), metres.
 * The pool reservation is intentionally untouched until the native multi-pool
 * feature is implemented; it is not a simulated or decorative swimming pool. */
export const ESTATE_FACILITY_LAYOUT = {
  parking: [51,61,13,30],
  clubhouse: [63,71.5,14,29],
  park: [76.5,84.5,13,30],
  futurePool: [85.5,96,13,30],
  pedestrianSpine: [72,76,12,31],
} as const;

/** Append dry communal facilities after the original house, estate and villas. */
export function buildEstateFacilities(world: World): void {
  buildClubhouse(world);
  buildParking(world);
  buildPark(world);
  buildCommunalPool(world);
}
