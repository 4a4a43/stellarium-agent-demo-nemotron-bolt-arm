import {journalRun} from './investigation-journal.js';
import {createMarsPlot} from './mars-plot.js';
import {createMissionClock,missionTelemetry,MISSION_PLAYBACK_MS} from './mars-playback.js';
import {createMarsNativeView} from './stellarium-agent-mars-native.js';
import {initMarsSurface} from './mars-surface.js';
import {organizedObjectInfo} from './stellarium-agent-inspector.js';
const $=id=>document.getElementById(id);
export function createCelestialMars({onClose}){
 let journal,autoOpen=false,player=null,plot=null,report=null,busy=false,nativeMode=false,nativeOpening=false,seekTimer=null,arrived=false,cameraPose={azimuth:0,elevation:1,fov:5};const reduced=matchMedia('(prefers-reduced-motion: reduce)'),view=$('celestial-mars-view'),details=$('celestial-mars-details'),viewport=document.querySelector('.celestial-viewport');
 // Keep the rendered scene in the shared viewport; controls must not shrink it.
 const missionControls=document.createElement('section');
 missionControls.id='celestial-mars-controls-panel';missionControls.hidden=true;
 missionControls.setAttribute('aria-label','Mars mission controls');
 for(const node of [...view.children])if(node.id!=='celestial-mars-media')missionControls.append(node);
 const queryBar=document.querySelector('.celestial-query-bar');
 queryBar.after($('mars-launch-options'),missionControls);
 const dashboard=$('mars-flight-dashboard'),instruments=$('mars-flight-instruments'),narrow=matchMedia('(max-width:650px)');
 instruments.open=!narrow.matches;narrow.addEventListener('change',()=>{instruments.open=!narrow.matches;});
 // Position the existing panels together without making them flex items of the sky.
 const overlay=location.pathname.replace(/\/$/,'')==='/stellarium-agent'?document.createElement('div'):null;
 if(overlay)overlay.className='mars-flight-overlay';
 function mountFlightPanels(host){
  if(overlay)host.append(overlay);
  (overlay||host).append(dashboard,$('celestial-mars-arrival'));
 }
 function clearArrival(){arrived=false;$('celestial-mars-arrival').hidden=true;}
 function arrival(complete){
  if(!complete||arrived)return;arrived=true;
  const route=report.route;journal?.end('mars-transfer',route.days);
  const date=$('celestial-mars-arrival-date');
  date.dateTime=route.arrivalUtc;
  date.textContent=new Date(route.arrivalUtc).toLocaleDateString(undefined,{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});
  $('mars-arrival-criterion').textContent=route.selection+' This speed score is not fuel consumption or a complete burn budget.';
  $('mars-arrival-flight').textContent=route.days+' days';
  $('mars-arrival-candidates').textContent=route.counts.solved.toLocaleString();
  $('mars-arrival-score').textContent=route.scoreKmS.toFixed(2)+' km/s';
  $('mars-arrival-boundary').hidden=!route.boundaryWinner;
  $('celestial-mars-arrival').hidden=false;
 }
 function closeArrival(){
  $('celestial-mars-arrival').hidden=true;
  (nativeMode?$('celestial-mars-native-frame'):$('celestial-mars-plot')).focus({preventScroll:true});
 }
 function closeInfo(){$('mars-object-info').hidden=true;$('mars-object-data').replaceChildren();}
 function showInfo(data){$('mars-object-info').hidden=false;$('mars-object-name').textContent=data.selected?data.name:'No object selected';$('mars-object-context').textContent=data.context?.utc?'STELLARIUM · '+data.context.utc+' · mission time':'Local mission viewer';$('mars-object-data').replaceChildren(data.selected?organizedObjectInfo(data):document.createTextNode('Click closer to a visible object, or use Inspect Earth or Inspect Mars.'));$('mars-object-info').scrollTop=0;}
 let nativePlaybackRate = null;
 function syncNative(state){
   nativePlaybackRate = state.playbackDaysPerSecond;
  if(!nativeMode||!report)return;
  $('celestial-mars-native-status').hidden=true;
  $('celestial-mars-renderer').textContent=state.focusTarget?'Native Stellarium · '+state.focusTarget+' close-up · mission-time simulation':'Native Stellarium · planned transfer orbit · enlarged spacecraft marker';
  if(state.camera&&!native.cameraBusy)cameraPose={...state.camera};
  if(state.objectInfo)showInfo(state.objectInfo);
  for(const target of ['Earth','Mars'])$('mars-inspect-'+target.toLowerCase()).setAttribute('aria-pressed',String(state.focusTarget===target));
  if(typeof state.enhancedStars==='boolean')$('mars-enhanced-stars').checked=state.enhancedStars;
  unlock();update(state);
 }
 function showInspectionError(message){
  if(!nativeMode||!report)return;
  $('mars-object-info').hidden=false;$('mars-object-name').textContent='Selection unavailable';
  $('mars-object-context').textContent='Your mission is retained.';$('mars-object-data').textContent=message;unlock();
 }
 function showNativeError(message){
  if(!nativeMode||!report)return;
  nativeOpening=false;clearArrival();closeInfo();dashboard.hidden=true;$('celestial-mars-native-frame').hidden=true;
  $('celestial-mars-native-status').hidden=false;
  $('celestial-mars-native-status').textContent=message+' Choose Mission planner, or Stellarium view to retry.';
  unlock();$('celestial-mars-phase').textContent='Native view unavailable · your validated route is retained.';
 }
 const native=createMarsNativeView({image:$('celestial-mars-native-frame'),onState:syncNative,onInspectionError:showInspectionError,onError:showNativeError});
 const surface=initMarsSurface({image:$('celestial-mars-native-frame'),enabled:()=>nativeMode&&native.ready&&!busy&&!nativeOpening&&!native.cameraBusy,gesture:value=>native.gesture(value),reset:resetCamera,picked:point=>void native.command('pick',{...point,animate:!reduced.matches})});
 const cameraControls=['mars-orbit-left','mars-orbit-right','mars-tilt-up','mars-tilt-down','mars-zoom-in','mars-zoom-out','mars-camera-reset','mars-enhanced-stars','mars-inspect-earth','mars-inspect-mars'];
 function unlock(){for(const id of controls)$(id).disabled=busy||nativeMode&&nativeOpening&&!['celestial-mars-return','celestial-mars-diagram'].includes(id);for(const id of cameraControls)$(id).disabled=busy||!native.ready||nativeOpening;$('mars-tilt-up').disabled||=cameraPose.elevation===3;$('mars-tilt-down').disabled||=cameraPose.elevation===0;}
 function setCamera(yaw,tilt){if(busy||!native.ready)return;closeInfo();cameraPose={...cameraPose,fov:Math.max(1.5,cameraPose.fov),azimuth:(cameraPose.azimuth+yaw+8)%8,elevation:Math.max(0,Math.min(3,cameraPose.elevation+tilt))};native.camera({...cameraPose,animate:!reduced.matches});unlock();}
 function resetCamera(){if(busy||!native.ready)return;closeInfo();cameraPose={azimuth:0,elevation:1,fov:5};native.camera({...cameraPose,animate:!reduced.matches});unlock();}
 function pause(){if(nativeMode)void native.command('pause');else player?.pause();}
 function nativeSize(){const rect=$('celestial-mars-native-stage').getBoundingClientRect(),scale=Math.min(1,2560/rect.width,1440/rect.height,Math.sqrt(3000000/(rect.width*rect.height)));return {width:Math.max(320,Math.round(rect.width*scale)),height:Math.max(100,Math.round(rect.height*scale))};}
 function mode(value){
  surface.clear();closeInfo();mountFlightPanels(value?$('celestial-mars-native-stage'):$('celestial-mars-media'));dashboard.hidden=false;nativeMode=value;$('celestial-mars-camera-controls').hidden=!value;$('celestial-mars-plot').toggleAttribute('hidden',value);$('celestial-mars-native-stage').hidden=!value;$('celestial-mars-native-frame').hidden=true;$('celestial-mars-native-status').hidden=!value;
  $('celestial-mars-diagram').setAttribute('aria-pressed',String(!value));$('celestial-mars-native').setAttribute('aria-pressed',String(value));
  $('data-badge').textContent=value?'STELLARIUM · MISSION':'MISSION SIMULATION';$('celestial-mars-renderer').textContent=value?'Native Stellarium · full transfer ellipse · enlarged spacecraft marker':'Mission simulation · Sun-centered · enlarged symbols';
 }
 function diagram(){if(!report)return;clearTimeout(seekTimer);const fraction=Number($('celestial-mars-timeline').value)/report.route.days;native.close();nativeOpening=false;mode(false);player?.seek(fraction);unlock();}
 async function openNative(){
  if(busy||nativeOpening||!report)return;clearArrival();player?.pause();nativeOpening=true;mode(true);unlock();$('celestial-mars-native-status').textContent='Opening your journey in Stellarium…';
  const mission=report;
  if(await native.open(report.nativeMissionId,nativeSize(),{cinematic:!reduced.matches})){if(report!==mission||!nativeMode)return;nativeOpening=false;unlock();if(reduced.matches)void native.command('manual');else if(!document.hidden)void native.command('tour');}
 }
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 function updateDashboard(fraction,playing,cinematic){
  const data=missionTelemetry(report.route,fraction),clock=$('mars-flight-clock');
  clock.dateTime=data.utc;
  $('mars-flight-date').textContent=new Date(data.utc).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  $('mars-flight-time').textContent=data.utc.slice(11,19);
  const duration=seconds=>{const s=Math.floor(Math.max(0,seconds)),pad=n=>String(n).padStart(2,'0');return String(Math.floor(s/86400)).padStart(3,'0')+'d '+pad(Math.floor(s/3600)%24)+':'+pad(Math.floor(s/60)%60)+':'+pad(s%60);};
  $('mars-flight-elapsed').textContent='T+ '+duration(data.elapsedSeconds);
  $('mars-flight-remaining').textContent=duration(data.remainingSeconds);
  $('mars-flight-speed').textContent=data.speedKmS.toFixed(2);$('mars-flight-speed').dataset.kmS=String(data.speedKmS);
  const distance=$('mars-flight-distance'),far=data.distanceToMarsKm>=1e6;
  distance.textContent=far?(data.distanceToMarsKm/1e6).toFixed(1):data.distanceToMarsKm<1?'<1':Math.round(data.distanceToMarsKm).toLocaleString();distance.dataset.km=String(data.distanceToMarsKm);
  $('mars-flight-distance-unit').textContent=far?'million km · straight-line':'km · straight-line';
  $('mars-flight-progress').value=fraction;$('mars-flight-percent').textContent=(fraction*100).toFixed(1)+'%';
  const intro=cinematic?.enabled&&['earth','pullback','reframe'].includes(cinematic.phase),complete=fraction===1&&!playing;
  $('mars-flight-status').textContent=complete?'INTERCEPT COMPLETE':intro?'EARTH DEPARTURE':playing?(fraction>=.64?'MARS APPROACH':'TRANSFER COAST'):fraction===0?'READY':'PAUSED';
  dashboard.dataset.moving=String(playing||intro&&cinematic.running);
  $('mars-flight-pace').textContent=playing?(nativeMode && Number.isFinite(nativePlaybackRate) ? nativePlaybackRate : (report.route.days/(MISSION_PLAYBACK_MS/1000))).toFixed(2)+' simulated days / playback second':intro&&cinematic.running?'Camera sequence · mission clock held':complete?'Mission clock stopped at intercept':'Mission clock paused';
 }
 function update({fraction,playing,cinematic}){
  const frame=plot.update(fraction);if(!frame)return;
  updateDashboard(fraction,playing,cinematic);
  if(fraction<1&&arrived){journal?.replay();clearArrival();}
  journal?.playback(playing);const complete=fraction===1&&!playing;arrival(complete);$('celestial-mars-phase').classList.toggle('mission-arrived',complete);
  $('celestial-mars-timeline').value=String(frame.days);$('celestial-mars-day').textContent=`Day ${frame.days.toFixed(1)} of ${report.route.days}`;
  $('celestial-mars-date').textContent=new Date(Date.parse(report.route.departureUtc)+frame.days*86400000).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  const intro=cinematic?.enabled&&['earth','pullback','reframe'].includes(cinematic.phase),moving=playing||intro&&cinematic.running;
  $('celestial-mars-play').textContent=moving?'Playing…':fraction===1?'Replay journey':'Play journey';$('celestial-mars-play').setAttribute('aria-pressed',String(moving));
  $('celestial-mars-replay').textContent=nativeMode&&!reduced.matches?'Replay cinematic':'Replay';
  $('celestial-mars-phase').textContent=complete?'Mars intercept reached · transfer complete. Orbital capture is not simulated.':intro?(cinematic.running?(cinematic.phase==='earth'?'Earth departure · preparing our journey…':cinematic.phase==='reframe'?'Framing the solar system · Earth stays in view.':'Pulling back · tracking Earth.'):'Camera paused · Play continues the reveal.'):cinematic?.phase==='mars-center'?'Following Mars · preparing approach':cinematic?.phase==='approach'?'Approaching Mars · cinematic camera':playing?(fraction<.12?'Departure · leaving Earth on the transfer orbit':'Cruise · faster playback'):reduced.matches?'Paused · reduced motion. Play or scrub when ready.':'Paused · the native sky is preserved.';
 }
 function dispose(){autoOpen=false;surface.clear();closeInfo();native.close();clearTimeout(seekTimer);player?.dispose();plot?.dispose();clearArrival();player=null;plot=null;nativeMode=false;nativeOpening=false;}
 function clear(){dispose();$('celestial-mars-native-frame').hidden=true;delete $('celestial-mars-native-frame').dataset.captureAt;report=null;view.hidden=true;missionControls.hidden=true;details.hidden=true;viewport.classList.remove('mars-active');$('data-badge').textContent='ACTUAL STELLARIUM';$('plot-title').textContent='Planetarium workspace';}
 function close(){clear();$('celestial-connection').textContent='Returning to your preserved sky…';onClose();$('prompt').focus({preventScroll:true});}
 $('celestial-mars-return').addEventListener('click',close);
 $('celestial-mars-arrival-close').addEventListener('click',closeArrival);
 $('celestial-mars-arrival').addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();closeArrival();}});
 $('celestial-mars-plot').setAttribute('tabindex','0');
 $('mars-object-close').addEventListener('click',()=>{closeInfo();$('celestial-mars-native-frame').focus({preventScroll:true});});$('mars-object-info').addEventListener('keydown',e=>{if(e.key==='Escape')closeInfo();});
 for(const target of ['Earth','Mars'])$('mars-inspect-'+target.toLowerCase()).addEventListener('click',()=>{if(!busy&&native.ready)void native.command('inspect',{target,animate:!reduced.matches});});
 $('mars-orbit-left').addEventListener('click',()=>setCamera(-1,0));$('mars-orbit-right').addEventListener('click',()=>setCamera(1,0));$('mars-tilt-up').addEventListener('click',()=>setCamera(0,1));$('mars-tilt-down').addEventListener('click',()=>setCamera(0,-1));$('mars-camera-reset').addEventListener('click',resetCamera);
 $('mars-zoom-in').addEventListener('click',()=>native.gesture({dx:0,dy:0,zoom:-.25}));$('mars-zoom-out').addEventListener('click',()=>native.gesture({dx:0,dy:0,zoom:.25}));$('mars-enhanced-stars').addEventListener('change',()=>void native.command('stars',{enhanced:$('mars-enhanced-stars').checked}));
 $('celestial-mars-diagram').addEventListener('click',diagram);$('celestial-mars-native').addEventListener('click',()=>void openNative());
 $('celestial-mars-play').addEventListener('click',()=>{if(!busy){if(nativeMode)void native.command(Number($('celestial-mars-timeline').value)===report.route.days&&!reduced.matches?'tour':'play');else player?.play();}});$('celestial-mars-pause').addEventListener('click',pause);$('celestial-mars-replay').addEventListener('click',()=>{if(!busy){journal?.replay();if(nativeMode)void native.command(reduced.matches?'replay':'tour');else player?.replay();}});
 $('celestial-mars-timeline').addEventListener('input',()=>{if(!busy&&report){const fraction=Number($('celestial-mars-timeline').value)/report.route.days;if(nativeMode){clearTimeout(seekTimer);seekTimer=setTimeout(()=>void native.command('seek',{fraction}),100);}else player?.seek(fraction);}});
 const controls=['celestial-mars-play','celestial-mars-pause','celestial-mars-replay','celestial-mars-timeline','celestial-mars-return','celestial-mars-diagram','celestial-mars-native'];
 new ResizeObserver(()=>{if(nativeMode)native.resize(nativeSize());}).observe($('celestial-mars-native-stage'));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)player?.pause();native.visible();});reduced.addEventListener('change',()=>{if(reduced.matches){pause();if(nativeMode)void native.command('manual');}});window.addEventListener('pagehide',()=>native.close());
 function explain(answer){
  const root=$('celestial-mars-answers'),card=el('section');card.append(el('h3',answer.answer.title));for(const paragraph of answer.answer.paragraphs)card.append(el('p',paragraph));
  const sources=el('p','Bundled sources: '+answer.answer.sources.map(s=>s.title).join('; '));card.append(sources);root.append(card);for(const old of [...root.children].slice(0,-4))old.remove();details.hidden=false;
 }
 return {get active(){return report!==null;},release:native.release,pause,explain,close,clear,
  running(value){busy=value;if(value){surface.clear();pause();}unlock();if(!value&&autoOpen){autoOpen=false;void openNative();}},
  show(value){
   dispose();journal=journalRun();report=value;view.hidden=false;missionControls.hidden=false;details.hidden=false;viewport.classList.add('mars-active');$('data-badge').textContent='MISSION SIMULATION';$('plot-title').textContent='Mars mission workspace';$('celestial-connection').textContent='Local mission simulation · Sun-centered · native sky preserved';$('celestial-mars-answers').replaceChildren();
   const route=report.route;$('celestial-mars-timeline').max=String(route.days);$('celestial-mars-timeline').value='0';$('celestial-mars-timeline').disabled=busy;
   $('celestial-mars-summary').textContent=`Search from ${route.anchorUtc.slice(0,10)} · ${route.days}-day flight · ${route.counts.solved.toLocaleString()} prograde candidates tested · ${route.departureUtc.slice(0,10)} → ${route.arrivalUtc.slice(0,10)} (approximate UTC dates)`;
   $('celestial-mars-boundary').hidden=!route.boundaryWinner;$('celestial-mars-boundary').textContent='The selected route touches a search boundary. Earlier departures or different flight-duration limits could change the result.';
   $('celestial-mars-explanation').replaceChildren(...(journal?[]:[...report.answer.paragraphs,route.notice].map(p=>el('p',p))));
   const checks=$('celestial-mars-checks');checks.replaceChildren();
   for(const [label,value]of [['Numerical endpoint miss',route.validation.endpointMissKm.toFixed(4)+' km'],['Step-halving difference',route.validation.stepHalvingDifferenceKm.toFixed(4)+' km'],['Selection score',route.scoreKmS.toFixed(4)+' km/s (excess-speed sum)'],['Departure C3',route.c3Km2S2.toFixed(4)+' km²/s²'],['Branch attempts',route.counts.attempted.toLocaleString()],['Source',route.ephemeris.source+' · '+route.ephemeris.frame+' · TDB']]){const row=el('div');row.append(el('dt',label),el('dd',value));checks.append(row);}
   mode(false);plot=createMarsPlot($('celestial-mars-plot'),route,{animated:true});player=createMissionClock({onUpdate:update});player.seek(0);unlock();
   // The run's finally block unlocks controls before the first animation frame.
   autoOpen=true;mode(true);if(!busy){autoOpen=false;void openNative();}
  }
 };
}
