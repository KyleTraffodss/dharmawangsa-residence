import { Group, type Camera, type Scene } from 'three';
import type { Quality } from '../../contract.ts';
import { ESTATE_GREEN_SITES, type PlantSite } from '../../world/estate-green-layout.ts';
import type { EstateGreenLayer, GreenLodOverride } from './estate-foliage-batch.ts';
import { setupEstateTrees } from './estate-trees.ts';
import { setupEstateUnderstory } from './estate-understory.ts';
import { setupEstateGround } from './estate-ground.ts';

/** The new estate's planting is separate from the original house system. */
export function setupEstateGreen(scene: Scene, sites: readonly PlantSite[] = ESTATE_GREEN_SITES): EstateGreenLayer & { readonly root: Group } {
  const root = new Group();
  root.name = 'estate-green';
  scene.add(root);
  const layers: EstateGreenLayer[] = [
    setupEstateTrees(root, sites),
    setupEstateUnderstory(root, sites),
    setupEstateGround(root, sites),
  ];
  let disposed = false;
  return {
    root,
    update(camera: Camera, quality: Quality, time: number, wind: number, lodDistance?: GreenLodOverride): void {
      if (disposed) return;
      for (const layer of layers) layer.update(camera, quality, time, wind, lodDistance);
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      for (const layer of layers) layer.dispose();
      root.removeFromParent();
      root.clear();
    },
  };
}
