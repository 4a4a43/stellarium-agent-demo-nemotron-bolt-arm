import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {credential,runtimePath,isolatedPreview,skyPort,nativePortOccupied} from './runtime.mjs';
import {createFrameCapture} from './frames.mjs';
import {nativeMarsCatalog,MARS_SPACECRAFT} from './mars-native.mjs';
import {validateViewportSize} from './presentation.mjs';
import {DEFAULT_MARS_CAMERA,marsCameraName,validateMarsCamera,MARS_INSPECTION_TARGETS,MARS_INSPECTION_MIN_FOV_DEG,marsPlanetFraming,MARS_CINEMATIC} from './mars-camera.mjs';
import {nativePick,validatePick} from './picking.mjs';
import {createCinematicZoom} from './mars-zoom.mjs';
import {attachMarsCatalog} from './mars-in-place-session.mjs';

const marsPort=isolatedPreview?8296:8096;
const endpoint=`http://127.0.0.1:${marsPort}`,base=new URL('../../.local/stellarium/',import.meta.url),profile=new URL('mars-native-view/',base);
const PICK_FIELDS=['x','y','width','height','at'];
const CONTROL_FIELDS={seek:['fraction'],resize:['width','height'],camera:['azimuth','elevation','fov','animate'],view:['dx','dy','zoom'],stars:['enhanced'],inspect:['target','animate'],pick:[...PICK_FIELDS,'animate']};
const MISSION_ENVIRONMENT={'LandscapeMgr.flagEnvironmentAutoEnabling':false,'LandscapeMgr.flagLandscapeAutoSelection':false,'LandscapeMgr.landscapeDisplayed':false,'LandscapeMgr.atmosphereDisplayed':false,'LandscapeMgr.fogDisplayed':false};
const ENHANCED_STARS={'StarMgr.flagStarsDisplayed':true,'StelSkyDrawer.absoluteStarScale':1.15,'StelSkyDrawer.relativeStarScale':1,'StelSkyDrawer.flagLuminanceAdaptation':false,'StelSkyDrawer.flagStarMagnitudeLimit':true,'StelSkyDrawer.customStarMagLimit':8,'MilkyWay.intensity':1.3};
// Native object binding keeps the hollow marker attached across camera stages.
const MISSION_LABEL='LabelMgr.labelObject("\\u25ef","'+MARS_SPACECRAFT+'",true,44,"#76b900","C",0,"TextOnly");LabelMgr.labelObject("\\ud83d\\udef0\\ufe0e","'+MARS_SPACECRAFT+'",true,24,"#d8e9c5","C",0,"TextOnly");';
// Native groups keep planetary orbits red while artificial objects use cyan.
const MISSION_PATH_STYLE='SolarSystem.setOrbitColorStyle("groups");SolarSystem.setOrbitsColor(new Color(0.12,0.5,0.6).toVec3f());SolarSystem.setMajorPlanetsOrbitsColor(new Color(0.7,0.2,0.2).toVec3f());SolarSystem.setMoonsOrbitsColor(new Color(0.7,0.2,0.2).toVec3f());';
export const MARS_NATIVE_NOTICE='Native Stellarium · planned orbit reference (full ellipse) · enlarged spacecraft symbol · educational Sun-only encounter, not landing.';
export function validateMarsNativeOwner(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||!['missionId','requestId'].every(k=>typeof value[k]==='string'&&/^[0-9a-f-]{36}$/i.test(value[k])))throw Error('Invalid native mission identity.');
 return {missionId:value.missionId,requestId:value.requestId};
}
export function validateMarsNativeControl(body){
 validateMarsNativeOwner(body);
 const allowed=['missionId','requestId','action',...(Object.hasOwn(CONTROL_FIELDS,body.action)?CONTROL_FIELDS[body.action]:[])];
 if(Object.keys(body).some(k=>!allowed.includes(k))||!['play','pause','replay','seek','resize','close','camera','view','stars','inspect','pick','prepare','tour','manual'].includes(body.action))throw Error('Unsupported native mission control.');
 if(body.action==='seek'&&(!Number.isFinite(body.fraction)||body.fraction<0||body.fraction>1))throw Error('Native mission position must be 0–1.');
 if(body.action==='resize')validateViewportSize({width:body.width,height:body.height});
 if(body.action==='camera')validateMarsCamera(body);
 if(body.action==='stars'&&typeof body.enhanced!=='boolean')throw Error('Choose standard or enhanced stars.');
 if(body.action==='inspect'&&(!MARS_INSPECTION_TARGETS.includes(body.target)||body.animate!==undefined&&typeof body.animate!=='boolean'))throw Error('Choose Earth or Mars for a mission close-up.');
 if(body.action==='pick'){validatePick(Object.fromEntries(PICK_FIELDS.map(k=>[k,body[k]])));if(body.animate!==undefined&&typeof body.animate!=='boolean')throw Error('Invalid inspection transition.');}
 if(body.action==='view'&&(!['dx','dy','zoom'].every(k=>Number.isFinite(body[k])&&Math.abs(body[k])<=.5)))throw Error('Mission viewer gesture exceeds limits.');
 return body;
}

