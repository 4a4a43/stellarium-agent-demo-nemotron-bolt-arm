import {setTimeout as delay} from 'node:timers/promises';
import {revealTransition,REVEAL_TIMING} from './reveal-transition.mjs';

// Stage while scientific sampling is still hidden. Never reconstruct this from
// browser pixels: the same native renderer supplies the opening and the field.
export async function stageCluster(plan,n){
 await n.scenarioTime(plan.futureSky.startJd);
 const up=await n.futureSkyUp();
 const a=-15*Math.PI/180,h=18*Math.PI/180;
 await n.restoreClusterCamera([Math.cos(h)*Math.cos(a),Math.cos(h)*Math.sin(a),Math.sin(h)],false);await n.setFov(90);
 for(const [id,value] of Object.entries({'LandscapeMgr.flagLandscapeUseTransparency':false,'LandscapeMgr.landscapeTransparency':0,'LandscapeMgr.landscapeDisplayed':true,'LandscapeMgr.atmosphereDisplayed':true,'GridLinesMgr.galacticGridColor':[1,.55,.12]}))await n.setProperty(id,value);
 return up;
}
export async function clusterIntro(plan,n,signal,phase,up){
 const wait=ms=>delay(ms,undefined,{signal});
 phase('sky');await wait(2200);
 await n.setProperty('LandscapeMgr.atmosphereDisplayed',false,signal);
 await wait(REVEAL_TIMING.atmosphereHoldMs);phase('grid-fade');
 await revealTransition(1,n,signal);phase('grid');await wait(1500);
 phase('ground-fade');await revealTransition(2,n,signal);
 await n.setProperty('LandscapeMgr.landscapeDisplayed',false,signal);phase('revealed');await wait(900);
 phase('glide');await n.glideToCluster(plan.futureSky.direction,plan.futureSky.fov,up,signal);
 signal.throwIfAborted();
 for(const id of ['GridLinesMgr.galacticGridDisplayed','GridLinesMgr.gridlinesDisplayed'])await n.setProperty(id,false,signal);
 phase('arrival');await wait(1600);
}

// One task owns intro and handoff. Drain it before seek, reset, or restore.
export function withClusterIntro(player,run){
 let needed=true,controller,pending,phase=null,error=null;
 return {snapshot:()=>({...player.snapshot(),...(phase?{playing:true,phase}:{}),...(error?{error}:{})}),
 async pause(){controller?.abort();await player.pause();await pending;},
 async seek(index){await this.pause();needed=false;error=null;return player.seek(index);},
 play(){if(pending)return pending;if(!needed)return player.play();controller=new AbortController();const {signal}=controller;
 pending=(async()=>{try{error=null;await run(signal,p=>phase=p);signal.throwIfAborted();needed=false;phase=null;await player.play();}catch(e){if(!signal.aborted)error=e.message;}finally{phase=null;controller=null;pending=null;}})();return pending;}};
}
// Five bright resolved members; foreground Aldebaran is deliberately not a member.
const members=[['Ain',20889],['Delta¹ Tauri',20455],['Prima Hyadum',20205],['Theta¹ Tauri',20885],['Theta² Tauri',20894]];
export const CLUSTER_SETTINGS={'Oculars.enableOcular':false,'Oculars.enableCCD':false,'SolarSystem.planetsDisplayed':false,'SolarSystem.labelsDisplayed':false,'StarMgr.flagStarsDisplayed':true,'StarMgr.flagLabelsDisplayed':true,'StarMgr.labelsAmount':4,'ConstellationMgr.linesDisplayed':false,'ConstellationMgr.namesDisplayed':false,'ConstellationMgr.artDisplayed':false,'AsterismMgr.namesDisplayed':false,'NebulaMgr.flagHintDisplayed':false,'LandscapeMgr.landscapeDisplayed':false,'LandscapeMgr.atmosphereDisplayed':false,'LandscapeMgr.fogDisplayed':false,'Satellites.flagHintsVisible':false,'StelMovementMgr.equatorialMount':false};
const rad=Math.PI/180, angle=(a,b)=>Math.acos(Math.min(1,Math.max(-1,a.reduce((s,x,i)=>s+x*b[i],0))))/rad;
export async function prepareCluster(plan,context,n,signal){
 const original=plan.original;
 const start=context.julianDay,years=190000,samples=[];
 for(const elapsedYears of [0,years/2,years]){
  const jd=start+elapsedYears*365.25;await n.clusterFrame(start,jd,[1,0,0],16,signal);await delay(240,undefined,{signal});const t=(await n.status(signal)).time;
  if(Math.abs(t.jday-jd)>1/86400||t.timerate!==0)throw Error('Native Hyades sampling epoch did not hold.');
  const positions=[];for(const [name,hip] of members){const id='HIP '+hip,f=await n.catalogInfo(id,signal),a=f.raJ2000*rad,d=f.decJ2000*rad;if(![f.raJ2000,f.decJ2000].every(Number.isFinite)||f.type!=='Star')throw Error('Missing native stellar coordinates for '+id);positions.push({id,name,raDeg:f.raJ2000,decDeg:f.decJ2000,vector:[Math.cos(a)*Math.cos(d),Math.sin(a)*Math.cos(d),Math.sin(d)]});}
  const separations=positions.flatMap((s,i)=>positions.slice(i+1).map(b=>({pair:s.id+' / '+b.id,degrees:angle(s.vector,b.vector)})));samples.push({elapsedYears,julianDay:t.jday,positions,separations});
 }
 const changes=samples[2].separations.map((s,i)=>({...s,deltaDeg:s.degrees-samples[0].separations[i].degrees}));if(changes.filter(p=>Math.abs(p.deltaDeg)>.05).length<2)throw Error('Native Hyades members did not show measurable relative motion.');
 const rays=samples.flatMap(s=>s.positions.map(p=>p.vector)),sum=[0,1,2].map(i=>rays.reduce((a,v)=>a+v[i],0)),direction=sum.map(x=>x/Math.hypot(...sum)),radius=Math.max(...rays.map(v=>angle(direction,v))),fov=Math.max(6,radius*2.8);if(fov>35)throw Error('Hyades samples exceed the fixed camera bounds.');
 plan.futureSky={years,days:years*365.25,durationMs:25000,startJd:start,direction,fov};
 const settings={...Object.fromEntries(Object.keys(original.properties).filter(k=>/^GridLinesMgr\..*Displayed$/.test(k)).map(k=>[k,false])),...CLUSTER_SETTINGS};
 for(const s of [samples[0],samples[2]])plan.scenes.push({label:s.elapsedYears?'+190,000 years':'Today',caption:'Hyades · projected catalog motion',observer:{...context.observer,planet:'Earth'},julianDay:s.julianDay,direction,fov,settings});
 plan.measurements.push({name:'Hyades member directions and pair separations (J2000 degrees)',value:{samples,changes,radiusDeg:radius,fovDeg:fov}});plan.sources.push({title:'Installed Stellarium star catalog · Hipparcos identifiers in measurements'});
 plan.explanations.push('Follow Ain, Prima Hyadum and the other resolved Hyades stars against the background. Even the angles between members change. Bright Aldebaran is a foreground star, not a member.');plan.limitations.push('This is catalog proper-motion extrapolation, not a gravity simulation or a prediction of cluster survival. The separate seeded GPU experiment is hypothetical, not a model fitted to the Hyades.');
}
