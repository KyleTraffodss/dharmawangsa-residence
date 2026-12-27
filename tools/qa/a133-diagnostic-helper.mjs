import {spawn} from 'node:child_process';
import {existsSync,mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,realpathSync,statSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';

const sleep = ms => new Promise(r=>setTimeout(r,ms));
const freePort = ()=>new Promise((ok,no)=>{const s=net.createServer();s.once('error',no);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>ok(p));});});
const stats = rows=>{const d=rows.map(x=>x.dt).filter(x=>Number.isFinite(x)&&x>0).sort((a,b)=>a-b), ms=d.reduce((n,x)=>n+x,0);return {frames:d.length,ms,fps:ms?1000*d.length/ms:null,medianMs:d.length?d[Math.floor((d.length-1)*.5)]:null,p95Ms:d.length?d[Math.floor((d.length-1)*.95)]:null};};
async function connect(url,events) {
  const ws=new WebSocket(url);let seq=0;const pending=new Map();
  await new Promise((yes,no)=>{const t=setTimeout(()=>{ws.close();no(Error('CDP socket open timeout'));},8000);ws.addEventListener('open',()=>{clearTimeout(t);yes();},{once:true});ws.addEventListener('error',()=>{clearTimeout(t);no(Error('CDP socket error'));},{once:true});});
  ws.addEventListener('message',ev=>{const m=JSON.parse(String(ev.data)), p=pending.get(m.id);if(m.method&&['Runtime.exceptionThrown','Runtime.consoleAPICalled','Log.entryAdded','Network.loadingFailed'].includes(m.method)&&events.length<100)events.push(m);if(p){clearTimeout(p.timer);pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}});
  ws.addEventListener('close',()=>{for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('CDP socket closed'));}pending.clear();});
  return {ws,send(method,params={},timeout=10000){return new Promise((resolve,reject)=>{const id=++seq;const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},timeout);pending.set(id,{resolve,reject,timer});try{ws.send(JSON.stringify({id,method,params}));}catch(e){clearTimeout(timer);pending.delete(id);reject(e);}});}};
}

