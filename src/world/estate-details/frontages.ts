import type { HomeKit } from '../estate-homes/kit.ts';
import type { EstateDetailLot } from './layout.ts';

/** The open access corridors are intentionally left free. Native static
 * masonry has collision; mounted hardware and planter soil are visual only. */
export function buildFrontage(kit: HomeKit, lot: EstateDetailLot): void {
  const b = kit.box;
  const z = lot.zone;
  const type = String(lot.type).toUpperCase();
  const wallMat = type === 'A' ? 'aLime' : type === 'B' ? 'limestone' : 'aStone';
  const capMat = type === 'B' ? 'travertine' : 'aStone';
  const metal = type === 'B' ? 'bronze' : 'aFrame';
  const wallHeight = type === 'A' ? .75 : type === 'B' ? .66 : .81;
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
    b(name + '-coping', z, [center, wallHeight + .045, front], [width - .025, .09, .32], capMat);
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
}
