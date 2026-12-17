import {setTimeout as delay} from 'node:timers/promises';
import {revealSkyAndGround,REVEAL_TIMING} from './reveal-transition.mjs';
const years=190000;
export const FUTURE_SKY=Object.freeze({years,days:years*365.25,durationMs:25000});
export const FUTURE_SETTINGS={'Oculars.enableOcular':false,'Oculars.enableCCD':false,'ConstellationMgr.isolateSelected':false,'SolarSystem.planetsDisplayed':false,'SolarSystem.labelsDisplayed':false,'StelMovementMgr.equatorialMount':false,'StarMgr.flagLabelsDisplayed':true,'StarMgr.labelsAmount':3,'ConstellationMgr.linesDisplayed':true,'ConstellationMgr.namesDisplayed':true,'ConstellationMgr.artDisplayed':false,
 // The modern catalog calls this same seven-star pattern “Big Dipper (Plough)”.
 'StelSkyCultureMgr.currentSkyCultureID':'modern_rey','AsterismMgr.isolateAsterismSelected':false,'AsterismMgr.namesDisplayed':true,
 'LandscapeMgr.landscapeDisplayed':false,'LandscapeMgr.atmosphereDisplayed':false,'LandscapeMgr.fogDisplayed':false,'LandscapeMgr.cardinalPointsDisplayed':false,'Exoplanets.showExoplanets':false,'Satellites.flagHintsVisible':false};
const stars=[['Dubhe','HIP 54061'],['Merak','HIP 53910'],['Phecda','HIP 58001'],['Megrez','HIP 59774'],['Alioth','HIP 62956'],['Mizar','HIP 65378'],['Alkaid','HIP 67301']];
const vector=f=>{const a=f.raJ2000*Math.PI/180,d=f.decJ2000*Math.PI/180;if(![a,d].every(Number.isFinite))throw Error('Stellar J2000 coordinates unavailable.');return [Math.cos(d)*Math.cos(a),Math.cos(d)*Math.sin(a),Math.sin(d)];};
const angle=(a,b)=>{
 if([a,b].some(v=>!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite)||Math.hypot(...v)<.5))throw Error('Invalid stellar direction vector.');
 return Math.acos(Math.max(-1,Math.min(1,a.reduce((s,x,i)=>s+x*b[i],0)/(Math.hypot(...a)*Math.hypot(...b)))))*180/Math.PI;
};
export function validateFutureFrame(start,julianDay,direction,fov){
 if(!Number.isFinite(start)||start<2451544.5||start>2488434.5||!Number.isFinite(julianDay)||julianDay<start||julianDay>start+FUTURE_SKY.days||julianDay>74769924.499988||!Array.isArray(direction)||direction.length!==3||!direction.every(Number.isFinite)||Math.abs(Math.hypot(...direction)-1)>1e-6||!Number.isFinite(fov)||fov<30||fov>110)throw Error('Outside the fixed 190,000-year stellar scenario.');
}
export async function prepareFutureSky(plan,context,native,signal){
 const start=context.julianDay,samples=[],initialUp=await native.futureSkyUp(signal);
 for(const elapsedYears of [0,FUTURE_SKY.years/2,FUTURE_SKY.years]){
  const julianDay=start+elapsedYears*365.25;
  await native.futureSkyFrame(start,julianDay,[1,0,0],80,signal);
  const positions=[];for(const [name,id]of stars){const info=await native.catalogInfo(id,signal);positions.push({name,id,raJ2000Deg:info.raJ2000,decJ2000Deg:info.decJ2000,vector:vector(info)});}
  samples.push({elapsedYears,julianDay,positions});
 }
 const vectors=samples.flatMap(s=>s.positions.map(p=>p.vector)),sum=[0,1,2].map(i=>vectors.reduce((s,v)=>s+v[i],0)),length=Math.hypot(...sum),direction=sum.map(x=>x/length);
 const radius=Math.max(...vectors.map(v=>angle(v,direction))),fov=Math.max(50,Math.min(110,radius*2.8));
 if(radius>fov/2.1)throw Error('The stellar samples do not fit a bounded comparison view.');
 plan.futureSky={...FUTURE_SKY,startJd:start,endJd:start+FUTURE_SKY.days,direction,fov,initialUp};
 for(const [label,elapsedYears]of [['Today',0],['+'+FUTURE_SKY.years.toLocaleString('en-US')+' years',FUTURE_SKY.years]])plan.scenes.push({label,caption:'Big Dipper / Ursa Major · projected stellar positions · '+elapsedYears.toLocaleString('en-US')+' Julian years from the saved starting instant.',observer:{...context.observer,planet:'Earth'},julianDay:start+elapsedYears*365.25,direction,fov,settings:{...Object.fromEntries(Object.keys(plan.original.properties).filter(k=>/^GridLinesMgr\..*Displayed$/.test(k)).map(k=>[k,false])),...FUTURE_SETTINGS}});
 const separations=samples.map(s=>({elapsedYears:s.elapsedYears,dubheAlkaidDeg:angle(s.positions[0].vector,s.positions[6].vector),merakAlkaidDeg:angle(s.positions[1].vector,s.positions[6].vector)}));
 if(Math.abs(separations[2].dubheAlkaidDeg-separations[0].dubheAlkaidDeg)<.01)throw Error('The installed stellar catalog did not produce the required proper-motion change.');
 plan.measurements.push({name:'Native stellar positions and pattern separations',value:{samples,separations,referenceFrame:'Native equatorial J2000 directions; degrees',yearDefinition:'One Julian year = 365.25 days. The target is a duration, not a claim about future civil timekeeping.'}});
 plan.sources.push({title:'Stellarium 26.3 stellar astrometry and long-range limits',url:'https://raw.githubusercontent.com/Stellarium/stellarium/v26.3/guide/app_accuracy.tex',reviewedOn:'2026-10-29'});
 plan.explanations.push('Stars move through space. Their different proper motions gradually change the Big Dipper pattern. This sequence uses actual native catalog propagation and a fixed celestial center; it does not simulate future stellar births, deaths or supernovae.');
 plan.limitations.push('Projected stellar positions extrapolate current measurements with simplified motion models; uncertainty grows over this 190,000-year interval. This stays below Stellarium’s calendar-year +200,000 limit, not a guarantee of predictive accuracy. Planetary, lunar, satellite and minor-body predictions are excluded. Constellation lines remain a present-day cultural overlay. This idealized sky hides the ground and atmosphere; the current field is not a prediction of Earth’s future landscape.');
}
// Present only after hidden scientific sampling has restored the original sky.
export async function revealFutureSky(plan,native,signal,timing=REVEAL_TIMING){
 await delay(timing.settleMs,undefined,{signal});
 await revealSkyAndGround(native,signal,undefined,timing);
 const props=await native.properties(signal);
 for(const [id,value]of Object.entries(plan.scenes[0].settings)){
  if(!props[id]?.isWritable)throw Error('Stellar scene control unavailable: '+id);
  if(props[id].value!==value)await native.setProperty(id,value,signal);
 }
 await native.clearSelection(signal);
 await native.glideToFutureSky(plan.futureSky.direction,plan.futureSky.fov,plan.futureSky.initialUp,signal);
}
export async function applyFutureScene(plan,index,native,signal){
 const scene=plan.scenes[index];if(!scene)throw Error('Choose a prepared stellar scene.');
 await native.scenarioLocation(scene.observer,signal);
 const props=await native.properties(signal);for(const [id,value]of Object.entries(scene.settings)){if(!props[id]?.isWritable)throw Error('Stellar scene control unavailable: '+id);if(props[id].value!==value)await native.setProperty(id,value,signal);}
 await native.clearSelection(signal);await (plan.id==='star_cluster'?native.clusterFrame:native.futureSkyFrame)(plan.futureSky.startJd,scene.julianDay,scene.direction,scene.fov,signal);
 await validateFutureScene(plan,index,native,signal);
 const s=await native.status(signal);return {index,label:scene.label,caption:scene.caption,utc:s.time.utc,julianDay:s.time.jday,location:s.location,fov:s.view.fov};
}
export async function validateFutureScene(plan,index,native,signal){
 const scene=plan.scenes[index],s=await native.status(signal),props=await native.properties(signal);
 if(!scene||Math.abs(s.time.jday-scene.julianDay)>1/86400||s.time.timerate!==0||s.location.planet!=='Earth'||Math.abs(s.location.latitude-scene.observer.latitude)>.0001||Math.abs(s.location.longitude-scene.observer.longitude)>.0001||Math.abs(s.view.fov-scene.fov)>.05)throw Error('Stellar scene observer/time/view changed.');
 for(const [id,value]of Object.entries(scene.settings))if(props[id]?.value!==value)throw Error('Stellar display setting changed: '+id);
 const v=JSON.parse((await native.view(signal)).j2000);if(angle(v,scene.direction)>.1)throw Error('Stellar comparison center changed.');
 return {valid:true,scope:'Native stellar positions and bounded comparison scene; long-term projection, not a guaranteed future observation.'};
}
// Pace the Hyades against a total frame budget, not render time plus a fixed wait.
export function clusterFrameWaitMs(renderMs) {
  return Math.max(4, 33 - Math.max(0, renderMs));
}