// Native clock owns continuous motion. Only bounded actions/epochs derived from
// the revalidated server-held route reach this adapter; it is not an agent tool.
// Keep most of the transfer at cruise tempo. Slow the real Stellarium clock
// before the disc fills the view, so surface features cannot visibly alias.
export function createMarsNativePacing(days, cruiseSeconds = MARS_CINEMATIC.flightSeconds, {slowAtCloseup=false}={}) {
  const cruiseRate = days / cruiseSeconds;
  const approachRate = Math.min(cruiseRate, .55);
  const fullSlowDays = Math.min(6, days / 4);
  const closeupDays = Math.min(4, fullSlowDays * 2 / 3);
  const slowStart = 1 - (slowAtCloseup ? closeupDays : fullSlowDays) / days;
  const closeupStart = 1 - closeupDays / days;
  return {
    cruiseRate, approachRate, slowStart, closeupStart,
    rateAt: fraction => fraction >= 1 ? 0 : fraction >= slowStart ? approachRate : cruiseRate,
    secondsLeft: fraction => (Math.max(0, slowStart - fraction) * days / cruiseRate)
      + (Math.max(0, 1 - Math.max(slowStart, fraction)) * days / approachRate),
  };
}

const SHOW_MARS_INTRO = Object.freeze({earthHoldMs:250,pullbackMs:1000,reframeMs:250});
// Reserve wall-clock headroom for native preparation, readbacks and settling.
const SHOW_MARS_CLOCK_SECONDS = 10.5;

