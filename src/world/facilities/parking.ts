import type { World, V3 } from '../../contract.ts';

/** Common parking uses the original estate asphalt slab; nothing is placed
 * across the west entrance or drive aisle. Dimensions in metres. */
export const PARKING_LAYOUT = {
  bounds: [51, 61, 13, 30],
  entry: [51, 20, 26],
  aisle: [51, 56, 13.35, 28.95],
  pedestrian: [51, 61, 29, 30],
  cars: [[13.4, 15.95], [15.95, 18.5], [18.5, 21.05]],
  motorcycles: [[21.05, 22.4], [22.4, 23.75], [23.75, 25.1]],
  accessible: [25.1, 28.7],
} as const;

type HousingRect = readonly [number, number, number, number];

export function buildParking(world: World): void {
  function zone(suffix: string, label: string, rect: HousingRect) {
    const [x0,x1,z0,z1]=rect;
    const id='EXT_FACILITY_PARKING'+suffix;
    world.zones.push({id,label,min:[x0,-.12,z0],max:[x1,3.2,z1],floor:0,
      anchor:[(x0+x1)/2,.075,(z0+z1)/2]});
    return id;
  }
  function block(id:string,z:string,position:V3,size:V3,material:string,collider=false,surface?:string) {
    world.pieces.push({id:'facility.parking.'+id,zone:z,position,size,material,collider,surface,role:'STATIC_STRUCTURE'});
  }
  function mark(id:string,z:string,x0:number,x1:number,z0:number,z1:number) {
    block('mark.'+id,z,[(x0+x1)/2,.009,(z0+z1)/2],[x1-x0,.012,z1-z0],'white');
  }

  const parking=zone('', 'Parkir komunal',[51.01,60.99,13.01,29.99]);
  const aisle=zone('_AISLE','Jalur kendaraan parkir',[51,56,13.35,28.95]);
  const walk=zone('_WALK','Jalur pejalan kaki parkir',[51,61,29,30]);
  const accessible=zone('_ACCESSIBLE','Parkir aksesibel',[56,60.7,25.1,28.7]);
  const motor=zone('_MOTOR','Parkir sepeda motor',[58,60.7,21.05,25.1]);

  // Raised walk surface connects the common area's south pedestrian path.
  // 7.5 cm rise matches the existing estate sidewalk, with no large barrier.
  block('walk',walk,[56,-.015,29.5],[10,.18,1],'aStreet',true,'stone');
  block('curb.north',parking,[56,.055,13.1],[10,.11,.18],'concrete',true,'stone');
  block('curb.east',parking,[60.88,.055,21],[.22,.11,15.6],'concrete',true,'stone');
  // Short protection on either side of the accessible drop-off crossing;
  // west entrance and 2.4 m pedestrian opening stay physically clear.
  block('curb.south.west',walk,[52.2,.055,28.98],[2.1,.11,.13],'concrete',true,'stone');

  // Existing walk slab at x49..51 serves as a low, unblocked crossing.
  // Mark the entrance edges without putting any collider in the vehicle mouth.
  mark('entry.north',aisle,51.05,52.1,20,20.11);
  mark('entry.south',aisle,51.05,52.1,25.89,26);

  for(const [i,[z0,z1]] of PARKING_LAYOUT.cars.entries()){
    const bay=zone('_CAR_'+(i+1),'Parkir mobil '+(i+1),[56,60.7,z0,z1]);
    mark('car.'+i+'.divider',bay,56,60.7,z0,z0+.075);
    if(i===PARKING_LAYOUT.cars.length-1) mark('car.last.end',bay,56,60.7,z1-.075,z1);
    mark('car.'+i+'.stop',bay,60.6,60.7,z0,z1);
  }
  for(const [i,[z0,z1]] of PARKING_LAYOUT.motorcycles.entries()){
    mark('motor.'+i+'.divider',motor,58,60.7,z0,z0+.075);
    mark('motor.'+i+'.stop',motor,60.6,60.7,z0,z1);
  }
  mark('motor.last.end',motor,58,60.7,25.025,25.1);
  mark('accessible.end',accessible,56,60.7,28.625,28.7);
  mark('accessible.stop',accessible,60.6,60.7,25.1,28.7);
  // Stripe a 1.2 m transfer lane beside the 2.4 m clear vehicle space.
  for(let x=56.05,i=0;x<60.58;x+=.42,i++)
    mark('accessible.hatch.'+i,accessible,x,x+.095,27.5,28.7);
  mark('accessible.hatch.edge',accessible,56,60.7,27.45,27.53);
  // Delineate the pedestrian edge with a low-contrast transition band.
  block('walk.edge',walk,[56,.079,29.07],[9.8,.008,.10],'white');
}
