import type { Entity, Piece, V3, World } from '../../contract.ts';

/** Local metres, +Z front; cardinal lot orientations swap dimensions so
 * static boxes remain aligned and renderer/collision agree. */
export interface HomeKit {
  box(name: string, zone: string, position: V3, size: V3, material: string, collider?: boolean, surface?: string): Piece;
  zone(name: string, label: string, x1: number, x2: number, z1: number, z2: number, anchor: V3, floor?: number, ceiling?: number): string;
  bind(name:string,zone:string,kind:Entity['kind'],label:string,position:V3,parts:Piece[],extra?:Partial<Entity>):void;
  stair(x1:number,x2:number,z1:number,z2:number,from:number,to:number,direction:'x+'|'x-'|'z+'|'z-'):void;
  /** center is geometric leaf centre; axis is horizontal wall run. */
  door(name: string, zone: string, center: V3, width: number, height: number, axis?: 'x' | 'z'): void;
  /** Opening centre is on the wall mid-plane. Caller owns solid wall/glazing collision. */
  windowDetails(name: string, zone: string, center: V3, width: number, height: number, axis?: 'x' | 'z', outward?: 1 | -1, wallDepth?: number, frameMaterial?: string, sillMaterial?: string, mullions?: number): void;
  /** Gutter centre belongs just beyond the eave; the conductor offsets in toward the wall. */
  roofDrain(name: string, zone: string, center: V3, length: number, axis?: 'x' | 'z', outward?: 1 | -1, bottomY?: number, material?: string, pipeAt?: 1 | -1): void;
}
const key = (s: string) => s.trim().replace(/[^a-zA-Z0-9_-]+/g, '-');
const tidy = (n: number) => Math.round(n * 1e6) / 1e6;

