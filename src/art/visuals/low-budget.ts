/** Bounded Low-only resolution budget driven by genuine visible play RAF intervals. */
export const LOW_INITIAL_SCALE=.65, LOW_MIN_SCALE=.55, LOW_MAX_SCALE=.85;
export class LowRenderBudget {
  scale=LOW_INITIAL_SCALE;
  private minimum=LOW_MIN_SCALE;
  private maximum=LOW_MAX_SCALE;
  private last?:number;
  private elapsed=0;
  private frames=0;
  private fastWindows=0;
  private settleUntil=0;
  reset(max=LOW_MAX_SCALE,min=LOW_MIN_SCALE,initial=LOW_INITIAL_SCALE){this.minimum=Math.min(min,max);this.maximum=max;this.scale=Math.max(this.minimum,Math.min(this.maximum,initial));this.last=undefined;this.elapsed=0;this.frames=0;this.fastWindows=0;this.settleUntil=0;}
  suspend(){this.last=undefined;this.elapsed=0;this.frames=0;this.fastWindows=0;}
  sample(now:number|undefined,active:boolean):number {
    if(!active||now===undefined||!Number.isFinite(now)){this.suspend();return this.scale;}
    if(this.last===now)return this.scale;
    const previous=this.last;this.last=now;
    if(previous===undefined)return this.scale;
    const dt=now-previous;
    if(dt<=0||dt>250){this.suspend();this.last=now;return this.scale;}
    if(now<this.settleUntil)return this.scale;
    this.elapsed+=dt;this.frames++;
    if(this.elapsed<900||this.frames<12)return this.scale;
    const average=this.elapsed/this.frames;this.elapsed=0;this.frames=0;
    let next=this.scale;
    if(average>35.5){this.fastWindows=0;next=Math.max(this.minimum,this.scale-(average>47?.1:.05));}
    else if(average<26){if(++this.fastWindows>=3){next=Math.min(this.maximum,this.scale+.025);this.fastWindows=0;}}
    else this.fastWindows=0;
    next=Math.round(next*1000)/1000;
    if(next!==this.scale){this.scale=next;this.settleUntil=now+850;}
    return this.scale;
  }
}

/** Explicit opt-in for matched physical benchmark comparisons only. */
export function parsePerfScale(query:string):number|undefined {
  if(!query||typeof URLSearchParams!=='function')return undefined;
  const params=new URLSearchParams(query);
  if(params.get('perf')!=='1'||params.getAll('perfScale').length!==1)return undefined;
  const raw=params.get('perfScale')??'';
  if(!/^(?:0(?:\.\d+)?|\.\d+)$/.test(raw))return undefined;
  const value=Number(raw);
  return Number.isFinite(value)&&value>=LOW_MIN_SCALE&&value<=LOW_MAX_SCALE?value:undefined;
}
