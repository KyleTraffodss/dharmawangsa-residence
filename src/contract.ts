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
export interface Pool { min: V3; max: V3; surface: number; exit: V3; id?: string; zone?: string; lampId?: string; pumpId?: string; }
export interface Stair { min: V3; max: V3; from: number; to: number; direction: 'x+'|'x-'|'z+'|'z-'; }
export interface World { pieces: Piece[]; entities: Entity[]; zones: Zone[]; stairs: Stair[]; pool?: Pool; pools?: Pool[]; spawn: V3; spawnYaw: number; palette: Record<string,MaterialSpec>; }
// Legacy single-pool fixtures remain valid; when supplied, pools is authoritative.
export const poolsOf = (world:World):Pool[] => world.pools ?? (world.pool ? [world.pool] : []);
export type Weather = 'clear'|'overcast'|'rain';
export type Quality = 'auto'|'low'|'medium'|'high'|'ultra';
/** Explicit optional overrides layered over the chosen preset. Missing fields inherit it. */
export interface GraphicsOverrides {
  enabled:boolean;
  renderScale?:number;
  adaptiveResolution?:boolean;
  fpsLimit?:0|30|45|60|90|120;
  viewDistance?:number;
  lodDistance?:'near'|'balanced'|'far'|'off';
  shadows?:'off'|'low'|'high';
  reflections?:boolean;
  textureQuality?:'low'|'full';
  antialias?:boolean;
}
export function sanitizeGraphics(value:unknown):GraphicsOverrides|undefined{
  if(!value||typeof value!=='object'||Array.isArray(value))return undefined;
  const v=value as Record<string,unknown>;
  const own=(k:string)=>Object.prototype.hasOwnProperty.call(v,k);
  if(!own('enabled')||typeof v.enabled!=='boolean')return undefined;
  const result:GraphicsOverrides={enabled:v.enabled};
  for(const k of ['adaptiveResolution','reflections','antialias'] as const){
    const x=v[k];if(own(k)&&typeof x==='boolean')result[k]=x;
  }
  if(own('renderScale')&&typeof v.renderScale==='number'&&Number.isFinite(v.renderScale))
    result.renderScale=Math.max(.5,Math.min(1.5,v.renderScale));
  if(own('viewDistance')&&typeof v.viewDistance==='number'&&Number.isFinite(v.viewDistance))
    result.viewDistance=Math.max(60,Math.min(220,v.viewDistance));
  if(own('fpsLimit')&&[0,30,45,60,90,120].includes(v.fpsLimit as number))result.fpsLimit=v.fpsLimit as GraphicsOverrides['fpsLimit'];
  if(own('lodDistance')&&['near','balanced','far','off'].includes(v.lodDistance as string))result.lodDistance=v.lodDistance as GraphicsOverrides['lodDistance'];
  if(own('shadows')&&['off','low','high'].includes(v.shadows as string))result.shadows=v.shadows as GraphicsOverrides['shadows'];
  if(own('textureQuality')&&['low','full'].includes(v.textureQuality as string))result.textureQuality=v.textureQuality as GraphicsOverrides['textureQuality'];
  return result;
}
/** Consumers resolve individual missing overrides against the currently active preset. */
export const activeGraphics=(settings:Settings):GraphicsOverrides|undefined=>settings.graphics?.enabled?settings.graphics:undefined;
export interface Settings { fov: number; sensitivity: number; invertY: boolean; reducedMotion: boolean; quality: Quality; graphics?: GraphicsOverrides; master: number; ambience: number; sfx: number; muted?: boolean; music?: boolean; textScale: number; reticle: boolean; touch: boolean; }
export const defaults:Settings = {fov:90,sensitivity:1,invertY:false,reducedMotion:true,quality:'auto',master:.65,ambience:.7,sfx:.8,muted:false,music:false,textScale:1,reticle:true,touch:false};
export interface Environment { hour: number; weather: Weather; running: boolean; }
export interface ObjectState { value:number; current:number; position?:V3; rotation?:V3; activity?:string; timer?:number; }
