/** Furnished zones. Geometry and interactions share one SI placement hierarchy.
 * The annotation kit sits next to its editable Blender and indexed sources. */
import type { World } from '../contract.ts';
import { Frame, installPalette } from '../../art/interior/joinery.ts';
import { foyer, living, dining, lounge } from '../../art/interior/salons.ts';
import { kitchen } from '../../art/interior/kitchen.ts';
import { master, closet, office, hall } from '../../art/interior/private.ts';
import { bath, service } from '../../art/interior/spa.ts';

export function buildInterior(world:World):void {
  installPalette(world);
  foyer(new Frame(world,'GF_FOYER'));
  living(new Frame(world,'GF_LIVING'));
  dining(new Frame(world,'GF_DINING'));
  kitchen(new Frame(world,'GF_KITCHEN'));
  service(new Frame(world,'GF_SERVICE'));
  master(new Frame(world,'L2_MASTER'));
  closet(new Frame(world,'L2_CLOSET'));
  bath(new Frame(world,'L2_BATH'));
  lounge(new Frame(world,'L2_LOUNGE'));
  office(new Frame(world,'L2_OFFICE'));
  hall(new Frame(world,'L2_HALL_BALCONY'));
}
