// Native ephemeris sampling and bounded presentation for one year of sunrises.
import {setTimeout as delay} from 'node:timers/promises';
export const SUNRISE_YEAR=Object.freeze({altitudeDeg:-50/60,durationMs:35000,sampleDays:7,maxLatitudeDeg:60});
const rad=Math.PI/180,iso=j=>new Date((j-2440587.5)*86400000).toISOString();
export function sunriseHourAngle(latitude,declination,altitude=SUNRISE_YEAR.altitudeDeg){
 if(![latitude,declination,altitude].every(Number.isFinite)||Math.abs(latitude)>=90||Math.abs(declination)>90)throw Error('Invalid solar geometry.');
 const x=(Math.sin(altitude*rad)-Math.sin(latitude*rad)*Math.sin(declination*rad))/(Math.cos(latitude*rad)*Math.cos(declination*rad));
 return Math.abs(x)>1?null:Math.acos(x)/rad;
}
export function sunriseSpan(utc,latitude){
 if(!Number.isFinite(latitude)||Math.abs(latitude)>60)throw Error('This first sunrise animation supports sites from 60° south to 60° north. At higher latitudes some dates can have no sunrise; choose another observing site for this investigation.');
 const date=new Date(utc),start=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()),lastDay=new Date(Date.UTC(date.getUTCFullYear()+1,date.getUTCMonth()+1,0)).getUTCDate(),end=Date.UTC(date.getUTCFullYear()+1,date.getUTCMonth(),Math.min(date.getUTCDate(),lastDay));
 if(!Number.isFinite(start)||start<Date.UTC(2000,0,1)||end>=Date.UTC(2101,0,1))throw Error('A complete sunrise year must fit within 2000–2100.');
 return {startDate:new Date(start).toISOString().slice(0,10),endDate:new Date(end).toISOString().slice(0,10),startDay:start/86400000+2440587.5,days:(end-start)/86400000};
}
export function validateSunriseFrame(start,end,jd){
 if(![start,end,jd].every(Number.isFinite)||start<2451544.5||end>2488434.5||end<=start||end-start>368||jd<start-1e-8||jd>end+1e-8)throw Error('Outside the prepared one-year sunrise interval.');
}
export function sunriseSampleAt(samples,fraction){
 if(!Number.isFinite(fraction)||fraction<0||fraction>1||samples.length<2)throw Error('Invalid sunrise playback position.');
 // Compare whole mornings. A fractional calendar day would rotate Earth and
 // sweep the Sun across the entire daily sky instead of holding it at sunrise.
 const day=Math.round(fraction*samples.at(-1).day),index=Math.max(0,samples.findIndex((s,i)=>i<samples.length-1&&day<=samples[i+1].day)),a=samples[index],b=samples[index+1],t=(day-a.day)/(b.day-a.day);
 return {day,julianDay:a.julianDay+(b.julianDay-a.julianDay)*t,azimuthDeg:a.azimuthDeg+(b.azimuthDeg-a.azimuthDeg)*t};
}
export async function prepareSunriseYear(plan,context,native,signal,{waitForUpdate=()=>delay(80,undefined,{signal})}={}){
 const span=sunriseSpan(context.sunriseDate??context.utc,context.observer.latitude),samples=[];
 // In the managed Windows demo, restore only our own private-desktop window
 // before sampling. Do not depend on a stale-position retry to trigger recovery.
 if(process.platform==='win32'&&process.env.CELESTIAL_REQUIRE_OWNED==='1')await native.ensureSunriseDrawable(signal);
 const signature=info=>[info.dec,info['altitude-geometric'],info['azimuth-geometric']].join('|');
 let previous=signature(await native.catalogInfo('Sun',signal)),previousEpoch=(await native.status(signal)).time.jday;
 async function sampleSun(time){
  await native.scenarioTime(time,signal);
  // The clock can acknowledge a new epoch before the renderer updates its Sun coordinates.
  for(let attempt=0;attempt<10;attempt++){
   signal?.throwIfAborted();
   const info=await native.catalogInfo('Sun',signal),current=signature(info);
   const clock=(await native.status(signal)).time;
   // Sidereal time follows the acknowledged clock even while the horizontal
   // ephemeris is frozen. Use it only to cross-check the measured altitude.
   const lat=context.observer.latitude*rad,dec=info.dec*rad,h=(info['appSidTm-dd']-info.ra)*rad;
   const expected=Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(h);
   const coherent=Math.abs(expected-Math.sin(info['altitude-geometric']*rad))<1e-6;
   if(clock.jday===time&&clock.timerate===0&&coherent&&(current!==previous||time===previousEpoch)){
    previous=current;previousEpoch=time;return info;
   }
   if(attempt===3)await native.ensureSunriseDrawable(signal);
   if(attempt<9)await waitForUpdate();
  }
  throw Error('Stellarium did not refresh the Sun position. Keep the planetarium window visible and try again.');
 }
 for(let day=0;;day=Math.min(day+7,span.days)){
  signal?.throwIfAborted();const noon=span.startDay+day+.5-context.observer.longitude/360;
  const sun=await sampleSun(noon),angle=sunriseHourAngle(context.observer.latitude,sun.dec);
  if(angle===null)throw Error('No rising crossing exists for this sample. Choose a site closer to the equator.');
  let time=noon-angle/360,info;
  // Newton refinement uses the native topocentric geometric altitude, never a catalog sunrise label.
  for(let i=0;i<6;i++){
   info=await sampleSun(time);
   const error=info['altitude-geometric']-SUNRISE_YEAR.altitudeDeg;
   if(!Number.isFinite(error))throw Error('Native Sun altitude unavailable.');
   if(Math.abs(error)<.002||i===5)break;
   const slope=360*Math.cos(context.observer.latitude*rad)*Math.cos(info.dec*rad)*Math.sin(angle*rad)/Math.cos(SUNRISE_YEAR.altitudeDeg*rad);
   if(!Number.isFinite(slope)||slope<10)throw Error('Sunrise geometry is too shallow for this bounded investigation.');
   time-=Math.max(-.04,Math.min(.04,error/slope));
  }
  if(Math.abs(info['altitude-geometric']-SUNRISE_YEAR.altitudeDeg)>.003||!Number.isFinite(info['azimuth-geometric']))throw Error('Native sunrise altitude did not converge.');
  // Explicit rising-side readback excludes an accidental sunset solution.
  const after=await sampleSun(time+60/86400);
  if(!(after['altitude-geometric']>info['altitude-geometric']))throw Error('The measured horizon crossing is not rising.');
  samples.push({day,date:iso(span.startDay+day).slice(0,10),julianDay:time,utc:iso(time),azimuthDeg:info['azimuth-geometric'],altitudeDeg:info['altitude-geometric'],declinationDeg:info.dec});
  if(day===span.days)break;
 }
 const az=samples.map(s=>s.azimuthDeg),min=Math.min(...az),max=Math.max(...az),pose={azimuthDeg:(min+max)/2,altitudeDeg:4,fov:Math.min(120,Math.max(75,max-min+14))};
 const settings={...Object.fromEntries(Object.keys(plan.original.properties).filter(k=>/^GridLinesMgr\..*Displayed$/.test(k)).map(k=>[k,false])),
  'GridLinesMgr.gridlinesDisplayed':true,'GridLinesMgr.horizonLineDisplayed':true,'StelMovementMgr.equatorialMount':false,'LandscapeMgr.landscapeDisplayed':false,'LandscapeMgr.atmosphereDisplayed':true,'LandscapeMgr.fogDisplayed':false,'SolarSystem.planetsDisplayed':true,'SolarSystem.labelsDisplayed':true,'LandscapeMgr.cardinalPointsDisplayed':true};
 plan.sunriseYear={...SUNRISE_YEAR,...span,referenceDateBasis:'Computer calendar date; '+Intl.DateTimeFormat().resolvedOptions().timeZone,samples,startJd:samples[0].julianDay,endJd:samples.at(-1).julianDay,pose,minAzimuthDeg:min,maxAzimuthDeg:max,restoreLive:false};
 for(const index of [...new Set([0,13,26,39,samples.length-1].map(i=>Math.min(i,samples.length-1)))]){
  const s=samples[index];plan.scenes.push({label:s.date,caption:s.date+' · sunrise azimuth '+s.azimuthDeg.toFixed(1)+'° clockwise from north · ideal unobstructed horizon.',observer:{...context.observer,planet:'Earth'},julianDay:s.julianDay,pose,settings});
 }
 plan.measurements.push({name:'Native weekly sunrise crossings',value:{criterion:'Sun center geometric altitude −0.833333°; rising branch; degrees clockwise from north',samples,minimumAzimuthDeg:min,maximumAzimuthDeg:max}});
 plan.sources.push({title:'US Naval Observatory · Rise, set and twilight definitions',url:'https://aa.usno.navy.mil/faq/RST_defs',reviewedOn:'2026-11-18'},{title:'Stellarium 26.3 native Sun ephemeris',scope:'Locally installed ephemeris; weekly rising-altitude solutions. No runtime retrieval.'});
 plan.explanations.push('Earth’s tilted rotation axis changes the Sun’s declination through the year, shifting sunrise north and south along the horizon. East is azimuth 90°; azimuth increases clockwise from north.','Each frame compares a different date at its estimated sunrise, rather than keeping the same clock time. The camera and observer stay fixed; the apparent sideways motion is a time-lapse comparison, not the Sun’s daily path.');
 plan.limitations.push('Sunrise uses an ideal, unobstructed horizon and the conventional −50 arcminute Sun-center geometric altitude, approximating the upper limb with mean atmospheric refraction. Actual weather, terrain, observer height and the native visual refraction model can change the observed appearance and time.','Rising crossings are solved weekly; intervening playback times and displayed azimuths are interpolated. Weekly extrema approximate, rather than establish, exact solstice dates or extreme azimuths. Terrain is hidden; the horizon line is geometric.','This first version supports Earth sites between 60° south and 60° north. It is an educational simulation, not an observing timetable.');
}
export function createSunrisePlayback(plan,native,{now=()=>performance.now(),durationMs=SUNRISE_YEAR.durationMs}={}){
 const data=plan.sunriseYear;let fraction=0,playing=false,error=null,pending=Promise.resolve(),controller=null,heartbeat=now(),disposed=false;
 const snapshot=()=>{const sample=sunriseSampleAt(data.samples,fraction);return {...sample,fraction,playing,error,utc:iso(sample.julianDay),date:iso(data.startDay+sample.day).slice(0,10),days:data.days};};
 const pause=async()=>{controller?.abort();await pending;return snapshot();};
 return {snapshot,pause,touch(){heartbeat=now();},async dispose(){disposed=true;await pause();},async seek(index){await pause();const sample=data.samples.find(s=>Math.abs(s.julianDay-plan.scenes[index].julianDay)<1e-8);fraction=sample.day/data.days;error=null;return snapshot();},
  play(){if(playing||disposed)return pending;if(fraction>=1)fraction=0;heartbeat=now();const start=fraction,started=now();controller=new AbortController();const signal=controller.signal;playing=true;error=null;
   pending=(async()=>{try{while(!signal.aborted){if(now()-heartbeat>15000)throw Error('Playback paused because the viewer stopped responding.');const next=Math.min(1,start+(now()-started)/durationMs),sample=sunriseSampleAt(data.samples,next);validateSunriseFrame(data.startJd,data.endJd,sample.julianDay);await native.sunriseFrame(data.startJd,data.endJd,sample.julianDay);fraction=next;if(next>=1)break;await new Promise(r=>setTimeout(r,50));}}catch(e){error=e.message;}finally{playing=false;}})();return pending;
  }
 };
}
