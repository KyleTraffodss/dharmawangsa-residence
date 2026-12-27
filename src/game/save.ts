import { defaults, sanitizeGraphics, type Environment, type Settings, type V3 } from '../contract.ts';
import type { BodyPose, LiveState, SaveData } from './types.ts';
import { clamp } from './geometry.ts';

const MAX_BYTES=640000;
const DB='dharmawangsa-residence',TABLE='residence';
type Slot='main'|'backup'|'creative';
const belongs=(slot:Slot,data:SaveData|null)=>!!data&&(slot==='creative'?data.mode==='creative':(slot==='main'||slot==='backup')&&data.mode===undefined);
const key=(slot:Slot)=>DB+'.'+slot+'.v1';
const record=(a:unknown):a is Record<string,unknown>=>typeof a==='object'&&a!==null&&!Array.isArray(a);
const number=(v:unknown,a:number,b:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b;
const vector=(v:unknown,limit=128):v is V3=>Array.isArray(v)&&v.length===3&&v.every(n=>number(n,-limit,limit));
const token=(s:unknown):s is string=>typeof s==='string'&&s.length<=160&&s.length>0&&!['__proto__','constructor','prototype'].includes(s)&&!/[\u0000-\u001f<>]/.test(s);

function pose(v:unknown):BodyPose|null{
  if(!record(v)||!vector(v.position)||!number(v.yaw,-1000,1000)||!number(v.pitch,-1.58,1.58))return null;
  return {position:[...v.position],yaw:v.yaw,pitch:v.pitch};
}
export function sanitizeSettings(value:unknown):Settings{
  const settings={...defaults};
  // Optional audio preferences must not be injected into legacy v1 data.
  delete settings.muted;delete settings.music;
  if(!record(value))return settings;
  for(const [k,base] of Object.entries(defaults)){
    const v=value[k];
    if(typeof base==='boolean'&&typeof v==='boolean')Object.assign(settings,{[k]:v});
    if(typeof base==='number'&&typeof v==='number'&&Number.isFinite(v)){
      const [min,max]=k==='fov'?[70,110]:k==='sensitivity'?[.05,5]:k==='textScale'?[.75,2]:[0,1];
      Object.assign(settings,{[k]:clamp(v,min,max)});
    }
  }
  if(typeof value.quality==='string'&&['auto','low','medium','high','ultra'].includes(value.quality))settings.quality=value.quality as Settings['quality'];
  const graphics=sanitizeGraphics(value.graphics);
  if(graphics!==undefined)settings.graphics=graphics;
  return settings;
}
function environment(v:unknown):Environment|null{
  if(!record(v)||!number(v.hour,0,24)||typeof v.running!=='boolean'||!['clear','overcast','rain'].includes(v.weather as string))return null;
  return {hour:v.hour%24,weather:v.weather as Environment['weather'],running:v.running};
}
function state(v:unknown):LiveState|null{
  if(!record(v)||!number(v.value,0,1)||!number(v.current,0,1))return null;
  const s:LiveState={value:v.value,current:v.current};
  for(const [k,lo,hi] of [
    ['timer',0,86400],['fill',0,1],['level',0,1],['temperature',0,400],
    ['channel',0,64],['updated',0,1e14]
  ] as const){
    if(v[k]===undefined)continue;
    const n=v[k];if(!number(n,lo,hi))return null;s[k]=n;
  }
  if(v.tint!==undefined){if(!number(v.tint,0,3)||!Number.isInteger(v.tint))return null;s.tint=v.tint;}
  if(v.finished!==undefined){if(typeof v.finished!=='boolean')return null;s.finished=v.finished;}
  for(const k of ['activity','attachedTo','cookingOn'] as const){
    const val=v[k];if(val!==undefined){if(!token(val))return null;s[k]=val;}
  }
  for(const k of ['position','rotation','velocity'] as const){
    const val=v[k];if(val!==undefined){if(!vector(val,k==='position'?128:k==='velocity'?25:1000))return null;s[k]=[...val];}
  }
  return s;
}
/** Parse into fresh, allowlisted objects; never assign an uploaded object into the game. */
export function parseSave(value:unknown):SaveData|null{
  if(!record(value)||value.version!==1||!number(value.savedAt,0,1e14)||!record(value.settings)||!record(value.objects))return null;
  if(value.mode!==undefined&&value.mode!=='creative')return null;
  const player=pose(value.player),env=environment(value.environment);
  if(!player||!env)return null;
  const entries=Object.entries(value.objects);
  if(entries.length>2500)return null;
  const objects:Record<string,LiveState>=Object.create(null);
  for(const [k,v] of entries){
    const clean=state(v);if(!token(k)||!clean)return null;
    objects[k]=clean;
  }
  const data:SaveData={version:1,savedAt:value.savedAt,settings:sanitizeSettings(value.settings),player,environment:env,objects};
  if(value.mode==='creative')data.mode='creative';
  else if(Object.values(objects).some(s=>s.tint!==undefined))return null;
  for(const k of ['held','resting'] as const){
    const id=value[k];if(id!==undefined){if(!token(id)||!objects[id])return null;data[k]=id;}
  }
  if(value.returnTo!==undefined){const p=pose(value.returnTo);if(!p)return null;data.returnTo=p;}
  if(value.carryDistance!==undefined){if(!number(value.carryDistance,.2,2.5))return null;data.carryDistance=value.carryDistance;}
  if(value.posture!==undefined){
    if(!data.resting||value.posture!=='seated'&&value.posture!=='lying')return null;
    data.posture=value.posture;
  }
  if(data.resting&&(!data.returnTo||data.held)||!data.resting&&data.returnTo)return null;
  if(value.parkedVehicles!==undefined){
    if(data.mode==='creative'||!Array.isArray(value.parkedVehicles)||value.parkedVehicles.length>3)return null;
    const ids=new Set<string>();data.parkedVehicles=[];
    for(const p of value.parkedVehicles){
      if(!record(p)||typeof p.id!=='string'||!['estate.car','estate.motor','estate.hero-car'].includes(p.id)||ids.has(p.id)||!vector(p.position)||!number(p.yaw,-Math.PI,Math.PI))return null;
      ids.add(p.id);data.parkedVehicles.push({id:p.id,position:[...p.position],yaw:p.yaw});
    }
  }
  return data;
}

/** Local only. Separate explicit backup slot, no network or permissions required. */
export class SaveStore {
  backend:'indexeddb'|'localStorage'|'none'='none';
  private database?:Promise<IDBDatabase|null>;
  /** Distinguish an empty slot from corrupt data so an editor cannot silently
   * replace a layout the player may still want to recover. */
  readonly unreadable=new Set<Slot>();
  private open():Promise<IDBDatabase|null>{
    if(this.database)return this.database;
    this.database=new Promise(resolve=>{
      let expired=false;
      const finish=(result:IDBDatabase|null)=>{
        if(expired){result?.close();return;}
        expired=true;clearTimeout(timeout);resolve(result);
      };
      const timeout=setTimeout(()=>finish(null),1700);
      try{
        const req=globalThis.indexedDB.open(DB,1);
        req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(TABLE))req.result.createObjectStore(TABLE);};
        req.onerror=req.onblocked=()=>finish(null);
        req.onsuccess=()=>{
          req.result.onversionchange=()=>{req.result.close();this.database=undefined;};
          finish(req.result);
        };
      }catch{finish(null);}
    });
    return this.database;
  }
  private async tx(slot:Slot,mode:'read'|'write'|'delete',payload?:string):Promise<string|boolean|null>{
    const db=await this.open();
    if(!db)return null;
    return new Promise(resolve=>{
      try{
        const tx=db.transaction(TABLE,mode==='read'?'readonly':'readwrite');
        const table=tx.objectStore(TABLE);
        const req=mode==='read'?table.get(slot):mode==='write'?table.put(payload,slot):table.delete(slot);
        tx.onerror=tx.onabort=()=>resolve(null);
        tx.oncomplete=()=>resolve(mode==='read'?(typeof req.result==='string'?req.result:null):true);
      }catch{resolve(null);}
    });
  }
  export(snapshot:SaveData){
    const data=parseSave(snapshot);
    if(!data)throw new TypeError('Simpanan tidak valid.');
    const text=JSON.stringify(data);
    if(new TextEncoder().encode(text).byteLength>MAX_BYTES)throw new RangeError('Simpanan terlalu besar.');
    return text;
  }
  import(text:string):SaveData|null{
    if(typeof text!=='string'||text.length>MAX_BYTES||new TextEncoder().encode(text).byteLength>MAX_BYTES)return null;
    try{return parseSave(JSON.parse(text));}catch{return null;}
  }
  async read(slot:Slot='main'):Promise<SaveData|null>{
    const raw=await this.tx(slot,'read'),candidate=typeof raw==='string'?this.import(raw):null;
    const idb=belongs(slot,candidate)?candidate:null;
    let local:string|null=null;
    try{local=globalThis.localStorage.getItem(key(slot));}catch{/* storage denied */}
    const fallback=local!==null?this.import(local):null;
    this.unreadable.delete(slot);
    if(fallback&&belongs(slot,fallback)&&(!idb||fallback.savedAt>idb.savedAt)){this.backend='localStorage';return fallback;}
    if(!idb&&(typeof raw==='string'||local!==null))this.unreadable.add(slot);
    if(idb)this.backend='indexeddb';
    return idb;
  }
  async write(snapshot:SaveData,slot:Slot='main'):Promise<boolean>{
    if(!belongs(slot,snapshot))return false;
    let text:string;
    try{text=this.export(snapshot);}catch{return false;}
    if(await this.tx(slot,'write',text)){
      this.backend='indexeddb';this.unreadable.delete(slot);
      try{globalThis.localStorage.removeItem(key(slot));}catch{/* optional compatibility store */}
      return true;
    }
    try{globalThis.localStorage.setItem(key(slot),text);this.backend='localStorage';this.unreadable.delete(slot);return true;}catch{return false;}
  }
  readBackup(){return this.read('backup');}
  writeBackup(snapshot:SaveData){return this.write(snapshot,'backup');}
  async clear(slot:Slot='main'){
    const success=await this.tx(slot,'delete');
    try{globalThis.localStorage.removeItem(key(slot));return !!success||this.backend==='localStorage';}
    catch{return !!success;}
  }
  async close(){const db=await this.database;db?.close();this.database=undefined;}
}
