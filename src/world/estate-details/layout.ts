import type { V3 } from '../../contract.ts';
import { ESTATE_LAYOUT } from '../estate.ts';
import { ESTATE_HOME_ASSIGNMENTS } from '../estate-homes/index.ts';

/** Stable estate detail placement in existing plots; metres, local +Z faces road. */
export interface EstateDetailLot {
  readonly id: string;
  readonly type: 'A' | 'B' | 'C';
  readonly facing: 'west' | 'east';
  readonly centerX: number;
  readonly centerZ: number;
  readonly halfWidth: number;
  readonly halfDepth: number;
  readonly zone: string;
  readonly seed: number;
}

/** One descriptor from each existing villa assignment, never a parallel plot map. */
export const ESTATE_DETAIL_LOTS: readonly EstateDetailLot[] = ESTATE_HOME_ASSIGNMENTS.map(([id, type, facing]) => {
  const plot = ESTATE_LAYOUT.plots.find(([key]) => key === id);
  if (!plot) throw new Error('Unknown estate detail plot ' + id);
  const [, [minX, maxX, minZ, maxZ]] = plot;
  return {
    id, type, facing, centerX: (minX + maxX) / 2, centerZ: (minZ + maxZ) / 2,
    halfWidth: (maxZ - minZ) / 2, halfDepth: (maxX - minX) / 2,
    zone: 'EXT_ESTATE_PLOT_' + id, seed: Number(id),
  };
});

/** Same cardinal transform as createHomeKit; usable by native and curved visual details. */
export function detailWorldPosition(lot: EstateDetailLot, p: V3): V3 {
  const sign = lot.facing === 'west' ? 1 : -1;
  const tidy = (n: number) => Math.round(n * 1e6) / 1e6;
  return [tidy(lot.centerX - sign * p[2]), tidy(p[1]), tidy(lot.centerZ + sign * p[0])];
}

/** Actual fixed clear approach strips (including ends of the existing plot pads). */
export const ESTATE_DETAIL_CLEARANCE = {
  walk: { minX: -.1, maxX: 2.1, minZ: 2.1, maxZ: 10.5 },
  drive: { minX: -6.1, maxX: -2.9, minZ: 3.5, maxZ: 10.5 },
  rear: 1.3,
  frontageMinZ: 6.7,
  garden: { minX: 3, minZ: 3.6, maxZ: 6.3 },
} as const;
