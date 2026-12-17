import {createHash} from 'node:crypto';
import {assertObserver,targetMeasurement} from './science.mjs';
import {retrogradeEvidence,estimatePeriod} from './study-science.mjs';
import {solarBody} from './catalog.mjs';
export function studyKind(prompt){
  if(/\bMars\b/i.test(prompt)&&/retrograde|backward/i.test(prompt))return 'mars-retrograde';
  if(/\bJupiter\b/i.test(prompt)&&/moons?|galilean/i.test(prompt)&&/track|measure|estimate|determine|successive|multi.night/i.test(prompt))return 'jupiter-periods';
  if(/observing plan|plan.*night|deep.sky.*(?:tonight|window)|observing.*itinerary/i.test(prompt))return 'night-plan';
  return null;
}
export function samplingSpec(kind,prompt=''){
  const words={one:1,two:2,three:3,four:4,six:6,seven:7,eight:8,twelve:12,fourteen:14,twentyone:21};
  const value=s=>Object.hasOwn(words,s)?words[s]:Number(s),normalized=prompt.toLowerCase().replace(/twenty[ -]one/g,'twentyone');
  const duration=/\b(?:for|over|next)\s+(\d+(?:\.\d+)?|one|two|three|four|six|seven|eight|twelve|fourteen|twentyone)\s*(days?|nights?|weeks?|hours?)\b/.exec(normalized);
  const cadence=/\b(?:every|at)\s+(\d+(?:\.\d+)?|one|two|three|four|six|seven|eight|twelve)\s*[- ]?(hours?|days?)(?:\s+intervals)?\b/.exec(normalized);
  let spanDays=kind==='night-plan'?8/24:kind==='mars-retrograde'?180:21,stepDays=kind==='night-plan'?1/24:kind==='mars-retrograde'?4:3/24;
  if(duration)spanDays=value(duration[1])*(/^hour/.test(duration[2])?1/24:/^week/.test(duration[2])?7:1);
  if(cadence)stepDays=value(cadence[1])*(/^hour/.test(cadence[2])?1/24:1);
  const count=Math.floor(spanDays/stepDays+1e-7)+1;
  if(!Number.isFinite(spanDays)||!Number.isFinite(stepDays)||stepDays<=0||spanDays<=0||spanDays>365||count<5||count>241)throw Error('Sampling requires 5–241 epochs within at most 365 days. Choose a shorter window or a coarser cadence.');
  return {spanDays,stepDays,count,scope:'Bounded native sampling; duration/cadence defaults apply only when not specified. Last epoch is at or before the requested end.'};
}
const iso=ms=>new Date(ms).toISOString().replace('.000Z','Z');
const separation=(a,b)=>Math.acos(Math.max(-1,Math.min(1,Math.sin(a.decJ2000*Math.PI/180)*Math.sin(b.decJ2000*Math.PI/180)+Math.cos(a.decJ2000*Math.PI/180)*Math.cos(b.decJ2000*Math.PI/180)*Math.cos((a.raJ2000-b.raJ2000)*Math.PI/180))))*180/Math.PI;
export const studyDigest=study=>createHash('sha256').update(JSON.stringify(study)).digest('hex');
export async function collectStudy(kind,context,native,signal,spec=samplingSpec(kind)){
  if(!['night-plan','mars-retrograde','jupiter-periods'].includes(kind))throw Error('Choose a supported bounded STEM study.');
  const start=Date.parse(context.utc),samples=[],names=kind==='night-plan'?['M31','M42','M45','M13','M27','M57']:kind==='mars-retrograde'?['Mars']:['Jupiter','Io','Europa','Ganymede','Callisto'];
  const {stepDays,count}=spec;if(!Number.isFinite(stepDays)||stepDays<=0||!Number.isInteger(count)||count<5||count>241||stepDays*(count-1)>365)throw Error('Invalid bounded sampling specification.');
  try{
    for(let i=0;i<count;i++){
      signal?.throwIfAborted();const utc=iso(start+i*stepDays*86400000),jd=Date.parse(utc)/86400000+2440587.5;
      if(utc>='2101-01-01')throw Error('The sampling window exceeds the supported year range.');
      await native.time(jd,signal);const sampleContext={...context,utc,julianDay:jd};assertObserver(sampleContext,await native.status(signal));
      const sun=await native.info('Sun',signal);targetMeasurement('Sun',sun,sampleContext);
      const objects=[];for(const name of names){const f=await native.catalogInfo(name,signal);targetMeasurement(name,f,sampleContext);if(!Number.isFinite(f.raJ2000)||!Number.isFinite(f.decJ2000))throw Error('Missing native equatorial coordinates for '+name);objects.push({name,raDeg:f.raJ2000,decDeg:f.decJ2000,altitudeDeg:f['altitude-geometric'],magnitude:Number.isFinite(f.vmag)?f.vmag:null});}
      if(kind==='night-plan'){
        const moon=await native.catalogInfo('Moon',signal);targetMeasurement('Moon',moon,sampleContext);
        if(!Number.isFinite(moon.illumination)||moon.illumination<0||moon.illumination>100)throw Error('Missing or invalid native Moon illumination percentage; observing constraints cannot be evaluated.');
        for(const object of objects)object.moonSeparationDeg=separation({raJ2000:object.raDeg,decJ2000:object.decDeg},moon);
        samples.push({utc,sunAltitudeDeg:sun['altitude-geometric'],moonAltitudeDeg:moon['altitude-geometric'],moonIlluminationPercent:Number.isFinite(moon.illumination)?moon.illumination:null,objects});
      }else samples.push({utc,objects});
    }
  }finally{await native.time(context.julianDay);}
  assertObserver(context,await native.status(signal));
  const base={kind,startUtc:context.utc,endUtc:samples.at(-1).utc,stepDays,sampleCount:samples.length,samples,source:'Stellarium 26.3 native local ephemerides; simulated measurements, not telescope observations.',restoredUtc:context.utc};
  if(kind==='mars-retrograde')return {...base,...retrogradeEvidence(samples.map(s=>({utc:s.utc,...s.objects[0]}))),title:'Solve the Mars Mystery',explanation:'Westward intervals are measured relative to the background equatorial coordinate frame. Earth overtaking Mars can produce apparent retrograde motion; Mars does not reverse its orbit around the Sun. Sampled epochs bracket changes of direction without determining exact stationary instants.'};
  if(kind==='night-plan'){
    const candidates=names.map(name=>{const all=samples.map(s=>({utc:s.utc,...s.objects.find(o=>o.name===name),dark:s.sunAltitudeDeg<=-6,moonBright:s.moonAltitudeDeg>0&&s.moonIlluminationPercent>=50})),eligible=all.filter(s=>s.dark&&s.altitudeDeg>=context.minAltitude&&(!s.moonBright||s.moonSeparationDeg>=20));return {name,eligibleSamples:eligible.length,peakAltitudeDeg:Math.max(...all.map(s=>s.altitudeDeg)),sampledWindowsUtc:eligible.map(s=>s.utc),minimumMoonSeparationDeg:Math.min(...all.map(s=>s.moonSeparationDeg))};}).sort((a,b)=>b.eligibleSamples-a.eligibleSamples||b.peakAltitudeDeg-a.peakAltitudeDeg);
    return {...base,title:'Plan My Night Sky',candidates,recommended:candidates.filter(c=>c.eligibleSamples>0).slice(0,3),explanation:'Six installed deep-sky targets compared across the sampled window. Eligibility requires Sun ≤ −6°, target above the chosen altitude, and separation ≥20° from the Moon when it is above the horizon and at least half illuminated. These are teaching heuristics, not exact rise/set windows or equipment/weather guarantees. Telescope suitability is not assessed without an optical configuration.'};
  }
  const times=samples.map((s,i)=>i*stepDays),moons=names.slice(1).map(name=>{
    const offsets=samples.map(s=>{const p=s.objects[0],m=s.objects.find(o=>o.name===name);return (((m.raDeg-p.raDeg+540)%360)-180)*Math.cos(p.decDeg*Math.PI/180)*3600;});
    const estimate=estimatePeriod(times,offsets),reference=solarBody(name)?.periodDays||null;
    return {name,offsetArcsec:offsets,estimate,referencePeriodDays:reference,relativeDifference:estimate.periodDays&&reference?Math.abs(estimate.periodDays-reference)/reference:null};
  });
  return {...base,title:'Discover Jupiter’s Moons',timesDays:times,moons,explanation:'Signed east–west offsets from Jupiter, ΔRA × cos(dec Jupiter), in arcseconds. Autocorrelation estimates apparent repetition periods independently of the bundled reference periods. The small-angle projection is appropriate for this compact field; it is not a 3D orbital fit. Samples include daylight and below-horizon epochs, so this is not a telescope observing itinerary. Transits, occultations and detectability are not validated by coordinate sampling.'};
}
