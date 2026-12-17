import {readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {nativeMarsCatalog,MARS_SPACECRAFT} from './mars-native.mjs';
import {marsCameraName} from './mars-camera.mjs';
import {withMarsCatalog} from './mars-in-place-catalog.mjs';

// Keep the temporary catalog alive until an explicit close, independent of
// the start request's lifetime. Restore the observer before deleting cameras.
export async function startMarsCatalogLease(transaction,{beforeUnload=async()=>{},afterUnload=async()=>{}}={}){
 const ready=Promise.withResolvers(), release=Promise.withResolvers();
 const closed=(async()=>{await transaction(async()=>{ready.resolve();await release.promise;});})();
 void closed.catch(ready.reject);
 await ready.promise;
 let ending;
 return {close(){return ending??=(async()=>{
  const errors=[];
  try{await beforeUnload();}catch(e){errors.push(e);}
  release.resolve();
  try{await closed;}catch(e){errors.push(e);}
  try{await afterUnload();}catch(e){errors.push(e);}
  if(errors.length===1)throw errors[0];
  if(errors.length)throw new AggregateError(errors,'Mars view restoration failed.');
 })();}};
}

export const MARS_IN_PLACE_FLAGS=Object.freeze([
 'StelMovementMgr.equatorialMount','StelMovementMgr.tracking',
 'LandscapeMgr.flagEnvironmentAutoEnabling','LandscapeMgr.flagLandscapeAutoSelection','LandscapeMgr.landscapeDisplayed','LandscapeMgr.atmosphereDisplayed','LandscapeMgr.fogDisplayed',
 'SolarSystem.flagLightTravelTime','StelCore.flagUseAberration','StelCore.flagUseNutation',
 'SolarSystem.flagOrbits','SolarSystem.flagPlanetsOrbits','SolarSystem.flagPlanetsOrbitsOnly','SolarSystem.flagPermanentOrbits','SolarSystem.labelsDisplayed','SolarSystem.labelsAmount',
 'SolarSystem.flagIsolatedOrbits','SolarSystem.flagIsolatedTrails','SolarSystem.numberIsolatedTrails','SolarSystem.trailsDisplayed',
 'SolarSystem.orbitColorStyle','SolarSystem.orbitsColor','SolarSystem.majorPlanetsOrbitsColor','SolarSystem.moonsOrbitsColor',
 'StarMgr.flagStarsDisplayed','StelSkyDrawer.absoluteStarScale','StelSkyDrawer.relativeStarScale','StelSkyDrawer.flagLuminanceAdaptation','StelSkyDrawer.flagStarMagnitudeLimit','StelSkyDrawer.customStarMagLimit','MilkyWay.intensity',
]);

export async function attachMarsCatalog({catalog,backup,route,request,assertOwned}){
 await assertOwned(); const s=await request('main/status');
 if(s.location.planet!=='Earth'||!s.time.isTimeNow)throw Error('Return to the idle live Earth sky before in-place Mars playback.');
 const {latitude,longitude,altitude,name}=s.location;
 if(![latitude,longitude,altitude,s.view.fov].every(Number.isFinite)||typeof name!=='string'||name.length>150)throw Error('Cannot save the prior Earth view.');
 const view=JSON.parse((await request('main/view',{coord:'altAz',ref:'off'})).altAz);
 if(!Array.isArray(view)||view.length!==3||!view.every(Number.isFinite))throw Error('Cannot save the prior local camera vector.');
 let selected='';try{selected=(await request('objects/info',{format:'json'})).name;}catch(e){if(e.status!==404)throw e;}
 const meta=await request('stelproperty/list');
 const flags=Object.fromEntries(MARS_IN_PLACE_FLAGS.map(k=>{if(!meta[k]?.isWritable)throw Error('Cannot save native setting: '+k);return [k,meta[k].value];}));
 const original=await readFile(catalog); if(original.includes(Buffer.from('[rtx_mars_')))throw Error('A temporary Mars catalog is already installed.');
 const staged=Buffer.from(nativeMarsCatalog(original.toString('utf8'),route,{cameras:true}).text);
 const post=(path,params)=>request(path,params,true);
 const code=text=>post('scripts/direct',{code:text});
 const sameLocation=x=>x.planet==='Earth'&&Math.abs(x.latitude-latitude)<1e-6&&Math.abs(x.longitude-longitude)<1e-6&&Math.abs(x.altitude-altitude)<.1;
 async function returnObserver(){
  await assertOwned(); await code('StelMovementMgr.setFlagTracking(false);core.setObserverLocation('+[longitude,latitude,altitude,0,JSON.stringify(name),'"Earth"'].join(',')+');');
  for(let i=0;i<20;i++){if(sameLocation((await request('main/status')).location))return;await delay(75);}
  throw Error('Mars cleanup could not restore the Earth observer.');
 }
 return startMarsCatalogLease(use=>withMarsCatalog({catalog,backup,original,staged,reload:async()=>{await assertOwned();await code('SolarSystem.reloadPlanets();');await delay(300);}},use),{
  beforeUnload:returnObserver,
  afterUnload:async()=>{
   await assertOwned();
   for(const [id,value] of Object.entries(flags))if(id!=='StelMovementMgr.tracking')await post('stelproperty/set',{id,value});
   await code('StelMovementMgr.setFlagTracking(false);');
   await post('main/time',{time:Date.now()/86400000+2440587.5,timerate:1/86400});
   await post('main/focus',{target:selected,mode:flags['StelMovementMgr.tracking']?'center':'mark'});
   if(!flags['StelMovementMgr.tracking']){
    const az=(540-Math.atan2(view[1],view[0])*180/Math.PI)%360;
    const alt=Math.atan2(view[2],Math.hypot(view[0],view[1]))*180/Math.PI;
    await code('core.moveToAltAzi('+JSON.stringify(alt+'d')+','+JSON.stringify(az+'d')+',0);');
   }
   await post('main/fov',{fov:s.view.fov});
   await delay(250);
   const after=await request('main/status'), props=await request('stelproperty/list');
   const checkFlags=Object.entries(flags).filter(([id,v])=>props[id]?.value!==v).map(([id])=>id);
   if(!sameLocation(after.location)||!after.time.isTimeNow||Math.abs(after.view.fov-s.view.fov)>.05||checkFlags.length)throw Error('Mars cleanup readback failed: '+JSON.stringify({observer:sameLocation(after.location),clock:after.time.isTimeNow,fov:after.view.fov,flags:checkFlags}));
   const returned=JSON.parse((await request('main/view',{coord:'altAz',ref:'off'})).altAz);
   if(!flags['StelMovementMgr.tracking']&&returned.some((v,i)=>Math.abs(v-view[i])>.003))throw Error('Mars cleanup camera direction mismatch: '+JSON.stringify({expected:view,returned}));
   for(const name of [MARS_SPACECRAFT,marsCameraName(0,1)]){
    let absent=false;try{await request('objects/info',{name,format:'json'});}catch(e){if(e.status!==404)throw e;absent=true;}
    if(!absent)throw Error('Temporary Mars object survived cleanup.');
   }
  },
 });
}