export function createHomeKit(world: World, plotId: string, centerX: number, centerZ: number, facing: 'west' | 'east'): HomeKit {
  const prefix = 'villa.' + plotId + '.';
  const zonePrefix = 'VILLA_' + plotId + '_';
  const sign = facing === 'west' ? 1 : -1;
  const counts = new Map<string, number>();
  const positionOf = (p: V3): V3 => [
    tidy(centerX - sign * p[2]), tidy(p[1]), tidy(centerZ + sign * p[0]),
  ];
  const sizeOf = (s: V3): V3 => [tidy(s[2]), tidy(s[1]), tidy(s[0])];
  const box: HomeKit['box'] = (name, zone, position, size, material, collider = false, surface) => {
    const stem = key(name);
    const n = (counts.get(stem) ?? 0) + 1;
    counts.set(stem, n);
    const piece: Piece = {
      id: prefix + stem + '.' + String(n).padStart(3, '0'),
      zone, position: positionOf(position), size: sizeOf(size), material,
      collider, shape: 'box', role: 'STATIC_STRUCTURE',
      ...(surface ? { surface } : {}),
    };
    world.pieces.push(piece);
    return piece;
  };
  const zone: HomeKit['zone'] = (name, label, x1, x2, z1, z2, anchor, floor=0, ceiling=3.4) => {
    const id = zonePrefix + key(name).toUpperCase();
    const a = positionOf([x1, floor-.08, z1]);
    const b = positionOf([x2, ceiling, z2]);
    world.zones.push({
      id, label: 'Vila ' + plotId + ' - ' + label,
      min: [Math.min(a[0], b[0]), floor-.08, Math.min(a[2], b[2])],
      max: [Math.max(a[0], b[0]), ceiling, Math.max(a[2], b[2])],
      anchor: positionOf(anchor), floor,
    });
    return id;
  };
  const bind: HomeKit['bind'] = (name,zoneId,kind,label,position,parts,extra={})=>{
    const id=prefix+key(name);
    for(const p of parts){
      p.parent=id;p.role='FUNCTIONAL';
      if(kind==='light'&&world.palette[p.material]?.emissive){
        const material=p.material+'@'+id;
        world.palette[material]={...world.palette[p.material]};p.material=material;
      }
    }
    const e:Entity={...extra,id,zone:zoneId,kind,label,position:positionOf(position),pieces:parts.map(p=>p.id)};
    if(extra.anchor)e.anchor=positionOf(extra.anchor);
    if(extra.exit)e.exit=positionOf(extra.exit);
    if(extra.angle!==undefined)e.angle=extra.angle-sign*Math.PI/2;
    if(extra.travel)e.travel=[-sign*extra.travel[2],extra.travel[1],sign*extra.travel[0]];
    world.entities.push(e);
  };
  const stair: HomeKit['stair'] = (x1,x2,z1,z2,from,to,direction) => {
    const a=positionOf([x1,from,z1]),b=positionOf([x2,to,z2]);
    const dx=direction==='x+'?1:direction==='x-'?-1:0;
    const dz=direction==='z+'?1:direction==='z-'?-1:0;
    const worldDir=dx!==0?(dx*sign>0?'z+':'z-'):(-dz*sign>0?'x+':'x-');
    world.stairs.push({min:[Math.min(a[0],b[0]),from,Math.min(a[2],b[2])],
      max:[Math.max(a[0],b[0]),to,Math.max(a[2],b[2])],from,to,direction:worldDir});
  };
  const door: HomeKit['door'] = (name, zoneId, center, width, height, axis = 'x') => {
    const id = prefix + 'door.' + key(name);
    const leafSize: V3 = axis === 'x' ? [width - .022, height - .024, .07] : [.07, height - .024, width - .022];
    const leaf = box('door-' + name, zoneId, center, leafSize, 'aTimber', true, 'wood');
    const pivot: V3 = [...center];
    pivot[1] -= height / 2;
    pivot[axis === 'x' ? 0 : 2] -= width / 2 - .015;
    const handlePosition: V3 = [...center];
    handlePosition[axis === 'x' ? 0 : 2] += width / 2 - .15;
    handlePosition[1] = center[1] - height / 2 + 1.02;
    const handle = box('pull-' + name, zoneId, handlePosition, axis === 'x' ? [.045, .21, .14] : [.14, .21, .045], 'bronze', false);
    for (const part of [leaf, handle]) {
      part.parent = id;
      part.role = 'FUNCTIONAL';
    }
    world.entities.push({
      id, zone: zoneId, kind: 'hinge', label: 'Pintu ' + name.replace(/[-_]/g, ' '),
      position: positionOf(center), pivot: positionOf(pivot), axis: 'y',
      angle: axis === 'x' ? Math.PI / 2 : -Math.PI / 2,
      pieces: [leaf.id, handle.id],
      detail: 'Pintu berengsel kayu dengan tarikan perunggu.',
    });
  };
  // Native axis-aligned details use the box transform and existing materials,
  // without creating separate entities or physics colliders for trim.
  const oriented = (axis: 'x' | 'z', run: number, y: number, normal: number): V3 =>
    axis === 'x' ? [run, y, normal] : [normal, y, run];
  const offset = (p: V3, axis: 'x' | 'z', run: number, y: number, normal: number): V3 => {
    const v = oriented(axis, run, y, normal);
    return [p[0] + v[0], p[1] + v[1], p[2] + v[2]];
  };
  const windowDetails: HomeKit['windowDetails'] = (name, zoneId, center, width, height, axis = 'x', outward = 1, wallDepth = .2, frameMaterial = 'aFrame', sillMaterial = 'aStone', mullions = 0) => {
    const rail = Math.min(.055, width / 6, height / 6);
    const depth = wallDepth + .024;
    const detail = (suffix: string, run: number, y: number, normal: number, w: number, h: number, d: number, material: string) =>
      box(name + '-' + suffix, zoneId, offset(center, axis, run, y, normal), oriented(axis, w, h, d), material);
    // The jamb linings span the cut-through depth instead of painting a flat facade.
    detail('reveal-left', -(width - rail) / 2, 0, 0, rail, height - 2 * rail, depth, frameMaterial);
    detail('reveal-right', (width - rail) / 2, 0, 0, rail, height - 2 * rail, depth, frameMaterial);
    detail('reveal-head', 0, (height - rail) / 2, 0, width, rail, depth, frameMaterial);
    detail('reveal-base', 0, -(height - rail) / 2, 0, width, rail, depth, frameMaterial);
    // Exterior drip sill projects beyond masonry while maintaining a stepped edge.
    detail('drip-sill', 0, -height / 2 - .022, outward * .055, width + .12, .044, wallDepth + .14, sillMaterial);
    const bars = Math.max(0, Math.min(4, Math.floor(mullions)));
    for (let i = 1; i <= bars; i++) {
      detail('frame-mullion-' + i, (i / (bars + 1) - .5) * (width - 2 * rail), 0, 0, rail, height - 2 * rail, Math.min(depth, .09), frameMaterial);
    }
  };
  const roofDrain: HomeKit['roofDrain'] = (name, zoneId, center, length, axis = 'x', outward = 1, bottomY = .18, material = 'aRoofEdge', pipeAt = 1) => {
    const detail = (suffix: string, run: number, y: number, normal: number, w: number, h: number, d: number) =>
      box(name + '-' + suffix, zoneId, offset(center, axis, run, y, outward * normal), oriented(axis, w, h, d), material);
    // Open-topped rectangular gutter: three non-overlapping continuous sections.
    detail('gutter-bed', 0, -.042, 0, length, .026, .14);
    detail('gutter-front', 0, .015, .057, length, .088, .026);
    detail('gutter-back', 0, .015, -.057, length, .088, .026);
    const end = pipeAt * Math.max(0, length / 2 - .13);
    // A short offset to the facade and a vertical rectangular conductor.
    const topY = center[1] - .17;
    if (topY <= bottomY + .12) return;
    detail('downpipe-inlet', end, -.10, -.015, .085, .09, .09);
    detail('downpipe-offset', end, -.155, -.115, .085, .085, .245);
    detail('downpipe', end, (topY + bottomY) / 2 - center[1], -.21, .085, topY - bottomY, .085);
    detail('downpipe-shoe', end, bottomY + .043 - center[1], -.10, .085, .086, .25);
  };
  return { box, zone, bind, stair, door, windowDetails, roofDrain };
}
