// One focused, headed laptop acceptance: actual game-generated PNG downloads.
// Does NOT use browser/OS screenshots as evidence of the feature or time gameplay FPS.
import path from 'node:path';
import {mkdirSync,readdirSync,readFileSync,writeFileSync,realpathSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';
import {openLaptopSession} from './a133-diagnostic-helper.mjs';
const root=realpathSync(process.cwd());
const output=path.resolve(root,process.argv[2]??'vault/sessions/snapshot-laptop-'+Date.now());
const within=(a,b)=>{const r=path.relative(a,b);return !!r&&r!=='..'&&!r.startsWith('..'+path.sep)&&!path.isAbsolute(r);};
if(!within(root,output))throw Error('Output must be inside project');
mkdirSync(output,{recursive:true});if(!within(root,realpathSync(output)))throw Error('Unsafe output');
const downloads=path.join(output,'downloads');mkdirSync(downloads);
if(!within(realpathSync(output),realpathSync(downloads)))throw Error('Unsafe download folder');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const report={started:new Date().toISOString(),kind:'actual in-game PNG download (no OS screenshot)',status:'UNVERIFIED',captures:[],errors:[]};
let session;
const crcTable=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function pngInfo(file){
  const data=readFileSync(file),sig=Buffer.from([137,80,78,71,13,10,26,10]);
  if(data.length<64||data.length>100_000_000||!data.subarray(0,8).equals(sig))throw Error('Invalid PNG signature or size');
  let p=8,width,height,channels,ended=false;const compressed=[];
  while(p+12<=data.length){
    const n=data.readUInt32BE(p),type=data.toString('ascii',p+4,p+8),start=p+8,end=start+n,next=end+4;
    if(next>data.length||crc(data.subarray(p+4,end))!==data.readUInt32BE(end))throw Error('Malformed PNG '+type);
    if(type==='IHDR'){
      if(width!==undefined||p!==8||n!==13)throw Error('Malformed IHDR');
      width=data.readUInt32BE(start);height=data.readUInt32BE(start+4);
      const depth=data[start+8],color=data[start+9];
      channels=color===2?3:color===6?4:0;
      if(depth!==8||!channels||data[start+10]!==0||data[start+11]!==0||data[start+12]!==0||width<2||height<2||width*height>16_000_000)throw Error('Unexpected browser PNG layout');
    }else if(type==='IDAT')compressed.push(data.subarray(start,end));
    else if(type==='IEND'){if(n!==0)throw Error('Malformed IEND');ended=true;p=next;break;}
    p=next;
  }
  if(!ended||p!==data.length||!width||!height||!compressed.length)throw Error('Incomplete PNG');
  const rowBytes=width*channels,raw=inflateSync(Buffer.concat(compressed),{maxOutputLength:(rowBytes+1)*height});
  if(raw.length!==(rowBytes+1)*height)throw Error('Invalid scanline size');
  function paeth(a,b,c){const p=a+b-c,da=Math.abs(p-a),db=Math.abs(p-b),dc=Math.abs(p-c);return da<=db&&da<=dc?a:db<=dc?b:c;}
  let previous=Buffer.alloc(rowBytes),colorSamples=new Set(),visible=0;
  for(let y=0;y<height;y++){
    const offset=y*(rowBytes+1),filter=raw[offset],cur=Buffer.allocUnsafe(rowBytes);
    if(filter>4)throw Error('Invalid scanline filter');
    for(let x=0;x<rowBytes;x++){
      const a=x>=channels?cur[x-channels]:0,b=previous[x],c=x>=channels?previous[x-channels]:0;
      const pred=filter===0?0:filter===1?a:filter===2?b:filter===3?Math.floor((a+b)/2):paeth(a,b,c);
      cur[x]=(raw[offset+1+x]+pred)&255;
    }
    for(let x=0;x<rowBytes;x+=channels){
      if(channels===4&&cur[x+3]===0)continue;
      visible++;
      if(colorSamples.size<1024)colorSamples.add((cur[x]<<16)|(cur[x+1]<<8)|cur[x+2]);
    }
    previous=cur;
  }
  if(visible<width*height*.99||colorSamples.size<16)throw Error('PNG is empty, blank, or lacks game-scene color variation');
  return {bytes:data.length,width,height,channels,visiblePixels:visible,colorSamples:colorSamples.size,sha256:createHash('sha256').update(data).digest('hex')};
}
async function until(fn,label,ms=13000){
  const end=Date.now()+ms;
  while(Date.now()<end){const value=await fn();if(value)return value;await sleep(150);}
  throw Error('Timeout: '+label);
}
async function button(label){
  const box=await until(()=>session.evaluate('(()=>{const label='+JSON.stringify(label)+';const b=[...document.querySelectorAll("button")].find(x=>x.querySelector("span")?.textContent.trim()===label&&!x.disabled&&x.getBoundingClientRect().width&&(label!=="Ambil foto (PNG)"||(x.getAttribute("aria-keyshortcuts")==="F8"&&x.querySelector("kbd")?.textContent.trim()==="F8")));if(!b)return null;const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()'),label);
  await session.click(box.x,box.y);
}
async function view(){
  const state=await session.snap();
  if(!state?.ready)throw Error('DEV diagnostics not ready');
  return {mode:state.mode,position:state.position,yaw:state.cameraYaw,pitch:state.cameraPitch,pointerLocked:state.pointerLocked,
    ...await session.evaluate('(()=>({visible:document.visibilityState,focused:document.hasFocus(),canvas:[document.querySelector("canvas").width,document.querySelector("canvas").height],notice:document.querySelector(".d-notice")?.textContent??""}))()')};
}
const pngFiles=()=>readdirSync(downloads).filter(x=>/^dharmawangsa-\d{8}-\d{6}(?:-\d+)?\.png$/.test(x));
function samePose(a,b){
  return a.position?.length===3&&b.position?.length===3&&a.position.every((v,i)=>Math.abs(v-b.position[i])<=.05)&&
    Math.abs(Math.atan2(Math.sin(a.yaw-b.yaw),Math.cos(a.yaw-b.yaw)))<=.015&&Math.abs(a.pitch-b.pitch)<=.015;
}
async function capture(label,action,mode){
  const before=await view(),old=new Set(pngFiles());
  if(before.mode!==mode||before.visible!=='visible'||!before.focused)throw Error('Capture precondition not visible/focused '+JSON.stringify(before));
  await action();
  const name=await until(()=>{const files=pngFiles().filter(x=>!old.has(x));if(files.length>1)throw Error('Unexpected multiple snapshot downloads');return files.length===1&&!readdirSync(downloads).some(x=>x.endsWith('.crdownload'))?files[0]:null;},'downloaded game PNG '+label,16000);
  await until(async()=>{const v=await view();return v.notice.includes('Foto siap diunduh')?v:null;},'snapshot success feedback');
  const after=await view(),info=pngInfo(path.join(downloads,name));
  const matched=[before.canvas,after.canvas].some(([w,h])=>w===info.width&&h===info.height),poseStable=samePose(before,after);
  report.captures.push({label,file:name,before,after,png:info,matchedCanvas:matched,poseStable});
  if(!matched||!poseStable||after.mode!==mode||before.pointerLocked!==after.pointerLocked)throw Error('Capture changed camera, position, game mode or pointer lock');
}
try{
  session=await openLaptopSession({mode:'dev',quality:'low',profile:true,perfScale:.65,output,deadlineMs:130000});
  report.preflight=await session.qualify();
  if(!report.preflight.ok)throw Error('Physical GPU qualification failed');
  await session.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
  await capture('F8 while playing',async()=>{
    const key={key:'F8',code:'F8',windowsVirtualKeyCode:119,nativeVirtualKeyCode:119};
    await session.send('Input.dispatchKeyEvent',{...key,type:'rawKeyDown'});
    try{await sleep(90);}finally{await session.send('Input.dispatchKeyEvent',{...key,type:'keyUp'});}
  },'play');
  await session.press('escape',80);
  await until(async()=>{const v=await view();return v.mode==='pause'?v:null;},'pause menu');
  await button('Mode foto');
  await until(async()=>{const v=await view();return v.mode==='photo'?v:null;},'photo mode');
  await capture('Ambil foto (PNG) in photo mode',()=>button('Ambil foto (PNG)'),'photo');
  report.status='PASS actual game PNG downloads';
}catch(e){report.errors.push(String(e?.stack??e));process.exitCode=1;}
finally{
  if(session){await session.close();report.session=session.report;}
  report.finished=new Date().toISOString();report.exitCode=process.exitCode??0;
  writeFileSync(path.join(output,'snapshot-report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({status:report.status,preflight:report.preflight,captures:report.captures,errors:report.errors,exitCode:report.exitCode}));
}
