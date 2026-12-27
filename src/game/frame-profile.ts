export interface FrameSample {
  rafMs:number; inputMs:number; tickMs:number; audioMs:number; hudMs:number; renderCpuMs:number; frameCpuMs:number;
}
const metrics=['rafMs','inputMs','tickMs','audioMs','hudMs','renderCpuMs','frameCpuMs'] as const;
function summarize(values:number[]){
  if(!values.length)return null;
  const sorted=[...values].sort((a,b)=>a-b),n=sorted.length;
  return {mean:values.reduce((a,b)=>a+b,0)/n,median:(sorted[(n-1)>>1]+sorted[n>>1])/2,
    p95:sorted[Math.ceil(n*.95)-1],max:sorted[n-1]};
}
/** Bounded, diagnostic-only CPU timers; RAF cadence is not GPU execution time. */
export function createFrameProfile(capacity=240){
  const size=Math.max(1,Math.min(600,Math.floor(capacity)||240));
  const ring:FrameSample[]=[];let cursor=0,droppedFrames=0;
  return {
    record(s:FrameSample){
      if(metrics.some(k=>!Number.isFinite(s[k])||s[k]<0)||s.rafMs<=0||s.rafMs>500){droppedFrames++;return;}
      ring[cursor]={...s};cursor=(cursor+1)%size;
    },
    invalidate(){if(ring.length){ring.length=0;cursor=0;}droppedFrames++;},
    snapshot(){
      const samples=Object.fromEntries(metrics.map(k=>[k,summarize(ring.map(s=>s[k]))]));
      return {capacity:size,validFrames:ring.length,droppedFrames,samples};
    },
  };
}
