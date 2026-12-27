import type { Settings, V3 } from '../contract.ts';
import type { makeGame } from './index.ts';
import { RADIUS, STEP } from './scene.ts';

type Game = ReturnType<typeof makeGame>;

/** Read-only, on-demand diagnostics for an isolated DEV route run. No game object escapes. */
export function estateSnapshot(
  game: Game | undefined, mode: string, settings: Settings,
  pointerLocked: boolean, frameMs: number, keys: ReadonlySet<string>,
) {
  const common = { ready: !!game && !['loading','error'].includes(mode), mode,
    quality: settings.quality, pointerLocked, frameMs, keys: [...keys] };
  if (!game) return { ...common, position: null, yaw: null, pitch: null, zone: null, vehicle: null, vehicles: [], trafficActors: [], trafficCount: 0, movingTrafficCount: 0 };
  const { player, walker, scene } = game;
  const position: V3 = [...player.position];
  const support = scene.support(position);
  const ext = scene.world.zones.filter(z => z.id.startsWith('EXT_'));
  const bounds = ext.length ? {
    minX: Math.min(...ext.map(z => z.min[0])) + RADIUS,
    maxX: Math.max(...ext.map(z => z.max[0])) - RADIUS,
    minZ: Math.min(...ext.map(z => z.min[2])) + RADIUS,
    maxZ: Math.max(...ext.map(z => z.max[2])) - RADIUS,
  } : null;
  // Probe nearby cardinal directions without mutating physics. This reports
  // candidate constraints, not a retrospective claim about an earlier tick.
  const probes = ([[.25,0],[-.25,0],[0,.25],[0,-.25]] as const).map(([dx,dz]) => {
    const trial: V3 = [position[0] + dx, position[1], position[2] + dz];
    const y = scene.support(trial).y;
    if (player.grounded && Math.abs(y-position[1]) <= STEP+.005) trial[1] = y;
    const obstacle = scene.blocked(trial, walker.height);
    return { dx, dz, supportY:y, obstacleId:obstacle?.piece.id ?? null,
      outsideBounds: !!bounds && (trial[0]<bounds.minX || trial[0]>bounds.maxX || trial[2]<bounds.minZ || trial[2]>bounds.maxZ) };
  });
  const vehicles = Object.freeze(game.vehicles.map(v=>Object.freeze({
    ...v, position:Object.freeze([...v.position]),
    traffic:v.traffic?Object.freeze({...v.traffic}):undefined,
  })));
  const trafficActors = Object.freeze(vehicles.filter(v=>v.driver==='ai'));
  const playerVehicle = game.vehicle;
  return { ...common, position, yaw:player.yaw, pitch:player.pitch,
    zone:game.zone?.id ?? null, zoneLabel:game.zone?.label ?? null,
    velocity:[...walker.velocity], grounded:player.grounded, posture:player.mode,
    supportY:support.y, supportId:support.piece?.id ?? null,
    obstacleId:scene.blocked(position,walker.height)?.piece.id ?? null,
    bounds, probes, cameraYaw:game.cameraYaw, cameraPitch:game.cameraPitch,
    vehicle:playerVehicle?vehicles.find(v=>v.id===playerVehicle.id)??null:null,
    vehicles, trafficActors, trafficCount:trafficActors.length,
    movingTrafficCount:trafficActors.filter(v=>Math.abs(v.speed)>.1).length };
}