export async function openLaptopSession(options={}) {
  const {mode='dev',quality='low',deadlineMs=360000,perfScale}=options;
  if(perfScale!==undefined&&(!options.profile||quality!=='low'||!Number.isFinite(perfScale)||perfScale<.55||perfScale>.85))throw Error('Invalid diagnostic perfScale');
  if(!['dev','preview'].includes(mode)||!['low','medium','high','ultra','auto'].includes(quality))throw Error('Invalid mode or quality');
  if(!Number.isFinite(deadlineMs)||deadlineMs<1000||deadlineMs>900000)throw Error('Invalid deadlineMs');
  if(process.platform!=='win32'||os.hostname().toUpperCase()!=='NASYWAN')throw Error('Hardware acceptance requires NASYWAN Windows laptop');
  const root=realpathSync(process.cwd()), output=path.resolve(root,options.output??'vault/sessions/laptop-qa-'+new Date().toISOString().replace(/[:.]/g,'-'));
  const within=(base,target)=>{const r=path.relative(base,target);return !!r&&!r.startsWith('..'+path.sep)&&r!=='..'&&!path.isAbsolute(r);};
  if(!within(root,output))throw Error('Output must be inside project');
  const chrome=process.env.QA_BROWSER??[
    path.join(process.env.ProgramFiles??'C:\\Program Files','Google/Chrome/Application/chrome.exe'),
    path.join(process.env['ProgramFiles(x86)']??'C:\\Program Files (x86)','Google/Chrome/Application/chrome.exe'),
    path.join(process.env.LOCALAPPDATA??'','Google/Chrome/Application/chrome.exe'),
    path.join(process.env['ProgramFiles(x86)']??'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe'),
  ].find(existsSync);
  const vite=path.join(root,'node_modules/vite/bin/vite.js');
  if(!chrome||!existsSync(chrome))throw Error('Chrome/Edge executable missing; set QA_BROWSER');
  if(!existsSync(vite)||mode==='preview'&&!existsSync(path.join(root,'dist/index.html')))throw Error('Missing installed dependencies or built dist');
  if(typeof WebSocket!=='function')throw Error('Node WebSocket unavailable');
  mkdirSync(output,{recursive:true});
  if(!within(root,realpathSync(output)))throw Error('Output resolves outside project');
  const tmp=realpathSync(os.tmpdir()),profile=mkdtempSync(path.join(tmp,'dharma-final-qa-'));
  const deadline=Date.now()+deadlineMs,report={mode,quality,viewport:[1267,627],start:new Date().toISOString(),host:os.hostname(),errors:[],stages:[],screenshots:[],events:[],dom:[]};
  let server,browser,cdp,closed=false,stage='initialization';
  const guard=()=>{if(Date.now()>deadline)throw Error('Overall deadline: '+stage);};
  const until=async(probe,label,ms=30000)=>{stage=label;report.stages.push({stage:label,start:new Date().toISOString()});const end=Math.min(deadline,Date.now()+ms);let last;
    while(Date.now()<end){guard();try{const v=await probe();if(v)return v;}catch(e){last=String(e);}await sleep(200);}throw Error('Timeout: '+label+(last?' | '+last:''));};
  function owned(exe,args){const child=spawn(exe,args,{cwd:root,stdio:'ignore',windowsHide:false});child.on('error',e=>report.errors.push(String(e)));return child;}
  const send=(method,params)=>{guard();return cdp.send(method,params);};
  async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;}
  const snap=()=>evaluate('globalThis.__ESTATE_QA__?.snapshot() ?? null');
  async function key(k,down){const special={space:[' ','Space',32],shift:['Shift','ShiftLeft',16],escape:['Escape','Escape',27],arrowleft:['ArrowLeft','ArrowLeft',37],arrowright:['ArrowRight','ArrowRight',39]};const n=special[k.toLowerCase()]??[k.toLowerCase(),'Key'+k.toUpperCase(),k.toUpperCase().charCodeAt(0)];await send('Input.dispatchKeyEvent',{type:down?'rawKeyDown':'keyUp',key:n[0],code:n[1],windowsVirtualKeyCode:n[2],nativeVirtualKeyCode:n[2]});}
  async function press(k,ms=100){await key(k,true);try{await sleep(ms);}finally{await key(k,false);}}
  async function click(x,y){await send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});}
  async function screenshot(name){if(!/^[a-zA-Z0-9_-]+$/.test(name))throw Error('Invalid screenshot name');guard();const r=await cdp.send('Page.captureScreenshot',{format:'png',fromSurface:true},20000);const f=path.join(output,name+'.png');writeFileSync(f,Buffer.from(r.data,'base64'));const item={name,path:f,bytes:statSync(f).size};report.screenshots.push(item);return item;}
  async function qualify(){const q=await evaluate(`(()=>{const canvas=document.querySelector('canvas'),gl=canvas?.getContext('webgl2'),ext=gl?.getExtension('WEBGL_debug_renderer_info'),shell=document.querySelector('.d-shell'),hud=document.querySelector('.d-hud');return {visible:document.visibilityState,focused:document.hasFocus(),playing:!!shell?.classList.contains('is-play')&&!!hud&&!hud.hidden,canvas:canvas?[canvas.width,canvas.height]:null,viewport:[innerWidth,innerHeight],renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null,vendor:ext?gl.getParameter(ext.UNMASKED_VENDOR_WEBGL):null};})()`);
    q.ok=q.visible==='visible'&&q.focused&&q.playing&&q.viewport[0]===1267&&q.viewport[1]===627&&q.canvas?.[0]>300&&/Intel.*UHD/i.test(q.renderer??'')&&!/SwiftShader|software|WARP/i.test(q.renderer??'');report.qualification=q;return q;}
  async function sampleStart(){const q=await qualify();if(!q.ok)throw Error('Sample preflight failed: '+JSON.stringify(q));await evaluate(`(()=>{const old=window.__laptopSampler;old?.stop?.();const rows=[],state={rows,invalid:false,active:true};let prev=performance.now(),last=null;const bad=()=>{if(document.hidden||!document.hasFocus())state.invalid=true;};const blur=()=>{state.invalid=true;};document.addEventListener('visibilitychange',bad);window.addEventListener('blur',blur);state.stop=()=>{state.active=false;document.removeEventListener('visibilitychange',bad);window.removeEventListener('blur',blur);};window.__laptopSampler=state;const frame=t=>{if(!state.active)return;bad();const p=window.__ESTATE_QA__?.snapshot();const pos=p?.vehicle?.position??p?.position;rows.push({dt:t-prev,move:pos&&last?Math.hypot(pos[0]-last[0],pos[2]-last[2]):null});prev=t;last=pos;requestAnimationFrame(frame);};requestAnimationFrame(frame);return true;})()`);}
  async function sampleEnd(){const result=await evaluate(`(()=>{const s=window.__laptopSampler;if(!s)return null;s.stop();return {rows:s.rows,invalid:s.invalid};})()`),q=await qualify();const valid=!!result&&!result.invalid&&q.ok&&result.rows.length>0;
    return {valid,all:valid?stats(result.rows):null,moving:valid&&mode==='dev'?stats(result.rows.filter(r=>r.move>.003)):null,reason:valid?undefined:'No qualifying visible physical-GPU playing interval'};}
  async function close(){if(closed)return;closed=true;if(cdp){for(const k of ['w','a','s','d','q','r','space','shift'])try{await key(k,false);}catch{}try{await cdp.send('Browser.close',{},2000);}catch(e){report.errors.push('Browser close: '+String(e));}try{cdp.ws.close();}catch{}}
    for(const p of [browser,server])if(p&&p.exitCode===null&&!p.killed)try{p.kill();}catch(e){report.errors.push('Owned process close: '+String(e));}
    await sleep(400);try{if(existsSync(profile)&&path.dirname(realpathSync(profile))===tmp&&path.basename(profile).startsWith('dharma-final-qa-'))rmSync(profile,{recursive:true,force:true});}catch(e){report.errors.push('Owned profile cleanup: '+String(e));}report.finished=new Date().toISOString();writeFileSync(path.join(output,'session-report.json'),JSON.stringify(report,null,2));}
  try{
    stage='local server launch';const port=await freePort(),origin='http://127.0.0.1:'+port;
    server=owned(process.execPath,[vite,...mode==='preview'?['preview']:[],'--host','127.0.0.1','--port',String(port),'--strictPort']);
    await until(async()=>{if(server.exitCode!==null)throw Error('Vite exited '+server.exitCode);const r=await fetch(origin,{signal:AbortSignal.timeout(1500)});return r.ok;},'local HTTP ready');
    stage='headed browser launch';browser=owned(chrome,['--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--window-size=1267,627','about:blank']);
    const debugFile=path.join(profile,'DevToolsActivePort'),dp=await until(()=>existsSync(debugFile)&&Number(readFileSync(debugFile,'utf8').split(/\r?\n/)[0]),'browser DevTools port');
    const page=await until(async()=>(await (await fetch('http://127.0.0.1:'+dp+'/json/list',{signal:AbortSignal.timeout(2000)})).json()).find(t=>t.type==='page'&&t.webSocketDebuggerUrl),'CDP page discovery');
    stage='CDP connection';cdp=await connect(page.webSocketDebuggerUrl,report.events);
    await send('Page.enable');await send('Runtime.enable');await send('Log.enable');await send('Network.enable');await send('Emulation.setDeviceMetricsOverride',{width:1267,height:627,deviceScaleFactor:1,mobile:false});
    await send('Page.addScriptToEvaluateOnNewDocument',{source:"try{localStorage.setItem('dharmawangsa.settings.v1',JSON.stringify({quality:"+JSON.stringify(quality)+"}))}catch{}"});
    await send('Page.navigate',{url:origin+(mode==='dev'?'/?qa=estate':'/')+(options.profile===true?(mode==='dev'?'&perf=1':'?perf=1')+(perfScale===undefined?'':'&perfScale='+encodeURIComponent(perfScale)):'')});await send('Page.bringToFront');
    stage='document ready diagnostic';
    await until(()=>evaluate("document.readyState==='complete'"),'document loaded',45000);
    await sleep(2500);
    const observe=()=>evaluate("(()=>({url:location.href,title:document.title,ready:document.readyState,visible:document.visibilityState,focused:document.hasFocus(),text:document.body?.innerText?.slice(0,3500),buttons:[...document.querySelectorAll('button')].map(b=>({text:b.textContent.trim(),disabled:b.disabled,hidden:!b.getBoundingClientRect().width})),canvas:[...document.querySelectorAll('canvas')].map(c=>[c.width,c.height])}))()");
    report.dom.push(await observe());
    await until(async()=>{await send('Page.bringToFront');const d=await observe();return d.visible==='visible'&&d.focused&&d.canvas.some(c=>c[0]>300)&&d.buttons.some(b=>['Mulai bermain','Lanjutkan'].includes(b.text)&&!b.disabled&&!b.hidden)?d:null;},'visible enabled start control and canvas',45000).catch(async e=>{report.dom.push(await observe());throw e;});
    report.dom.push(await observe()); await screenshot('before-start-dom');
    console.log('ACTUAL_DOM '+JSON.stringify(report.dom.at(-1)));
    const button=await until(()=>evaluate("(()=>{const b=[...document.querySelectorAll('button')].find(x=>['Mulai bermain','Lanjutkan'].includes(x.textContent.trim())&&!x.disabled);if(!b)return null;const r=b.getBoundingClientRect();return r.width&&r.height?{x:r.x+r.width/2,y:r.y+r.height/2}:null})()"),'observed start control',15000);
    stage='start click';await click(button.x,button.y);
    await until(async()=>{const q=await qualify();if(mode==='dev'){const s=await snap();return q.ok&&s?.ready&&s.mode==='play'&&s.quality===quality;}return q.ok;},'playing visible Intel GPU qualification',20000);
    return {evaluate,snap,key,press,click,send,screenshot,qualify,sampleStart,sampleEnd,close,report,output};
  }catch(e){report.errors.push(stage+': '+String(e));await close();throw Error(stage+': '+String(e));}
}