export function createNativeMarsPlayer(io,route,{now=()=>performance.now(),interval=setInterval,clear=clearInterval}={}){
  const intro = io.inPlace ? SHOW_MARS_INTRO : MARS_CINEMATIC;
  const standard = createMarsNativePacing(route.days);
  const slowSeconds = standard.secondsLeft(standard.closeupStart);
  const introSeconds = (intro.earthHoldMs + intro.pullbackMs + intro.reframeMs) / 1000;
  const cruiseBudget = SHOW_MARS_CLOCK_SECONDS - introSeconds - slowSeconds;
  const showPacing = io.inPlace && cruiseBudget > 0
    ? createMarsNativePacing(route.days, cruiseBudget / standard.closeupStart,{slowAtCloseup:true}) : standard;
  let pacing = standard;
  let liveRate = pacing.cruiseRate;
 let fraction=0,playing=false,closed=false,error=null,anchor=0,startFraction=0,queue=Promise.resolve(),camera={...DEFAULT_MARS_CAMERA},enhancedStars=false,focusTarget=null,scenePending=false,sceneVersion=0;
 const cinematic={enabled:false,phase:'manual',running:false,remaining:0,started:0,marsLocked:false};
 const first=route.path[0].jd,last=route.path.at(-1).jd;
 const sampledCruise = () => cinematic.enabled && pacing !== standard && liveRate > pacing.approachRate;
 const snapshot=()=>({fraction,playing,playbackDaysPerSecond:playing?liveRate:0,closed,error,camera:{...camera},enhancedStars,focusTarget,cinematic:{enabled:cinematic.enabled,phase:cinematic.phase,running:cinematic.running},notice:focusTarget?'Native Stellarium · '+focusTarget+' inspection from a virtual observer, not a spacecraft camera.':MARS_NATIVE_NOTICE});
 const enqueue=fn=>{const task=queue.then(async()=>{if(closed)throw Error('Native mission is closed.');return fn();});queue=task.catch(()=>{});return task;};
 const clockFraction = () => playing ? Math.min(sampledCruise()?pacing.slowStart:1, startFraction + Math.max(0, now() - anchor) * liveRate / (1000 * route.days)) : fraction;
 const closeupSeconds = () => Math.max(.1,pacing.secondsLeft(clockFraction())-.6);
 async function position(value){await io.rate(0);await io.epoch(first+(last-first)*value);fraction=value;playing=false;}
 async function freeze(){if(['pullback','reframe','mars-center','approach'].includes(cinematic.phase)){const state=await io.freezeCinematic(cinematic.phase==='approach');camera.fov=state.fov;}}
 async function pause(){
  if(cinematic.enabled&&cinematic.running){
   if(['earth','pullback','reframe'].includes(cinematic.phase))cinematic.remaining=Math.max(0,cinematic.remaining-(now()-cinematic.started));
   await freeze();if(['mars-center','approach'].includes(cinematic.phase))cinematic.phase='cruise';cinematic.running=false;
  }
  if(playing){await io.rate(0);const jde=await io.jde();fraction=Math.max(0,Math.min(1,(jde-first)/(last-first)));playing=false;}
 }
 async function manual(){if(cinematic.enabled){await freeze();cinematic.enabled=false;cinematic.running=false;cinematic.phase='manual';if(pacing!==standard){if(playing){const jde=await io.jde();startFraction=Math.max(0,Math.min(1,(jde-first)/(last-first)));liveRate=standard.rateAt(startFraction);await io.rate(liveRate);anchor=now();}pacing=standard;}}}
 async function prepare(){
  await pause();if(fraction!==0)await position(0);
  const state=await io.cinematic('Earth',0);await io.finishCinematic('Earth');camera.fov=state.fov;focusTarget='Earth';
  pacing=showPacing;
  Object.assign(cinematic,{enabled:true,phase:'earth',running:false,remaining:intro.earthHoldMs,marsLocked:false});
 }
 async function play(){
  if(cinematic.enabled&&['earth','pullback','reframe'].includes(cinematic.phase)){
   if(cinematic.running)return;
   if(cinematic.phase!=='earth')await io.cinematic(cinematic.phase==='pullback'?'overview':'reframe',cinematic.remaining/1000);
   cinematic.started=now();cinematic.running=true;return;
  }
  if(!playing){if(fraction>=1)await position(0);liveRate = pacing.rateAt(fraction); await io.rate(sampledCruise()?0:liveRate);anchor=now();startFraction=fraction;playing=true;if(cinematic.enabled){cinematic.phase='cruise';cinematic.running=true;}}
 }
 function scene(fn){
  if(scenePending)return;scenePending=true;const version=sceneVersion;
  void enqueue(async()=>{if(version===sceneVersion)await fn(version);}).catch(e=>{error=e.message;playing=false;cinematic.running=false;void io.stop();}).finally(()=>{scenePending=false;});
 }
 const timer=interval(()=>{
  if(closed)return;
  if(cinematic.enabled&&cinematic.running&&['earth','pullback','reframe'].includes(cinematic.phase)&&now()-cinematic.started>=cinematic.remaining){
   scene(async version=>{
    if(cinematic.phase==='earth'){
     Object.assign(cinematic,{phase:'pullback',started:now(),remaining:intro.pullbackMs});
     const state=await io.cinematic('overview',intro.pullbackMs/1000);if(version!==sceneVersion)return;
     camera.fov=state.fov;focusTarget='Earth';cinematic.started=now();
    }else if(cinematic.phase==='pullback'){
     await io.finishCinematic('overview');if(version!==sceneVersion)return;
     Object.assign(cinematic,{phase:'reframe',started:now(),remaining:intro.reframeMs});
     const state=await io.cinematic('reframe',intro.reframeMs/1000);if(version!==sceneVersion)return;
     camera.fov=state.fov;focusTarget=null;cinematic.started=now();
    }else{await io.finishCinematic('reframe');if(version!==sceneVersion)return;cinematic.phase='cruise';await play();}
   });
  }
  if(!playing)return;const next=clockFraction();
    if(!sampledCruise())fraction=Math.min(.9999,next);
    if (sampledCruise() && next < pacing.slowStart) {
      // Report the last applied epoch, not the wall-clock target for a pending write.
      scene(async()=>{
        if(!playing||!sampledCruise())return;
        const applied=Math.min(clockFraction(),pacing.slowStart);
        await io.cruiseEpoch(first+(last-first)*applied);
        fraction=applied;
      });
      return;
    }
    if ((next < 1 || sampledCruise()) && next >= pacing.slowStart && liveRate > pacing.approachRate) {
      scene(async version => {
        if (version !== sceneVersion || !playing || clockFraction()<pacing.slowStart || liveRate<=pacing.approachRate) return;
        // Change the native clock rate in place. Read back its epoch rather
        // than jumping the rendered planet to a guessed timeline position.
        // Confirm the bounded boundary before releasing the continuous clock.
        if(sampledCruise())await io.epoch(first+(last-first)*pacing.slowStart);
        await io.rate(pacing.approachRate);
        const jde = await io.jde();
        // A queued control has not run yet. Commit the clock change already
        // sent to native Stellarium so the boundary write cannot repeat.
        const actual = (jde - first) / (last - first);
        startFraction = Math.max(pacing.slowStart, Math.min(1, Number.isFinite(actual) ? actual : next));
        fraction = Math.min(.9999, startFraction);
        anchor = now();
        liveRate = pacing.approachRate;
      });
      return;
    }
  if(next===1)scene(async version=>{if(!playing)return;if(cinematic.enabled)await io.finishCinematic('Mars');if(version!==sceneVersion)return;await position(1);if(cinematic.enabled){cinematic.phase='arrival';cinematic.running=false;}});
  else if(cinematic.enabled&&cinematic.phase==='mars-center'&&now()-cinematic.started>=cinematic.remaining)scene(async version=>{
   await io.finishCinematic('mars-center');if(version!==sceneVersion)return;cinematic.marsLocked=true;
   cinematic.phase='approach';
   const state=await io.cinematic('Mars',closeupSeconds());if(version!==sceneVersion)return;
   focusTarget='Mars';camera.fov=state.fov;
  });
  else if(cinematic.enabled&&cinematic.phase==='cruise'&&next>=pacing.closeupStart)scene(async version=>{
   if(cinematic.marsLocked){cinematic.phase='approach';const state=await io.cinematic('Mars',closeupSeconds());if(version===sceneVersion)camera.fov=state.fov;return;}
   const remaining=Math.min(MARS_CINEMATIC.marsCenterMs,Math.max(0,pacing.secondsLeft(clockFraction())*1000*.25));
   Object.assign(cinematic,{phase:'mars-center',started:now(),remaining});
   const state=await io.cinematic('mars-center',remaining/1000);if(version!==sceneVersion)return;
   focusTarget='Mars';camera.fov=state.fov;cinematic.started=now();
  });
 },100);timer?.unref?.();
 return {
  snapshot(){if(playing&&!sampledCruise())fraction=Math.min(.9999,clockFraction());return snapshot();},
  command(body){
   const duplicatePlay=body.action==='play'&&(playing||cinematic.running);
   if(!['play','resize','stars'].includes(body.action))sceneVersion++;
   return enqueue(async()=>{
   let objectInfo;
   const cruiseSeek=io.inPlace&&body.action==='seek'&&cinematic.enabled&&cinematic.phase==='cruise'&&body.fraction<pacing.closeupStart;
   if(!cruiseSeek&&['camera','view','inspect','pick','seek','replay','manual'].includes(body.action))await manual();
   if(body.action==='pause')await pause();
   if(body.action==='prepare')await prepare();
   if(body.action==='tour'){if(!(cinematic.enabled&&cinematic.phase==='earth'&&!cinematic.running&&fraction===0&&cinematic.remaining===intro.earthHoldMs))await prepare();await play();}
   if(body.action==='seek'){if(cruiseSeek)await pause();await position(body.fraction);}
   if(body.action==='replay')await position(0);
   if(body.action==='resize')await io.resize({width:body.width,height:body.height});
   if(body.action==='camera'){await io.camera(body);camera=validateMarsCamera(body);focusTarget=null;}
   if(body.action==='view'){const result=await io.gesture(body);camera.fov=result.fov;}
   if(body.action==='stars'){await io.stars(body.enhanced);enhancedStars=body.enhanced;}
   if(body.action==='inspect'||body.action==='pick'){
    const result=body.action==='inspect'?await io.inspect(body):await io.pick(Object.fromEntries(PICK_FIELDS.map(k=>[k,body[k]])),body.animate!==false);
    objectInfo=result.objectInfo;if(result.target){focusTarget=result.target;camera.fov=result.fov;}
   }
   if(['play','replay'].includes(body.action)&&!(duplicatePlay&&fraction===1))await play();
   return {...snapshot(),...(objectInfo?{objectInfo}:{})};
   });
  },
  async stop(){if(closed)return;closed=true;sceneVersion++;playing=false;cinematic.running=false;clear(timer);await io.stop();await queue;},
  capture:()=>{if(closed||error)throw Error(error||'Native mission is closed.');return io.capture();}
 };
}

