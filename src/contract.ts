export type V3 = [number, number, number];
export type MaterialId = string;
export interface MaterialSpec { color: string; roughness?: number; metalness?: number; opacity?: number; emissive?: string; texture?: string; repeat?: [number,number]; }
export interface Piece {
  id: string;
  zone: string;
  /** World anchor in SI meters, +Y up, front +Z. Vertices are local to position. */
  position: V3;
  size: V3;
  shape?: 'box'|'bevel'|'cylinder'|'sphere'|'cone'|'mesh';
  rotation?: V3;
  material: MaterialId;
  collider?: boolean;
  smooth?: boolean;
  lod?:{vertices:V3[];faces:number[][]};
  role?: 'STATIC_STRUCTURE'|'INSPECT'|'FUNCTIONAL';
  surface?: string;
  vertices?: V3[];
  faces?: number[][];
  parent?: string;
}
export type Kind = 'hinge'|'slider'|'seat'|'lie'|'carry'|'inspect'|'light'|'appliance'|'water'|'dimmer'|'screen'|'curtain'|'pool'|'garden'|'vehicle';
export interface Entity {
  id: string; zone: string; kind: Kind; label: string; position: V3; family?: string;
  /** IDs from Piece entities or a parent group id. Center reference can be overridden by pivot. */
  pieces?: string[]; pivot?: V3; travel?: V3; angle?: number; axis?: 'x'|'y'|'z';
  anchor?: V3; exit?: V3; initial?: number; actions?: string[]; detail?: string; effect?: string; volume?: number; range?: number;
}
export interface Zone { id: string; label: string; min: V3; max: V3; anchor: V3; floor: number; }
export interface Pool { min: V3; max: V3; surface: number; exit: V3; }
export interface Stair { min: V3; max: V3; from: number; to: number; direction: 'x+'|'x-'|'z+'|'z-'; }
export interface World { pieces: Piece[]; entities: Entity[]; zones: Zone[]; stairs: Stair[]; pool?: Pool; spawn: V3; spawnYaw: number; palette: Record<string,MaterialSpec>; }
export type Weather = 'clear'|'overcast'|'rain';
export type Quality = 'auto'|'low'|'medium'|'high'|'ultra';
export interface Settings { fov: number; sensitivity: number; invertY: boolean; reducedMotion: boolean; quality: Quality; master: number; ambience: number; sfx: number; textScale: number; reticle: boolean; touch: boolean; }
export const defaults:Settings = {fov:90,sensitivity:1,invertY:false,reducedMotion:true,quality:'auto',master:.65,ambience:.7,sfx:.8,textScale:1,reticle:true,touch:false};
export interface Environment { hour: number; weather: Weather; running: boolean; }
export interface ObjectState { value:number; current:number; position?:V3; rotation?:V3; activity?:string; timer?:number; }
