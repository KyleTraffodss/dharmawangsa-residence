export interface SubmissionStats {
  submittedFrames:number; submissionIntervals:number; meanSubmissionFps:number|null;
}
/** RAF remains browser-paced; this only limits render submissions, never simulation. */
export function createFramePacer(){
  let deadline:number|undefined, previousLimit:number|undefined, previousPlaying=false;
  let lastSubmission:number|undefined, submittedFrames=0, cursor=0;
  const intervals:number[]=[];
  const resetTiming=()=>{deadline=undefined;lastSubmission=undefined;submittedFrames=0;cursor=0;intervals.length=0;};
  return {
    reset(){resetTiming();previousLimit=undefined;previousPlaying=false;},
    shouldRender(now:number,limit:number,playing:boolean):boolean{
      const safeLimit=[30,45,60,90,120].includes(limit)?limit:0;
      if(previousPlaying!==playing||previousLimit!==safeLimit){
        resetTiming();previousPlaying=playing;previousLimit=safeLimit;
      }
      if(!playing||!safeLimit||!Number.isFinite(now))return true;
      const interval=1000/safeLimit;
      if(deadline===undefined){deadline=now+interval;return true;}
      if(now+.25<deadline)return false;
      // Preserve fractional cadence, but never repay multiple missed frames in a burst.
      deadline=now-deadline>=interval?now+interval:deadline+interval;
      return true;
    },
    recordSubmission(now:number){
      if(!Number.isFinite(now))return;
      if(lastSubmission!==undefined){
        const ms=now-lastSubmission;
        if(ms>0&&ms<=500){intervals[cursor]=ms;cursor=(cursor+1)%240;}
        else {intervals.length=0;cursor=0;}
      }
      lastSubmission=now;submittedFrames++;
    },
    snapshot():SubmissionStats{
      const sum=intervals.reduce((a,b)=>a+b,0);
      return {submittedFrames,submissionIntervals:intervals.length,meanSubmissionFps:sum>0?1000*intervals.length/sum:null};
    },
  };
}
