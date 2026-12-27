import type { World } from '../contract.ts';
import { buildEstate } from './estate.ts';
import { buildEstateHomes } from './estate-homes/index.ts';
import { buildEstateFacilities } from './facilities/index.ts';
import { buildEstateDetails } from './estate-details/index.ts';
import { buildEstateGreenCollision } from './estate-green-layout.ts';
import { buildArchitecture } from './architecture.ts';
import { buildInterior } from '../art/interior.ts';
import { buildLandscape } from '../art/visuals.ts';
export function buildWorld(): World {
  const world: World = {
    pieces:[], entities:[], zones:[], stairs:[], spawn:[0,0,19], spawnYaw:0,
    palette:{
      limestone:{color:'#bcb2a0',roughness:.72}, travertine:{color:'#c5b69d',roughness:.62},
      oak:{color:'#82604a',roughness:.62}, walnut:{color:'#6c4d37',roughness:.64},
      concrete:{color:'#90918a',roughness:.87}, asphalt:{color:'#545650',roughness:.94},
      bronze:{color:'#534739',roughness:.34,metalness:.68}, dark:{color:'#302f29',roughness:.61},
      glass:{color:'#b2d6d4',opacity:.16,roughness:.2}, water:{color:'#438a91',opacity:.60,roughness:.18},
      linen:{color:'#bdb29d',roughness:.88}, white:{color:'#e8dbc8',roughness:.8},
      grass:{color:'#54683e',roughness:.95}, roof:{color:'#51504a',roughness:.87},
      soil:{color:'#635340',roughness:.95}
    }
  };
  buildArchitecture(world); world.pools=world.pool?[world.pool]:[]; buildInterior(world); buildLandscape(world); buildEstate(world); buildEstateHomes(world); buildEstateFacilities(world); buildEstateDetails(world); buildEstateGreenCollision(world);
  return world;
}
