import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';

const root = process.cwd();
const args = process.argv.slice(2);
const tag = new Date().toISOString().replace(/[:.]/g, '-');
const output = path.resolve(root, args[0] ?? 'vault/sessions/estate-route-' + tag);
if (!output.startsWith(root + path.sep)) throw Error('Use an output folder inside the project');
const chrome = process.env.QA_BROWSER ?? [
  path.join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe'),
  path.join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Google/Chrome/Application/chrome.exe'),
  path.join(process.env.LOCALAPPDATA ?? '', 'Google/Chrome/Application/chrome.exe'),
  path.join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'),
].find(existsSync);
if (!chrome || !existsSync(chrome)) throw Error('Chrome/Edge executable missing; set QA_BROWSER');
if (!existsSync(path.join(root, 'node_modules/vite/bin/vite.js'))) throw Error('Run project dependency install first');
if (typeof WebSocket !== 'function') throw Error('Node native WebSocket required');
mkdirSync(output, { recursive: true });
const profile = mkdtempSync(path.join(os.tmpdir(), 'dharma-estate-qa-'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const start = Date.now();
const deadline = start + 360000;
const report = { start: new Date(start).toISOString(), browser: chrome, viewport: [1267,627], mode: 'Vite DEV opt-in QA; real visible browser', quality: 'low', route: [], screenshots: [], errors: [] };
let server, browser, cdp;
const check = () => { if (Date.now() > deadline) throw Error('Overall deadline exceeded'); };
const until = async (probe, label, ms=30000) => { const end = Date.now()+ms; while(Date.now()<end){check(); try {const v=await probe(); if(v)return v;} catch{} await sleep(250);} throw Error('Timeout: '+label); };
const freePort = () => new Promise((ok, fail) => { const sock=net.createServer();sock.once('error',fail);sock.listen(0,'127.0.0.1',()=>{const p=sock.address().port;sock.close(()=>ok(p));}); });
const spawnOwned = (exe,a) => {const p=spawn(exe,a,{cwd:root,stdio:'ignore',windowsHide:false});p.on('error',e=>report.errors.push(String(e)));return p;};
async function connect(url) {
  const ws=new WebSocket(url); await new Promise((ok,no)=>{const tm=setTimeout(()=>no(Error('CDP open timeout')),8000); ws.addEventListener('open',()=>{clearTimeout(tm);ok();},{once:true});ws.addEventListener('error',()=>{clearTimeout(tm);no(Error('CDP websocket error'));},{once:true});});
  let seq=0;const pend=new Map();
  ws.addEventListener('message',ev=>{const m=JSON.parse(String(ev.data));const p=pend.get(m.id);if(p){pend.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}});
  return {ws,send(method,params={},timeout=10000){return new Promise((resolve,reject)=>{const id=++seq;const timer=setTimeout(()=>{pend.delete(id);reject(Error('CDP timeout: '+method));},timeout);pend.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));});}};
}
async function evaluate(expression){const r=await cdp.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text+' '+(r.exceptionDetails.exception?.description??''));return r.result.value;}
const snap=()=>evaluate('globalThis.__ESTATE_QA__?.snapshot() ?? null');
const key=async(k,down)=>{const letter=k.toUpperCase();await cdp.send('Input.dispatchKeyEvent',{type:down?'rawKeyDown':'keyUp',key:k,code:'Key'+letter,windowsVirtualKeyCode:letter.charCodeAt(0),nativeVirtualKeyCode:letter.charCodeAt(0)});};
async function press(k,ms){await key(k,true);try{await sleep(ms);}finally{await key(k,false);}}
async function click(x,y){await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});await cdp.send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});await cdp.send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});}
async function screenshot(name){const png=await cdp.send('Page.captureScreenshot',{format:'png',fromSurface:true});const dest=path.join(output,name+'.png');writeFileSync(dest,Buffer.from(png.data,'base64'));report.screenshots.push({name,bytes:statSync(dest).size});}
async function sampleStart(){await evaluate('(()=>{const a=[];window.__runnerFrames=a;let prev=performance.now(), pos=window.__ESTATE_QA__.snapshot().position;const loop=t=>{if(window.__runnerFrames!==a)return;const p=window.__ESTATE_QA__.snapshot().position;a.push({dt:t-prev,move:Math.hypot(p[0]-pos[0],p[2]-pos[2])});prev=t;pos=p;requestAnimationFrame(loop)};requestAnimationFrame(loop);return true})()');}
async function sampleEnd(){const rows=await evaluate('(()=>{const a=window.__runnerFrames??[];window.__runnerFrames=null;return a})()'); const valid=rows.filter(x=>x.dt>0&&Number.isFinite(x.dt)); const stats=a=>{const d=a.map(x=>x.dt).sort((a,b)=>a-b);const dt=d.reduce((s,x)=>s+x,0);return {frames:d.length,ms:dt,fps:dt?1000*d.length/dt:null,medianMs:d.length?d[Math.floor(d.length*.5)]:null,p95Ms:d.length?d[Math.floor(d.length*.95)]:null};}; return {all:stats(valid),moving:stats(valid.filter(x=>x.move>.003))};}
const waypoints=[
 ['west-road',45.5,19],['west-turn',45.5,22.4],['north-west',45.5,-28.5],['north-east',102.5,-28.5],['east-road',102.5,22.4],['gate',113,22.4,['EXT_ESTATE_GATE','EXT_ESTATE_ROAD_GATE']],['east-return',102.5,22.4],['north-east-return',102.5,-28.5],['north-west-return',45.5,-28.5],['west-plot-turn',45.5,-15.5],['plot-01',58.985,-14.392,['EXT_ESTATE_PLOT_01']]
];
async function reach([name,x,z,zone]) {
 const record={name,target:[x,z],expectedZone:zone??null,attempts:[],first:await snap()}; report.route.push(record);
 const end=Date.now()+60000;let noAdvance=0;await sampleStart();
 try{
 while(Date.now()<end){check();const s=await snap();if(!s?.position?.every(Number.isFinite)||!Number.isFinite(s.yaw))throw Error('Missing position or yaw');
   const dx=x-s.position[0],dz=z-s.position[2],d=Math.hypot(dx,dz);
   if(d<1.2){record.reached=true;break;}
   if(s.mode!=='play')throw Error('Game stopped playing: '+s.mode);
   const yaw=s.yaw;const f=-Math.sin(yaw)*dx-Math.cos(yaw)*dz,r=Math.cos(yaw)*dx-Math.sin(yaw)*dz;
   const k=Math.abs(f)>Math.abs(r)?(f>0?'w':'s'):(r>0?'d':'a');
   await press(k,Math.min(900,Math.max(100,d*150)));
   const next=await snap();const moved=Math.hypot(next.position[0]-s.position[0],next.position[2]-s.position[2]);const remaining=Math.hypot(x-next.position[0],z-next.position[2]);
   record.attempts.push({key:k,position:next.position,yaw:next.yaw,zone:next.zone,zoneLabel:next.zoneLabel,obstacleId:next.obstacleId??null,supportY:next.supportY??null,moved,remaining});
   noAdvance=remaining<d-.03?0:noAdvance+1;if(noAdvance>=5){record.reason='No route progress for five input pulses';break;}
 }
 }finally{record.frameSamples=await sampleEnd();record.last=await snap();record.zoneMatch=!zone||[].concat(zone).includes(record.last?.zone);record.ok=Boolean(record.reached&&record.zoneMatch);await screenshot(name+'-'+(record.ok?'reached':'unreached')+'-'+String(record.last?.zone??'unknown').replace(/[^a-zA-Z0-9_-]/g,'_'));}
 if(!record.ok)throw Error('Route failed at '+name+': '+(record.reason??'target/zone not confirmed'));
}
try {
 const port=await freePort();const origin='http://127.0.0.1:'+port;server=spawnOwned(process.execPath,[path.join(root,'node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port',String(port),'--strictPort']);
 await until(async()=>{const r=await fetch(origin,{signal:AbortSignal.timeout(2000)});return r.ok;},'local Vite');
 browser=spawnOwned(chrome,['--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--window-size=1267,627','--disable-background-timer-throttling','--disable-renderer-backgrounding','about:blank']);
 const debugFile=path.join(profile,'DevToolsActivePort');const debugPort=await until(()=>existsSync(debugFile)&&Number(readFileSync(debugFile,'utf8').split(/\r?\n/)[0]),'DevTools port');
 const page=await until(async()=>(await (await fetch('http://127.0.0.1:'+debugPort+'/json/list',{signal:AbortSignal.timeout(2000)})).json()).find(t=>t.type==='page'&&t.webSocketDebuggerUrl),'CDP page');
 cdp=await connect(page.webSocketDebuggerUrl);
 await cdp.send('Page.enable');await cdp.send('Runtime.enable');await cdp.send('Emulation.setDeviceMetricsOverride',{width:1267,height:627,deviceScaleFactor:1,mobile:false});
 await cdp.send('Page.addScriptToEvaluateOnNewDocument',{source:"try{localStorage.setItem('dharmawangsa.settings.v1',JSON.stringify({quality:'low'}))}catch{}"});
 await cdp.send('Page.navigate',{url:origin+'/?qa=estate'});await cdp.send('Page.bringToFront');
 const button=await until(()=>evaluate("(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Mulai bermain');if(!b)return null;const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()"),'Mulai bermain',60000);
 await click(button.x,button.y);
 await until(async()=>{const s=await snap();return s?.ready&&s.mode==='play'&&s.quality==='low';},'ready Low play',40000);
 report.initial=await snap();
 report.graphics=await evaluate("(()=>{const c=document.querySelector('canvas');const gl=c?.getContext('webgl2');const e=gl?.getExtension('WEBGL_debug_renderer_info');return {canvas:c?[c.width,c.height]:null,renderer:e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):null,vendor:e?gl.getParameter(e.UNMASKED_VENDOR_WEBGL):null,focused:document.hasFocus(),visible:document.visibilityState};})()");
 await sleep(1500);await sampleStart();await sleep(12000);report.staticSpawn=await sampleEnd();await screenshot('spawn');
 for(const point of waypoints)await reach(point);
 report.routeVerified=true;
 report.diagnosticAtLeast30Fps=report.staticSpawn.all.fps>=30&&report.route.every(r=>r.frameSamples.moving.frames>0&&r.frameSamples.moving.fps>=30); report.performanceGate="NOT EVALUATED: instrumented DEV is not comparable to production";
 process.exitCode=0;
} catch(e){report.errors.push(String(e?.stack??e));report.routeVerified=false;process.exitCode=1;}
finally{
 if(cdp){for(const k of ['w','a','s','d','q','r'])try{await key(k,false)}catch{};try{await cdp.send('Browser.close',{},2000)}catch{};cdp.ws.close();}
 for(const p of [browser,server])if(p&&!p.killed&&p.exitCode===null)try{p.kill();}catch{}
 await sleep(500);if(path.dirname(profile)===os.tmpdir()&&path.basename(profile).startsWith('dharma-estate-qa-'))try{rmSync(profile,{recursive:true,force:true});}catch(e){report.errors.push('Owned profile cleanup: '+String(e));}
 report.finished=new Date().toISOString();report.exitCode=process.exitCode??0;writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}
