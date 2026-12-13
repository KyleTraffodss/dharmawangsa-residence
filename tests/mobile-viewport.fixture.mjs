// Real HUD / view code bundled in memory. No service, browser or app changes.
// esbuild and postcss ship in the locked Vite dependency tree.
import {buildSync} from 'esbuild';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {defaults} from '../src/contract.ts';
import {Walker} from '../src/game/player.ts';

export const root=fileURLToPath(new URL('../',import.meta.url));
export const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const load=createRequire(import.meta.url);
export function moduleFor(entry,env={},substitutes={}){
  const code=buildSync({
    absWorkingDir:root,entryPoints:[entry],write:false,bundle:true,
    format:'cjs',platform:'node',packages:'external',external:['./art/visuals.ts']
  }).outputFiles[0].text;
  const module={exports:{}};
  runInNewContext(code,{module,require:id=>substitutes[id]??load(id),...env},{filename:entry});
  return module.exports;
}

export const world={spawn:[0,0,0],spawnYaw:0,entities:[],zones:[],pieces:[],stairs:[],palette:{}};
export const settings={...defaults,touch:true};
export const environment={hour:12,weather:'clear',running:false};
// Same handset before and after browser controls collapse, then orientation
// and height changes in both directions, a narrow handset and a tablet.
export const hosts=[[393,744],[393,779],[393,852],[852,393],[852,327],[852,393],[393,852],[393,744],[320,568],[1024,768],[412,915]];

export function mountTouch(window,rootNode){
  const {makeHUD}=moduleFor('src/ui/hud.ts',{window,document:window.document});
  const walker=new Walker({world},()=>{});
  const deltas=[],moves=[],keys=[];
  const callbacks={
    look(dx,dy){deltas.push([dx,dy]);walker.look(dx,dy,settings);},
    move(x,f){moves.push([x,f]);},key(code,on){keys.push([code,on]);},pause(){}
  };
  const hud=makeHUD(rootNode,callbacks,k=>k);
  const paint=mode=>hud.update({mode,settings,environment,touch:true,help:false});
  paint('play');
  const get=name=>rootNode.querySelector('.d-'+name);
  const stick=get('stick'),look=get('look'),pad=get('pad');
  stick.getBoundingClientRect=()=>({left:20,top:620,width:100,height:100});
  const captures=[];
  for(const node of [stick,look,pad])node.setPointerCapture=id=>captures.push([node,id]);
  function pointer(node,type,id,x=0,y=0){
    const event=Object.assign(new window.Event(type,{cancelable:true,bubbles:true}),{
      pointerType:'touch',button:type==='pointermove'?-1:0,pointerId:id,clientX:x,clientY:y
    });
    node.dispatchEvent(event);
    return event;
  }
  return {look,stick,pad,pointer,paint,captures,walker,deltas,moves,keys,dispose:hud.dispose};
}
