// Host-owned historical ISS playback. Native Stellarium advances continuously;
// polling only reads the clock and enforces the prepared pass and viewer lease.
export function createSatellitePlayback(plan,native,{now=()=>performance.now(),interval=setInterval,clear=clearInterval,restart}={}){
 const start=plan.scenes[0]?.julianDay,end=plan.scenes.at(-1)?.julianDay;
 if(plan.id!=='satellite'||plan.scenes.length<2||!Number.isFinite(start)||!Number.isFinite(end)||end<=start||(end-start)*86400>900)throw Error('No bounded ISS pass is available for playback.');
 let playing=false,julianDay=start,error=null,heartbeat=now(),timer=null,queue=Promise.resolve(),disposed=false;
 const snapshot=()=>({playing,julianDay,utc:new Date((julianDay-2440587.5)*86400000).toISOString(),elapsedSeconds:Math.max(0,(julianDay-start)*86400),durationSeconds:(end-start)*86400,fraction:Math.max(0,Math.min(1,(julianDay-start)/(end-start))),error,speed:1});
 const serial=fn=>{const result=queue.then(fn);queue=result.catch(()=>{});return result;};
 const sameSite=s=>{const site=plan.scenes[0].observer,l=s.location;return l.planet==='Earth'&&Number.isFinite(l.latitude)&&Number.isFinite(l.longitude)&&Math.abs(l.latitude-site.latitude)<=.001&&Math.abs(l.longitude-site.longitude)<=.001;};
 async function pause(){playing=false;if(timer!==null){clear(timer);timer=null;}await native.satelliteRate(false);const s=await native.status();if(Number.isFinite(s.time.jday))julianDay=s.time.jday;}
 async function tick(){if(!playing||disposed)return;try{
  const s=await native.status(),day=s.time.jday,rate=s.time.timerate;
  if(!Number.isFinite(day)||day<start-1/86400||day>end+2/86400||!Number.isFinite(rate)||Math.abs(rate-1/86400)>1e-9||!sameSite(s))throw Error('The ISS playback clock or observing site changed.');
  julianDay=day;
  if(day>=end){await pause();await native.scenarioTime(end);julianDay=end;}
  else if(now()-heartbeat>15000){await pause();error='Playback paused because the viewer stopped responding.';}
 }catch(e){error=e.message;await pause().catch(()=>{});}}
 return {
  snapshot,
  command(action){heartbeat=now();return serial(async()=>{
   if(disposed)throw Error('This ISS playback has ended.');
   if(action==='play'){
    if(!playing){error=null;if(julianDay>=end){await restart();julianDay=start;}
     const before=await native.status();
     if(!Number.isFinite(before.time.jday)||before.time.jday<start-1/86400||before.time.jday>end||!sameSite(before))throw Error('Return to a prepared ISS sample before playing.');
     try{await native.satelliteRate(true);const s=await native.status();
      if(!Number.isFinite(s.time.timerate)||Math.abs(s.time.timerate-1/86400)>1e-9)throw Error('Native ISS clock did not start at 1×.');
     }catch(e){await pause().catch(()=>{});throw e;}
     playing=true;timer=interval(()=>{void serial(tick);},500);timer?.unref?.();
    }
   }else if(action==='pause')await pause();
   else if(action==='status')await tick();
   else throw Error('Unsupported ISS playback action.');
   return snapshot();
  });},
  pause:()=>serial(pause),
  seek:index=>serial(async()=>{julianDay=plan.scenes[index].julianDay;error=null;}),
  dispose:()=>serial(async()=>{disposed=true;await pause();})
 };
}
