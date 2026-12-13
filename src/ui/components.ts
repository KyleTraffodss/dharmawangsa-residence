import type { Weather } from '../contract';
export const skies:Record<Weather,string>={clear:'Cerah',overcast:'Mendung',rain:'Hujan'};
export function clock(hour:number){
  const n=((Math.floor(hour*60)%1440)+1440)%1440;
  return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
}
export function el<K extends keyof HTMLElementTagNameMap>(tag:K,style='',label=''){
  const node=document.createElement(tag);
  if(style) node.className=style;
  if(label) node.textContent=label;
  return node;
}
const glyphs={
  furnish:'M5 13V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7M5 11H4a2 2 0 0 0-2 2v5h20v-5a2 2 0 0 0-2-2h-1v3H5zM5 18v3m14-3v3',
  go:'M4 12h16m-6-6 6 6-6 6',
  pause:'M8 5v14M16 5v14',
  close:'M5 5l14 14M19 5 5 19',
  settings:'M3 7h3m4 0h11M6 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M3 17h11m4 0h3M14 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  keys:'M2 5h20v14H2zM6 9h.5m3.5 0h.5m3.5 0h.5m3.5 0h.5M6 12h.5m3.5 0h.5m3.5 0h.5m3.5 0h.5M8 15h8',
  book:'M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14',
  sky:'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19',
  moon:'M20.5 15A9 9 0 0 1 9 3.5 9 9 0 1 0 20.5 15z',
  rain:'M4.5 14a4 4 0 0 1 1-8 6 6 0 0 1 11.5 1 4 4 0 1 1 2 7M9 13l-2 5m6-3-2 6m6-8-2 5',
  overcast:'M6 18a5 5 0 0 1 0-10 6 6 0 0 1 11.5 1 4.5 4.5 0 0 1 0 9z',
  map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zm6-2v16m6 2V5',
  saves:'M5 3h14v18l-7-5-7 5z',
  photo:'M2 7h5l2-3h6l2 3h5v13H2zM8 13a4 4 0 1 0 8 0 4 4 0 0 0-8 0',
  reset:'M4 11a8 8 0 1 1 2 7M4 5v6h6',
  door:'M3 21h18M5 21V4h12v17M13 4v17M9 13h.4',
  up:'M12 20V4m-6 6 6-6 6 6',
  down:'M12 4v16m-6-6 6 6 6-6',
  turn:'M6 6a8 8 0 1 1-1 10M6 2v4h4',
  steps:'M4 20h4v-5h4v-5h4V5h4',
  run:'M4 6l6 6-6 6m9-12 6 6-6 6',
  plus:'M5 12h14m-7-7v14',
  focus:'M3 10V4h6m6 0h6v6m0 4v6h-6m-6 0H3v-6m6-2a3 3 0 1 0 6 0 3 3 0 1 0-6 0'
};
export type Glyph=keyof typeof glyphs;
export function glyph(name:Glyph){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',glyphs[name]);svg.append(path);svg.setAttribute('class','d-icon');
  return svg;
}
/** A line drawing of the façade: hipped roofs, fins, door, flat carport. */
export function elevation(){
  const svg=glyph('door'); svg.setAttribute('viewBox','0 0 126 38');svg.setAttribute('class','d-elevation');
  svg.firstElementChild!.setAttribute('d','M1 10 14 2h21l13 8H1m8 0v24m31-24v12M5 22h40m-32-9v6m4-6v6m4-6v6m4-6v6m4-6v6m4-6v6M16 34v-9h16v9m-8-9v9M39 4h37m-29 5h22M65 10l14-8h19l13 8H65m7 0v11m33-11v10M77 17h22m-14-7v7m7-7v7M47 34V14h18v20m-11 0V23h6v11M66 21h58m-49 0v13m42-13v13M2 34h121');
  return svg;
}
export function button(label:string,run:()=>void,style='d-row',icon?:Glyph,iconOnly=false){
  const b=el('button',style);b.type='button';
  if(icon)b.append(glyph(icon));
  if(!iconOnly)b.append(el('span','',label));
  else {b.setAttribute('aria-label',label);b.title=label;}
  b.onclick=()=>run();return b;
}
export const actionId=(v:string|{id:string})=>typeof v==='string'?v:v.id;
export const actionName=(v:string|{label:string})=>typeof v==='string'?v:v.label;
export const formatKey=(s:string)=>s.replace(/^Key|^Digit/,'').replace('ShiftLeft','Shift').replace('Space','Spasi');