export async function launchNativeMission(route,size,signal,inPlace=null){
 const catalog=inPlace?null:nativeMarsCatalog('',route,{cameras:true}),secret=inPlace?.secret??credential();if(!secret)throw Error('Start the local planetarium before opening the native mission.');
 const headers={Authorization:'Basic '+Buffer.from(':'+secret).toString('base64')};let zoom,child,startedAt,stopping=false,stopped,wire=Promise.resolve(),catalogLease;
 const stop=()=>stopped??=(async()=>{stopping=true;await zoom?.stop();if(inPlace){await wire;await catalogLease?.close();}else if(child&&child.exitCode===null){const done=new Promise(resolve=>child.once('exit',resolve));child.kill();await Promise.race([done,delay(3000)]);}})();
 async function request(path,params={},post=false,cleanup=false){
  if(!cleanup){signal.throwIfAborted();if(stopping)throw Error('Native mission stopped.');}
  const response=await fetch((inPlace?`http://127.0.0.1:${inPlace.port}`:endpoint)+'/api/'+path+'?'+new URLSearchParams(params),{method:post?'POST':'GET',headers,redirect:'error',signal:cleanup?AbortSignal.timeout(5000):AbortSignal.any([signal,AbortSignal.timeout(5000)])});
  if(!response.ok)throw Object.assign(Error('Native mission '+path+' failed (HTTP '+response.status+').'),{status:response.status});
  let bytes=0,parts=[];for await(const part of response.body){bytes+=part.length;if(bytes>256000)throw Error('Native mission response exceeds limit.');parts.push(part);}const text=Buffer.concat(parts).toString('utf8');
  if(!post)return params.format==='html'?text:JSON.parse(text);if(text.trim()!=='ok'&&!(path==='main/focus'&&text.trim()==='true'))throw Error('Stellarium did not accept the native mission operation.');
 }
 const code=text=>{const task=wire.then(async()=>{await request('scripts/direct',{code:text},true);await delay(12,undefined,{signal});});wire=task.catch(()=>{});return task;};
 let viewCache=null,viewAt=0,starBaseline=null,cinematicTarget=null,earthReady=false;
 zoom=createCinematicZoom({write:fov=>code('StelMovementMgr.zoomTo('+fov+',0.06);')});
 async function selected(){
  let info;try{info=await request('objects/info',{format:'json'});}catch(e){if(e.status===404)return {selected:false,at:Date.now()};throw e;}
  const html=await request('objects/info',{format:'html'}),s=await request('main/status');
  return {selected:true,name:info['localized-name']||info.name||'Selected object',info,html,context:{utc:s.time.utc,location:s.location.name},at:Date.now(),source:'Stellarium 26.3 native mission object information'};
 }
 async function setProperties(values){for(const [id,value]of Object.entries(values))await request('stelproperty/set',{id,value},true);const read=await request('stelproperty/list');if(Object.entries(values).some(([id,value])=>typeof value==='number'?!Number.isFinite(read[id]?.value)||Math.abs(read[id].value-value)>.0001:read[id]?.value!==value))throw Error('Mission presentation settings did not match readback.');}
 const io={stop,inPlace:Boolean(inPlace),
  async rate(timerate){await request('main/time',{timerate},true);if(Math.abs((await request('main/status')).time.timerate-timerate)>1e-8)throw Error('Native mission clock rate did not match.');},
  async jde(){const s=await request('main/status');return s.time.jday+s.time.deltaT;},
  async cruiseEpoch(jde){const s=await request('main/status');await request('main/time',{time:jde-s.time.deltaT,timerate:0},true);},
  async epoch(jde){let s=await request('main/status');for(let i=0;i<3;i++){await request('main/time',{time:jde-s.time.deltaT,timerate:0},true);await delay(65,undefined,{signal});s=await request('main/status');}if(Math.abs(s.time.jday+s.time.deltaT-jde)>1e-8)throw Error('Native mission clock readback did not match.');},
  async resize(value){if(inPlace)throw Error('In-place Mars keeps the native window size.');await request('main/window',{w:value.width,h:value.height},true);await delay(100,undefined,{signal});},
  async camera(body){
   const pose=validateMarsCamera(body),duration=body.animate===false?0:.55,name=marsCameraName(pose.azimuth,pose.elevation);viewCache=null;
   await code('core.setMountMode("equatorial");core.selectObjectByName("Sun",false);StelMovementMgr.setFlagTracking(true);core.setObserverLocation(0,90,0,'+duration+',"Mars mission overview","'+name+'");core.moveToObject("Sun",'+duration+');StelMovementMgr.zoomTo('+pose.fov+','+duration+');');
   await delay(duration*1000+120,undefined,{signal});
   // Track through the observer transition, then retain the spacecraft marker.
   const s=await request('main/status'),sun=await request('objects/info',{name:'Sun',format:'json'}),v=JSON.parse((await request('main/view',{coord:'j2000',ref:'off'})).j2000),p=await request('stelproperty/list'),ra=sun.raJ2000*Math.PI/180,dec=sun.decJ2000*Math.PI/180,target=[Math.cos(ra)*Math.cos(dec),Math.sin(ra)*Math.cos(dec),Math.sin(dec)];
   if(s.location.planet!==name||!Number.isFinite(s.view.fov)||Math.abs(s.view.fov-pose.fov)>.03||![ra,dec].every(Number.isFinite)||!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite)||Math.hypot(...v)<.5||v.reduce((sum,x,i)=>sum+x*target[i],0)/Math.hypot(...v)<.99999||Object.entries(MISSION_ENVIRONMENT).some(([k,value])=>p[k]?.value!==value))throw Error('Native camera angle/target/environment did not match readback.');
   await code('StelMovementMgr.setFlagTracking(false);core.selectObjectByName("'+MARS_SPACECRAFT+'",false);SolarSystem.setFlagOrbits(true);SolarSystem.setFlagLabels(true);');
  },
  async gesture({dx,dy,zoom}){
   if(!viewCache||performance.now()-viewAt>500){const s=await request('main/status'),v=JSON.parse((await request('main/view',{coord:'j2000',ref:'off'})).j2000);if(!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite)||Math.hypot(...v)<.5)throw Error('Native mission camera unavailable.');viewCache={fov:s.view.fov,az:Math.atan2(v[1],v[0]),alt:Math.asin(v[2]/Math.hypot(...v))};}
   if(dx||dy){await code('StelMovementMgr.setFlagTracking(false);');const scale=viewCache.fov*Math.PI/180;viewCache.az+=dx*scale/Math.max(.1,Math.cos(viewCache.alt));viewCache.alt=Math.max(-Math.PI/2+.00001,Math.min(Math.PI/2-.00001,viewCache.alt+dy*scale));const a=viewCache.az,h=viewCache.alt;await request('main/view',{j2000:JSON.stringify([Math.cos(a)*Math.cos(h),Math.sin(a)*Math.cos(h),Math.sin(h)]),ref:'off'},true);}
   if(zoom){viewCache.fov=Math.max(MARS_INSPECTION_MIN_FOV_DEG,Math.min(20,viewCache.fov*Math.exp(zoom)));await request('main/fov',{fov:viewCache.fov},true);}
   viewAt=performance.now();return {fov:viewCache.fov};
  },
  async cinematic(target,seconds){
   const names={Earth:'Earth',overview:'Earth',reframe:'Sun','mars-center':'Mars',Mars:'Mars'};
   if(!Object.hasOwn(names,target)||!Number.isFinite(seconds)||seconds<0||seconds>20)throw Error('Invalid cinematic camera stage.');
   await zoom.stop();zoom.check();const name=names[target],fov=['overview','reframe'].includes(target)?5:target==='mars-center'?(await request('stelproperty/list'))['StelMovementMgr.currentFov'].value:marsPlanetFraming(await request('objects/info',{name,format:'json'}));viewCache=null;
   const settledFov=inPlace?Math.max(.00139,fov):fov;
   const zoomOnly=target==='overview'||target==='Mars',animateZoom=zoomOnly&&seconds>0;
   const startFov=animateZoom?(await request('stelproperty/list'))['StelMovementMgr.currentFov'].value:settledFov;
   if(zoomOnly&&(await request('objects/info',{format:'json'})).name!==name)throw Error('Native cinematic tracking target changed.');
   await code('SolarSystem.setFlagOrbits(true);SolarSystem.setFlagLabels(true);'+(zoomOnly?'if(!StelMovementMgr.getFlagTracking())StelMovementMgr.setFlagTracking(true);':'core.selectObjectByName("'+name+'",false);StelMovementMgr.setFlagTracking(true);core.moveToObject("'+name+'",'+seconds+');')+'StelMovementMgr.zoomTo('+startFov+','+(zoomOnly?0:seconds)+');');
   if(animateZoom)await zoom.start(startFov,settledFov,seconds);
   cinematicTarget={stage:target,name,fov:settledFov};if(seconds===0)await delay(150,undefined,{signal});
   // Let the native surface texture load before the web stream is revealed;
   // otherwise its first frame can still contain the previous overview.
   if(target==='Earth'&&!earthReady){await delay(1500,undefined,{signal});if(!inPlace)await io.capture();earthReady=true;}
   return {fov:settledFov};
  },
  async finishCinematic(target){
   zoom.check();
   const expected=cinematicTarget?.name;if(cinematicTarget?.stage!==target)throw Error('Native cinematic target is unavailable.');
   // main/status reports the zoom target during a tween. Read the displayed
   // FOV property so the intro/arrival cannot finish ahead of the actual view.
   let settled=false;for(let i=0;i<10;i++){const p=await request('stelproperty/list'),fov=p['StelMovementMgr.currentFov']?.value;if(Number.isFinite(fov)&&Math.abs(fov-cinematicTarget.fov)<=Math.max(1e-9,cinematicTarget.fov*.02)&&p['StelMovementMgr.tracking']?.value===true){settled=true;break;}await delay(60,undefined,{signal});}
   if(!settled||(await request('objects/info',{format:'json'})).name!==expected)throw Error('Native cinematic framing did not settle.');
   if(target==='reframe')await code('StelMovementMgr.setFlagTracking(false);core.selectObjectByName("'+MARS_SPACECRAFT+'",false);');
  },
  async freezeCinematic(keepTracking=false){
   await zoom.stop();zoom.check();
   // Moving to fixed coordinates clears native selection. Retain the fixed
   // stage target so a zoom-only resume can restore tracking without a pan.
   const target=cinematicTarget?.name;
   if(!keepTracking&&!['Earth','Sun','Mars'].includes(target))throw Error('Native cinematic pause target is unavailable.');
   await code('var rtxFov=StelMovementMgr.getCurrentFov();'+(keepTracking?'':'var rtxRa=core.getViewRaJ2000Angle();var rtxDec=core.getViewDecJ2000Angle();StelMovementMgr.setFlagTracking(false);core.moveToRaDecJ2000(rtxRa+"d",rtxDec+"d",0);core.selectObjectByName("'+target+'",false);')+'StelMovementMgr.zoomTo(rtxFov,0);');
   await delay(70,undefined,{signal});viewCache=null;const fov=(await request('main/status')).view.fov;if(!Number.isFinite(fov)||fov<MARS_INSPECTION_MIN_FOV_DEG||fov>20)throw Error('Native camera pause did not match readback.');return {fov};
  },
  async inspect({target,animate=true}){
   if(!MARS_INSPECTION_TARGETS.includes(target))throw Error('Choose Earth or Mars for a mission close-up.');
   const fov=marsPlanetFraming(await request('objects/info',{name:target,format:'json'})),duration=animate ? .9 : 0;viewCache=null;
   await code('SolarSystem.setFlagOrbits(true);SolarSystem.setFlagLabels(true);core.selectObjectByName("'+target+'",true);StelMovementMgr.setFlagTracking(true);core.moveToObject("'+target+'",'+duration+');StelMovementMgr.zoomTo('+fov+','+duration+');');
   await delay(duration*1000+120,undefined,{signal});const s=await request('main/status'),objectInfo=await selected();
   if(objectInfo.info?.name!==target||!Number.isFinite(s.view.fov)||Math.abs(s.view.fov-fov)>fov*.02)throw Error('Native planet close-up did not match readback.');
   return {target,fov:s.view.fov,objectInfo};
  },
  async pick(point,animate){
   if(inPlace)throw Error('Use the native window rather than preview picking.');
   await nativePick(point,{identity:{pid:child.pid,startedAt}});await delay(80,undefined,{signal});const objectInfo=await selected();
   if(MARS_INSPECTION_TARGETS.includes(objectInfo.info?.name))return io.inspect({target:objectInfo.info.name,animate});
   return {objectInfo};
  },
  async stars(enhanced){
   if(!starBaseline){const p=await request('stelproperty/list');starBaseline=Object.fromEntries(Object.keys(ENHANCED_STARS).map(id=>{if(!p[id]?.isWritable)throw Error('Native star presentation control unavailable.');return [id,p[id].value];}));}
   await setProperties(enhanced?ENHANCED_STARS:starBaseline);
  },
  capture:inPlace?()=>{throw Error('In-place Mars has no preview frame stream.');}:createFrameCapture({path:new URL('frames/mars-live.jpg',profile),capture:()=>code('core.screenshot("mars-live",false,"",true,"jpg");'),timeout:3000})
 };
 try{
 if(inPlace){
  if(![8095,8295].includes(inPlace.port))throw Error('Invalid native sky port.');
  catalogLease=await attachMarsCatalog({...inPlace,route,request:(path,params,post)=>request(path,params,post,true)});
  signal.throwIfAborted();
 }else{
  // Refuse any existing listener, including a retained developer proof. Never
  // adopt or terminate a renderer this session did not launch.
  const occupied=await nativePortOccupied(marsPort);
  if(occupied)throw Error('The native mission port is occupied. Close the separate native proof window and try again.');
  signal.throwIfAborted();await mkdir(new URL('data/',profile),{recursive:true});await mkdir(new URL('frames/',profile),{recursive:true});await writeFile(new URL('data/ssystem_minor.ini',profile),catalog.text);
  let config=await readFile(new URL('profile/config.ini',base),'utf8');const block=/\[plugins_load_at_startup\][\s\S]*?(?=\n\[)/;
  const skyPortLine=new RegExp(`^(port\\s*=\\s*)${skyPort}[ \\t]*$`,'m');
  if(!block.test(config)||!skyPortLine.test(config))throw Error('The staged native configuration is incompatible.');
  config=config.replace(block,'[plugins_load_at_startup]\nRemoteControl = true\n').replace(skyPortLine,(_,prefix)=>prefix+marsPort);
  // A private user-profile setting permits planet-scale inspection from the
  // distant presentation observer. The installed runtime and main sky keep
  // their original five-arcsecond floor.
  if(!/\[navigation\]/.test(config))throw Error('Native mission navigation configuration is missing.');
  config=/^min_fov\s*=.*$/m.test(config)?config.replace(/^min_fov\s*=.*$/m,'min_fov = '+MARS_INSPECTION_MIN_FOV_DEG):config.replace('[navigation]','[navigation]\nmin_fov = '+MARS_INSPECTION_MIN_FOV_DEG);
  await writeFile(new URL('config.ini',profile),config);signal.throwIfAborted();
  startedAt=Date.now();
  child=spawn(fileURLToPath(runtimePath),['--user-dir',fileURLToPath(profile),'--config-file',fileURLToPath(new URL('config.ini',profile)),'--screenshot-dir',fileURLToPath(new URL('frames/',profile)),'--full-screen','no'],{cwd:fileURLToPath(new URL('win64/app/',base)),windowsHide:false,stdio:'ignore'});
  if(child.pid)await writeFile(new URL('process.json',profile),JSON.stringify({pid:child.pid,startedAt:Date.now()}));
  let launchError;child.on('error',e=>{launchError=e;});
  const abort=()=>{void stop();};signal.addEventListener('abort',abort,{once:true});child.once('exit',()=>signal.removeEventListener('abort',abort));
  let ready=false;for(let i=0;i<100;i++){await delay(250,undefined,{signal});if(launchError)throw launchError;if(child.exitCode!==null)throw Error('Native mission renderer exited during startup.');try{await request('main/status');ready=true;break;}catch{signal.throwIfAborted();}}if(!ready)throw Error('Native mission renderer did not become ready.');
  await io.resize(size);
 }
  await setProperties(MISSION_ENVIRONMENT);
  await code((inPlace?'':'core.setGuiVisible(false);core.setMinFps(30);core.setMaxFps(60);')+'core.setTimeRate(0);core.setMountMode("equatorial");core.setObserverLocation(0,90,0,0,"Mars mission overview","'+marsCameraName(0,1)+'");SolarSystem.setFlagLightTravelTime(false);');
  for(const id of ['StelCore.flagUseAberration','StelCore.flagUseNutation'])await request('stelproperty/set',{id,value:false},true);
  await delay(400,undefined,{signal});await io.epoch(route.path[0].jd);await request('main/focus',{target:'Sun',mode:'center'},true);await delay(1500,undefined,{signal});
  await code('core.selectObjectByName("Sun",false);StelMovementMgr.setFlagTracking(true);StelMovementMgr.zoomTo(5,1.5);SolarSystem.setFlagOrbits(true);SolarSystem.setFlagPlanetsOrbits(true);SolarSystem.setFlagPlanetsOrbitsOnly(false);SolarSystem.setFlagPermanentOrbits(true);SolarSystem.setFlagLabels(true);SolarSystem.setLabelsAmount(8);');
  await delay(1700,undefined,{signal});
  await code('StelMovementMgr.setFlagTracking(false);core.selectObjectByName("'+MARS_SPACECRAFT+'",false);SolarSystem.setFlagIsolatedOrbits(false);SolarSystem.setFlagIsolatedTrails(true);SolarSystem.setNumberIsolatedTrails(1);SolarSystem.setFlagTrails(false);'+(inPlace?'':MISSION_LABEL));
  const s=await request('main/status'),p=await request('stelproperty/list'),ship=await request('objects/info',{name:MARS_SPACECRAFT,format:'json'});
  if(s.location.planet!==marsCameraName(0,1)||Math.abs(s.view.fov-5)>.01||ship['object-type']!=='artificial'||['SolarSystem.flagLightTravelTime','StelCore.flagUseAberration','StelCore.flagUseNutation'].some(k=>p[k]?.value!==false))throw Error('Native mission scene did not pass readback.');
  await code(MISSION_PATH_STYLE);
  const colors=await request('stelproperty/list'),cyan=colors['SolarSystem.orbitsColor']?.value;
  const rgb=typeof cyan==='string'?JSON.parse(cyan):cyan;
  if(colors['SolarSystem.orbitColorStyle']?.value!=='groups'||!Array.isArray(rgb)||rgb.length!==3||rgb.some((n,i)=>!Number.isFinite(n)||Math.abs(n-[.12,.5,.6][i])>.0001))throw Error('Native spacecraft path color did not match readback.');
  await io.stars(false);
  if(!inPlace)await io.capture();return io;
 }catch(e){try{await stop();}catch(cleanup){throw new AggregateError([e,cleanup],'Mars startup and cleanup failed.');}throw e;}
}