export function createFuturePlayback(plan,native){
  const paceCluster = plan.id === 'star_cluster';
 const config=paceCluster?plan.futureSky:FUTURE_SKY,frame=paceCluster?native.clusterFrame:native.futureSkyFrame;
 let controller=null,pending=Promise.resolve(),fraction=0,playing=false,error=null,updates=0;
 const snapshot=()=>({playing,fraction,elapsedYears:fraction*config.years,julianDay:plan.futureSky.startJd+fraction*config.days,updates,error});
 return {snapshot,async pause(){controller?.abort();await pending;return snapshot();},
  async seek(index){await this.pause();fraction=index===1?1:0;error=null;return snapshot();},
  play(){
   if(playing)return pending;if(fraction>=1)fraction=0;controller=new AbortController();const signal=controller.signal,startFraction=fraction,started=performance.now();playing=true;error=null;
   pending=(async()=>{try{
    let recoveryMs = 0, recoveryCount = 0;
    while(!signal.aborted){const frameStarted = performance.now(); const p =Math.min(1,(performance.now()-started - recoveryMs)/(config.durationMs*(1-startFraction))),eased=p*p*(3-2*p),next=startFraction+(1-startFraction)*eased;
     const renderEpoch = () => frame(plan.futureSky.startJd,plan.futureSky.startJd+next*config.days,plan.futureSky.direction,plan.futureSky.fov);
     try { await renderEpoch(); } catch (e) {
       if (!paceCluster || signal.aborted || e?.name !== 'TimeoutError' || recoveryCount >= 3) throw e;
       recoveryCount++;
       // Keep the same epoch on a transient native timeout; do not jump ahead.
       await delay(180, undefined, { signal });
       await renderEpoch();
       recoveryMs += performance.now() - frameStarted;
       }
       fraction=next;updates++;if(p===1)break;
       if (paceCluster) await delay(Math.max(recoveryCount ? 25 : 4, clusterFrameWaitMs(performance.now() - frameStarted)), undefined, { signal });
       else await delay(25);
    }
   }catch(e){error=signal.aborted ? null : e.message;}finally{playing=false;}})();return pending;
  }
 };
}
