import type { Environment, Settings, V3, Zone } from '../contract';
export type Verb = string | {id:string;label:string};
export interface UIView {
  mode:'loading'|'error'|'title'|'play'|'pause'|'photo';
  settings:Settings;
  environment:Environment;
  message?:string;
  captureBusy?:boolean;
  phase?:string;
  hasSave?:boolean;
  creativeRecovery?:boolean;
  creative?:{editing?:string;reason:string;valid:boolean;angle:number;finish:string;canUndo:boolean;canRedo:boolean};
  zone?:string;
  zones?:Zone[];
  position?:V3;
  yaw?:number;
  target?:{label:string;actions:Verb[];index?:number;detail?:string};
  held?:string;
  posture?:string;
  driving?:{kind:'car'|'motor';speedKmh:number;reversing:boolean};
  touch?:boolean;
  locked?:boolean;
  help?:boolean;
  panel?:'map'|'controls'|'settings';
  fallback?:string;
}
export interface UICallbacks {
  start:(resume:boolean)=>void;
  creative?:(enable:boolean)=>void;
  resetCreative?:()=>void;
  pause:()=>void;
  resume:()=>void;
  settings:(s:Settings)=>void;
  environment:(e:Environment)=>void;
  act:(verb?:string)=>void;
  move:(x:number,forward:number)=>void;
  look:(dx:number,dy:number)=>void;
  key:(code:string,down:boolean)=>void;
  save?:()=>void;
  load?:()=>void;
  reset?:()=>void;
  title?:()=>void;
  photo?:()=>void;
  capture?:()=>void;
  exportSave?:()=>void;
  importSave?:(file:File)=>void;
  retry?:()=>void;
  dismissHelp?:()=>void;
  uiSound?:()=>void;
}
export interface AmbientEmitter {id:string; sound:string; position:V3; zone?:string; level?:number}
import type { VehicleState } from '../game/types';
export interface SoundScene {
  pools?:readonly {position:V3;pump:boolean}[];
  vehicles?:readonly VehicleState[];
  playerVehicle?:string;
  settings:Settings;
  environment:Environment;
  position:V3;
  yaw:number;
  zone:string;
  underwater?:boolean;
  openings?:number;
  emitters?:AmbientEmitter[];
}