// One server-held route/session. A short lease handles vanished tabs, while
// client close/abort, Reset, navigation and server shutdown clean up eagerly.
export function createNativeMarsService({launch=launchNativeMission,leaseMs=45000}={}){
 let active=null,closing=null,closingInPlace=false;
 const matches=owner=>active&&active.owner.missionId===owner.missionId&&active.owner.requestId===owner.requestId;
 const requireOwner=owner=>{validateMarsNativeOwner(owner);if(!matches(owner))throw Error('This native mission is no longer active.');active.touched=Date.now();return active;};
 async function close(owner){if(owner&&!matches(owner))return {closed:true};if(closing)return closing;const old=active;if(!old)return {closed:true};active=null;closingInPlace=old.inPlace;old.controller.abort();closing=(async()=>{await old.player?.stop();await old.pending?.catch(()=>{});return {closed:true};})();try{return await closing;}finally{closing=null;closingInPlace=false;}}
 const lease=setInterval(()=>{if(active&&Date.now()-active.touched>leaseMs&&!(active.inPlace&&active.player?.snapshot().cinematic.phase==='arrival'))void close().catch(()=>{});},Math.min(10000,leaseMs));lease.unref?.();
 return {
  async open(body,route,signal,inPlace=null){
   const owner=validateMarsNativeOwner(body),size=inPlace?null:validateViewportSize({width:body.width,height:body.height});
   if(active||closing)throw Error('A native mission is already open, starting or closing. Wait for it to close before opening another.');
   const state={owner,controller:new AbortController(),player:null,touched:Date.now(),inPlace:Boolean(inPlace)};active=state;
   const abort=()=>state.controller.abort();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
   state.pending=(async()=>{const io=await launch(route,size,state.controller.signal,inPlace);if(active!==state||state.controller.signal.aborted){await io.stop();throw Error('Native mission opening was cancelled.');}state.player=createNativeMarsPlayer(io,route);return {...owner,...state.player.snapshot(),...(inPlace?{presentation:'in-place'}:{})};})();
   try{return await state.pending;}catch(e){if(active===state)active=null;throw e;}finally{signal?.removeEventListener('abort',abort);}
  },
  status(owner){const state=requireOwner(owner);if(!state.player)throw Error('Native mission is still opening.');return {...state.owner,...state.player.snapshot()};},
  async control(body){validateMarsNativeControl(body);if(body.action==='close')return close(body);const state=requireOwner(body);if(!state.player)throw Error('Native mission is still opening.');return {...state.owner,...await state.player.command(body)};},
  capture(owner){const state=requireOwner(owner);if(!state.player)throw Error('Native mission is still opening.');return state.player.capture();},
  inPlaceActive:()=>Boolean(active?.inPlace||closingInPlace),
  close,
  async dispose(){clearInterval(lease);await close();}
 };
}
