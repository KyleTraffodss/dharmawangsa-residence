import type { World } from '../../contract.ts';
import { ESTATE_LAYOUT } from '../estate.ts';
import { createHomeKit } from './kit.ts';
import { buildTypeA } from './type-a.ts';
import { buildTypeB } from './type-b.ts';
import { buildTypeC } from './type-c.ts';
import { buildPremiumUpper } from './premium.ts';

/**
 * Six independent villa lots share a kit but alternate three actual floor plans.
 * Local +Z faces each villa's adjoining loop road. All approach surfaces stay
 * inside the original plot envelope and connect to the existing sidewalk.
 */
export const ESTATE_HOME_ASSIGNMENTS = [
  ['01', 'A', 'west'], ['02', 'B', 'east'],
  ['03', 'C', 'west'], ['04', 'A', 'east'],
  ['05', 'B', 'west'], ['06', 'C', 'east'],
] as const;
const builders = { A: buildTypeA, B: buildTypeB, C: buildTypeC };

export function buildEstateHomes(world: World): void {
  for (const [id, type, facing] of ESTATE_HOME_ASSIGNMENTS) {
    const plot = ESTATE_LAYOUT.plots.find(([key]) => key === id);
    if (!plot) throw new Error('Unknown estate home plot ' + id);
    const [, [minX, maxX, minZ, maxZ]] = plot;
    const centerX = (minX + maxX) / 2, centerZ = (minZ + maxZ) / 2;
    const direction = facing === 'west' ? -1 : 1;
    const zone = 'EXT_ESTATE_PLOT_' + id;
    // Align pedestrian approach with the common front door access at local x=1.
    // A driveway is a separate paved area and never crosses the footpath.
    function approach(name: string, localX: number, width: number, fromZ: number, toZ: number) {
      world.pieces.push({
        id: 'villa.' + id + '.arrival.' + name, zone,
        position: [centerX + direction * (fromZ + toZ) / 2, -.015, centerZ - direction * localX],
        size: [toZ - fromZ, .18, width], material: 'aStreet', collider: true,
        surface: 'stone', role: 'STATIC_STRUCTURE',
      });
    }
    approach('walk', 1, 2.2, 2.1, 10.5);
    approach('drive', -4.5, 3.2, 3.5, 10.5);
    const kit=createHomeKit(world, id, centerX, centerZ, facing);
    builders[type](kit);
    buildPremiumUpper(kit,id,type);
  }
}
