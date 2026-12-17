export const SITES={
  'san-jose':{name:'San Jose · demonstration site',latitude:37.3382,longitude:-121.8863,altitude:25},
  london:{name:'London · demonstration site',latitude:51.5074,longitude:-.1278,altitude:15},
  sydney:{name:'Sydney · demonstration site',latitude:-33.8688,longitude:151.2093,altitude:58}
};
export function validateCelestialRequest(r){
  if(r.mission!=='night-sky'||(!Object.hasOwn(SITES,r.site)&&r.site!=='custom'))throw Error('Choose the supported night-sky mission and an observer site.');
  let observer=SITES[r.site];
  if(r.site==='custom'){
    const o=r.observer;if(!o||typeof o.name!=='string'||!o.name.trim()||o.name.length>100||/[\x00-\x1f]/.test(o.name)||!Number.isFinite(o.latitude)||Math.abs(o.latitude)>90||!Number.isFinite(o.longitude)||Math.abs(o.longitude)>180||!Number.isFinite(o.altitude)||o.altitude< -500||o.altitude>10000)throw Error('Invalid custom Earth observer.');
    observer={name:o.name,latitude:o.latitude,longitude:o.longitude,altitude:o.altitude};
  }
  if(typeof r.utc!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(r.utc)||!Number.isFinite(Date.parse(r.utc))||new Date(r.utc).toISOString().replace('.000Z','Z')!==r.utc||r.utc<'2000-01-01'||r.utc>='2101-01-01')throw Error('Choose a valid UTC date/time from 2000 through 2100.');
  if(!Number.isFinite(r.minAltitude)||r.minAltitude<0||r.minAltitude>80)throw Error('Minimum altitude must be 0–80 degrees.');
  return {mission:r.mission,site:r.site,utc:r.utc,minAltitude:r.minAltitude,julianDay:Date.parse(r.utc)/86400000+2440587.5,observer:{...observer}};
}
export function localSiderealDeg(jd,longitude){const t=(jd-2451545)/36525;return ((280.46061837+360.98564736629*(jd-2451545)+.000387933*t*t-t*t*t/38710000+longitude)%360+360)%360;}
export function targetMeasurement(id,info,context){
  const altitude=info['altitude-geometric'],azimuth=info['azimuth-geometric'];
  if(!Number.isFinite(altitude)||Math.abs(altitude)>90||!Number.isFinite(azimuth)||azimuth<0||azimuth>360)throw Error(`Missing or invalid geometric coordinates for ${id}.`);
  if(context){const sidereal=info['appSidTm-dd'],expected=localSiderealDeg(context.julianDay,context.observer.longitude),delta=((sidereal-expected+540)%360)-180;if(!Number.isFinite(sidereal)||Math.abs(delta)>.02)throw Error('Stellarium coordinates have not refreshed for the selected time. Run the investigation again.');}
  return {id,name:info['localized-name']||info.name||id,type:info['object-type']||info.type||'Unspecified',altitudeDeg:altitude,azimuthDeg:azimuth,magnitude:Number.isFinite(info.vmag)?info.vmag:null,distanceLy:Number.isFinite(info['distance-ly'])&&info['distance-ly']>0?info['distance-ly']:null,distanceKm:Number.isFinite(info['distance-km'])&&info['distance-km']>0?info['distance-km']:null,spectralClass:typeof info['spectral-class']==='string'?info['spectral-class'].slice(0,64):null,source:'Stellarium 26.3 local catalog and ephemeris',coordinateFrame:'Geometric horizontal coordinates; azimuth north through east; degrees. Atmospheric refraction excluded.'};
}
export function rankTargets(measurements,minAltitude,sunAltitudeDeg){
  if(!Number.isFinite(sunAltitudeDeg)||Math.abs(sunAltitudeDeg)>90)throw Error('Missing solar altitude.');
  // Require at least the end of civil twilight for this teaching mission.
  const darkEnough=sunAltitudeDeg<=-6;
  const targets=darkEnough?measurements.filter(m=>m.altitudeDeg>=minAltitude).sort((a,b)=>b.altitudeDeg-a.altitudeDeg||a.id.localeCompare(b.id)).slice(0,3):[];
  return {targets,darkEnough,sunAltitudeDeg,rule:'Sun at or below −6° geometric altitude; target at or above chosen minimum altitude; rank by altitude descending. No weather/obstruction/brightness guarantee.',outcome:!darkEnough?'daylight-or-twilight':targets.length?'targets-found':'no-eligible-targets'};
}
export function assertObserver(context,native){
  if(native.location?.planet!=='Earth'||!Number.isFinite(native.location.latitude)||!Number.isFinite(native.location.longitude)||Math.abs(native.location.latitude-context.observer.latitude)>.0001||Math.abs(native.location.longitude-context.observer.longitude)>.0001||!Number.isFinite(native.location.altitude)||Math.abs(native.location.altitude-context.observer.altitude)>1||!Number.isFinite(native.time?.jday)||Math.abs(native.time.jday-context.julianDay)>1/86400||native.time.timerate!==0)throw Error('Stellarium time or observer changed. Configure the investigation again.');
}
