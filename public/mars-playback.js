const DAY=86400;
export const MISSION_PLAYBACK_MS=45000;
export function missionFrame(route,fraction){
 if(!Number.isFinite(fraction)||fraction<0||fraction>1||route.path?.length<2)throw Error('Invalid mission playback position.');
 const path=route.path,index=Math.min(path.length-2,Math.floor(fraction*(path.length-1))),a=path[index],b=path[index+1];
 const jd=path[0].jd+fraction*(path.at(-1).jd-path[0].jd),t=Math.max(0,Math.min(1,(jd-a.jd)/(b.jd-a.jd))),seconds=(b.jd-a.jd)*DAY;
 if(!Number.isFinite(seconds)||seconds<=0)throw Error('Invalid mission playback interval.');
 const interpolate=(position,velocity)=>a[position].map((v,k)=>(2*t**3-3*t*t+1)*v+(t**3-2*t*t+t)*seconds*a[velocity][k]+(-2*t**3+3*t*t)*b[position][k]+(t**3-t*t)*seconds*b[velocity][k]);
 // Differentiate the same Hermite curve used by the renderer: km / physical second.
 const velocity=a.spacecraftKm.map((v,k)=>((6*t*t-6*t)*v+(3*t*t-4*t+1)*seconds*a.spacecraftVelocityKmS[k]+(-6*t*t+6*t)*b.spacecraftKm[k]+(3*t*t-2*t)*seconds*b.spacecraftVelocityKmS[k])/seconds);
 return {fraction,jd,days:route.days*fraction,index,spacecraftKm:interpolate('spacecraftKm','spacecraftVelocityKmS'),spacecraftVelocityKmS:velocity,earthKm:interpolate('earthKm','earthVelocityKmS'),marsKm:interpolate('marsKm','marsVelocityKmS')};
}
export function missionTelemetry(route,fraction){
 const frame=missionFrame(route,fraction),departure=Date.parse(route.departureUtc),arrival=Date.parse(route.arrivalUtc);
 const elapsedSeconds=frame.days*DAY,remainingSeconds=route.days*DAY-elapsedSeconds;
 const speedKmS=Math.hypot(...frame.spacecraftVelocityKmS),distanceToMarsKm=Math.hypot(...frame.spacecraftKm.map((v,i)=>v-frame.marsKm[i]));
 if(![departure,arrival,elapsedSeconds,remainingSeconds,speedKmS,distanceToMarsKm].every(Number.isFinite)||arrival<=departure||!Number.isFinite(route.days)||route.days<=0)throw Error('Invalid mission telemetry.');
 return {utc:new Date(departure+(arrival-departure)*fraction).toISOString(),elapsedSeconds,remainingSeconds,speedKmS,distanceToMarsKm};
}
// Wall-clock time controls progress; numerical positions remain tied to physical flight time.
export function createMissionClock({onUpdate,durationMs=MISSION_PLAYBACK_MS,now=()=>performance.now(),schedule=fn=>requestAnimationFrame(fn),cancel=id=>cancelAnimationFrame(id)}){
 let fraction=0,playing=false,disposed=false,handle=null,last=0;
 const publish=()=>onUpdate({fraction,playing});
 function tick(){handle=null;if(!playing||disposed)return;const current=now();fraction=Math.min(1,fraction+Math.max(0,current-last)/durationMs);last=current;if(fraction===1)playing=false;publish();if(playing)handle=schedule(tick);}
 function stop(){playing=false;if(handle!==null)cancel(handle);handle=null;}
 function pause(){stop();if(!disposed)publish();}
 function play(){if(disposed||playing)return;if(fraction===1)fraction=0;playing=true;last=now();publish();handle=schedule(tick);}
 return {play,pause,replay(){if(disposed)return;pause();fraction=0;play();},seek(value){if(!Number.isFinite(value)||value<0||value>1)throw Error('Playback position must be 0–1.');if(disposed)return;stop();fraction=value;publish();},snapshot:()=>({fraction,playing,disposed}),dispose(){pause();disposed=true;}};
}
