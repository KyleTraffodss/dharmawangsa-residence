import type { HomeKit } from '../estate-homes/kit.ts';
import type { EstateDetailLot } from './layout.ts';

type Side = -1 | 1;
type Mount = { side: Side; wall: number; z: number };

/**
 * Wall-mounted utility details stay off the narrow rear exit/setback and side
 * maintenance route. Positions derive from the solid runs in type-a/b/c, not
 * the facade width: there are no condensers in glazing or door openings.
 */
export function buildService(kit: HomeKit, lot: EstateDetailLot): void {
  const even = lot.seed % 2 === 0;
  const side: Side = even ? 1 : -1;
  const opposite: Side = side === 1 ? -1 : 1;
  const wall = lot.type === 'A' ? 6.00 : lot.type === 'B' ? 5.80 : 5.62;
  const ac: Mount = {
    side, wall,
    z: lot.type === 'A' ? (even ? -4.70 : -4.15)
      : lot.type === 'B' ? -7.45 : (even ? -8.12 : -5.10),
  };
  const meter: Mount = {
    side: opposite, wall,
    z: lot.type === 'A' ? (opposite === 1 ? 1.48 : 1.28)
      : lot.type === 'B' ? -2.67 : .01,
  };
  // Dimensions are normal depth, height, wall run. Each extrusion has a
  // physical backing and remains <= .30 m from the masonry exterior.
  const mounted = (mount: Mount, name: string, offset: number, y: number,
    dz: number, depth: number, h: number, width: number, material: string) =>
    kit.box('detail-service-' + name, lot.zone,
      [mount.side * (mount.wall + offset), y, mount.z + dz],
      [depth, h, width], material);

  // The enclosure, recessed grille, blades, bracket and condensate line
  // share the same wall plane. The roofDrain kit already owns rain gutters.
  const y = lot.type === 'C' ? 1.34 : 1.52;
  const body = lot.seed === 2 || lot.seed === 3 ? 'aStone' : 'white';
  mounted(ac, 'ac-backing', .025, y, 0, .05, .54, .82, 'aFrame');
  mounted(ac, 'ac-case', .15, y, 0, .20, .51, .79, body);
  mounted(ac, 'ac-intake', .257, y, -.14, .018, .36, .41, 'aRoofEdge');
  for (let i = 0; i < 4; i++)
    mounted(ac, 'ac-grille-' + i, .272, y - .126 + .084 * i,
      -.14, .012, .025, .409, body);
  mounted(ac, 'ac-controls', .257, y + .11, .225, .014, .035, .17, 'aFrame');
  for (const dz of [-.29, .29])
    mounted(ac, 'ac-support-' + (dz < 0 ? 'l' : 'r'), .125, y - .305, dz,
      .25, .10, .045, 'aFrame');

  const drainZ = even ? -.47 : .47;
  mounted(ac, 'condensate-connector', .092, y - .245, drainZ * .89,
    .15, .04, .14, 'aFrame');
  mounted(ac, 'condensate-line', .029, (y - .245 + .08) / 2,
    drainZ, .05, y - .325, .038, 'aRoofEdge');
  mounted(ac, 'condensate-shoe', .075, .08, drainZ, .15, .04, .04, 'aRoofEdge');
  mounted(ac, 'condensate-splash-pad', .09, .025, drainZ, .18, .05, .13, 'aStone');
  mounted(ac, 'condensate-clamp', .031, .72, drainZ, .064, .046, .058, 'aFrame');

  // Integrated meter cupboard and small inspection/latch details, not
  // another frontage object. The compact C pier is only .69 m wide.
  const cabinet = lot.seed % 3 === 0 ? 'aStone' : 'aRoofEdge';
  mounted(meter, 'meter-enclosure', .078, 1.49, 0, .156, .48, .40, cabinet);
  mounted(meter, 'meter-door', .165, 1.49, 0, .018, .45, .365, 'aFrame');
  mounted(meter, 'meter-readout', .178, 1.60, 0, .008, .10, .18, 'aStone');
  mounted(meter, 'meter-lock', .181, 1.42, .137, .014, .038, .026, 'bronze');
  mounted(meter, 'meter-conduit', .030, .65, 0, .06, 1.20, .045, 'aRoofEdge');

  if (lot.seed % 3 === 0) {
    // Wall hydrant and hose storage box, raised above splash/soil level.
    mounted(ac, 'hose-store', .100, .55, -.14, .20, .36, .40, 'aFrame');
    mounted(ac, 'hose-door', .208, .55, -.14, .016, .33, .37, 'aEave');
    mounted(ac, 'hose-pull', .225, .61, -.14, .022, .041, .135, 'bronze');
    mounted(ac, 'garden-tap', .071, .91, .20, .14, .062, .055, 'bronze');
  } else if (even) {
    // Raised slim weatherproof sorting cupboard, not a wheelie bin across
    // the 1.3 m rear setback. Distinct service profiles for each villa.
    mounted(ac, 'sorting-cupboard', .13, .37, -.14, .26, .54, .43, 'aRoofEdge');
    mounted(ac, 'sorting-lid', .144, .653, -.14, .288, .032, .457, 'aFrame');
    mounted(ac, 'sorting-pull', .281, .45, -.14, .018, .028, .15, 'bronze');
    mounted(ac, 'sorting-bracket', .10, .085, -.14, .20, .028, .32, 'aStone');
  } else {
    // Lower water/isolation cabinet and shut-off access on the AC side.
    mounted(ac, 'water-box', .088, .49, .17, .176, .29, .29, 'aStone');
    mounted(ac, 'water-panel', .185, .49, .17, .018, .26, .26, 'aFrame');
    mounted(ac, 'water-lock', .199, .49, .09, .018, .035, .036, 'bronze');
    mounted(ac, 'water-inlet', .026, .17, .17, .052, .34, .04, 'aRoofEdge');
  }
}
