import type { ObjectState, V3, Settings, Environment } from '../contract.ts';

export type InputFrame = {
  /** Normalized axes; forward points toward -Z when yaw is zero. */
  forward?:number; right?:number; run?:boolean; jump?:boolean; crouch?:boolean;
  /** Relative pointer movement (CSS px), not a rate. */
  lookX?:number; lookY?:number;
};

export type Action = { id:string; label:string };
export type ActionResult = {
  ok:boolean; message:string; verb:string; id?:string; sound?:string; position?:V3;
};
export type LiveState = ObjectState & {
  tint?:number; level?:number; channel?:number; fill?:number; temperature?:number;
  finished?:boolean; updated?:number; attachedTo?:string; cookingOn?:string; velocity?:V3;
};
export type BodyMode = 'walk'|'sprint'|'crouch'|'jump'|'fall'|'seated'|'lying'|'swim';
export type Player = {
  position:V3; yaw:number; pitch:number; mode:BodyMode; grounded:boolean; underwater:boolean;
};
export type BodyPose = { position:V3; yaw:number; pitch:number };
export type SaveData = {
  version:1; mode?:'creative'; savedAt:number; settings:Settings; player:BodyPose; environment:Environment;
  objects:Record<string,LiveState>; held?:string; resting?:string;
  returnTo?:BodyPose; carryDistance?:number; posture?:'lying'|'seated';
  parkedVehicles?:{id:string;position:V3;yaw:number}[];
};
export type EventSink = (result:ActionResult)=>void;

/** Movable estate vehicles. Positions are ground-level SI metres; yaw zero faces -Z. */
export type VehicleKind='car'|'motor';
export type VehicleState={
  id:string; kind:VehicleKind; position:V3; yaw:number; speed:number;
  steering:number; wheelRotation:number; suspension:number; occupied:boolean;
  driver?:'ai'; traffic?:{route:string;waypoint:number};
  doors?:{driver:number;guest:number;tailgate:number}; headlights?:boolean; engineOn?:boolean; passenger?:boolean;
};