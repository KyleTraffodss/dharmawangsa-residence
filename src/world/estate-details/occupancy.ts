import type { V3, World } from '../../contract.ts';
import type { HomeKit } from '../estate-homes/kit.ts';
import { buildInteriorFinish } from './interior-finish.ts';
import { buildNativeGroundInteractions } from './native-interactions.ts';
import { detailWorldPosition, type EstateDetailLot } from './layout.ts';

type Opening = {
  room: string; name: string; axis: 'x' | 'z'; run: number; plane: number;
  inward: 1 | -1; span: number; low: number; high: number;
};

/** These clear interior strips are derived from the authored Type A/B/C panes.
 * They deliberately avoid the original stacked curtains and bedroom furniture. */
const PANELS: Record<EstateDetailLot['type'], readonly Opening[]> = {
  A: [
    { room:'living',name:'front',axis:'x',run:-3.275,plane:1.55,inward:-1,span:3.1,low:.63,high:2.62 },
    { room:'living',name:'east',axis:'z',run:-.50,plane:5.75,inward:-1,span:2.52,low:1.08,high:2.58 },
  ],
  B: [
    { room:'dining',name:'front',axis:'x',run:3.94,plane:1.49,inward:-1,span:.98,low:1.25,high:2.51 },
    { room:'service',name:'rear',axis:'x',run:3.20,plane:-8.79,inward:1,span:1.90,low:1.00,high:2.50 },
  ],
  C: [
    { room:'living',name:'front',axis:'x',run:-2.595,plane:.10,inward:-1,span:4.10,low:.76,high:2.40 },
    { room:'living',name:'east',axis:'z',run:-1.795,plane:5.32,inward:-1,span:2.60,low:1.02,high:2.38 },
  ],
};

const LAMPS: Record<EstateDetailLot['type'],{ceiling:V3;switch:V3;axis:'x'|'z';inward:1|-1}> = {
  A:{ceiling:[-1.9,3.16,-.7],switch:[5.78,1.20,-3.2],axis:'z',inward:-1},
  B:{ceiling:[2.2,3.12,-5.25],switch:[1.30,1.20,-6.74],axis:'x',inward:1},
  C:{ceiling:[-1.9,3.07,-1.30],switch:[2.24,1.20,-3.65],axis:'z',inward:-1},
};

const linen = 'estate.occupancy.linen';
const flax = 'estate.occupancy.flax';
const diffuser = 'estate.occupancy.diffuser';
const zoneOf = (lot:EstateDetailLot, room:string) => 'VILLA_'+lot.id+'_'+room.toUpperCase();

/** Folded cloth, not an opaque facade patch. The curtain remains on the
 * interior side of the actual glazed opening, with an intentionally clear
 * portion of the pane in both occupied states. No physics collider. */
function curtain(kit:HomeKit, lot:EstateDetailLot, opening:Opening, index:number):void {
  const seed = lot.seed + index;
  const coverage = seed % 2 === 0 ? .64 : .32;
  const width = opening.span * coverage;
  const center = opening.run + (seed % 2 ? -.16 : .16) * opening.span;
  const zone = zoneOf(lot,opening.room);
  const mat = seed % 2 ? linen : flax;
  const stem = 'detail-occupancy-'+opening.name;
  const oriented = (run:number, y:number, normal:number):V3 => opening.axis==='x'?[run,y,normal]:[normal,y,run];
  const high = opening.high - .045;
  const height = high - opening.low;
  const y = opening.low + height/2;
  const depth = .032;
  const normal = opening.plane;
  kit.box(stem+'-track',zone,oriented(center,opening.high-.016,normal),oriented(width+.025,.032,.040),'aFrame');
  kit.box(stem+'-cloth',zone,oriented(center,y,normal),oriented(width,height,depth),mat);
  // Alternating proud sewn pleats touch the cloth's interior face; no coplanar overlap.
  const folds = Math.max(3,Math.min(7,Math.ceil(width/.22)));
  for(let i=0;i<folds;i++){
    const run = center - width/2 + width*(i+.5)/folds;
    const pleat = .012 + (i%2)*.008;
    kit.box(stem+'-pleat',zone,oriented(run,y,normal+opening.inward*(depth/2+pleat/2)),
      oriented(Math.min(.038,width/folds*.35),height-.025,pleat),mat);
  }
}

export function buildOccupancy(world:World,kit:HomeKit,lot:EstateDetailLot):void {
  world.palette[linen] ??= {color:'#d9d0bc',texture:'linen',roughness:.96};
  world.palette[flax] ??= {color:'#a99c86',texture:'linen',roughness:.98};
  world.palette[diffuser] ??= {color:'#f1e6d5',roughness:.58,emissive:'#ffdba1'};
  PANELS[lot.type].forEach((opening,index)=>curtain(kit,lot,opening,index));

  const fixture=LAMPS[lot.type], zone=zoneOf(lot,'living');
  const stem='detail-occupancy-light', id='villa.'+lot.id+'.'+stem;
  const [cx,cy,cz]=fixture.ceiling;
  const switchSize:V3=fixture.axis==='x'?[.095,.135,.04]:[.04,.135,.095];
  kit.box(stem+'-housing',zone,fixture.ceiling,[.38,.14,.29],'aFrame');
  const lens=kit.box(stem+'-lens',zone,[cx,cy-.083,cz],[.31,.026,.22],diffuser);
  const plate=kit.box(stem+'-switch',zone,fixture.switch,switchSize,'white');
  // Wall switch owns the actual circuit state; the overhead light follows
  // the existing renderer emitter pool rather than introducing extra lights.
  for(const p of [lens,plate]){p.parent=id;p.role='FUNCTIONAL';}
  world.entities.push({id,zone,kind:'light',label:'Lampu ruang keluarga',
    position:detailWorldPosition(lot,fixture.switch),pieces:[lens.id,plate.id],
    initial:lot.seed%2,effect:'light',detail:'Sakelar lampu plafon ruang keluarga.'});
  buildInteriorFinish(kit,lot);
  buildNativeGroundInteractions(world,kit,lot);
}
