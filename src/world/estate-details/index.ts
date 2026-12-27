import type { World } from '../../contract.ts';
import { createHomeKit } from '../estate-homes/kit.ts';
import { ESTATE_DETAIL_LOTS } from './layout.ts';
import { buildFrontage } from './frontages.ts';
import { buildService } from './service.ts';
import { buildInfrastructure } from './infrastructure.ts';
import { buildOccupancy } from './occupancy.ts';
import { buildConnectorGreenway } from './connector.ts';

/** Append static details to existing native zones after support slabs and facilities. */
export function buildEstateDetails(world: World): void {
  for (const lot of ESTATE_DETAIL_LOTS) {
    const kit = createHomeKit(world, lot.id, lot.centerX, lot.centerZ, lot.facing);
    // Distinct front-* and service-* piece stems retain all existing IDs.
    buildFrontage(world, kit, lot);
    buildService(kit, lot);
    buildOccupancy(world, kit, lot);
  }
  buildInfrastructure(world);
  buildConnectorGreenway(world);
}
