import {createCelestialClock} from './stellarium-agent-clock.js';
import {isCelestialApplication} from './stellarium-agent-app-shell.js';
import {scenarios} from './stellarium-agent-scenarios.js';
import {renderScenario,stopScenario,releaseScenario,dismissScenarioForHome,scenarioBusy,scenarioContinuation,hasActiveScenario,scenarioInvestigating} from './stellarium-agent-scenario-player.js';
import {examples,renderStudy} from './stellarium-agent-studies.js';
import {initSkyControls} from './stellarium-agent-controls.js';
import {createSkyStream} from './stellarium-agent-stream.js';
import {initSkyInspector} from './stellarium-agent-inspector.js';
import {createCelestialDictation} from './stellarium-agent-dictation.js';
import {createCelestialMars} from './stellarium-agent-mars.js';
import {isMarsMissionPrompt,isMarsEditPrompt,MARS_PROMPT,MARS_LAST_START_DATE} from './mars-scenario.js';
import {isExplainQuestion} from './stellarium-agent-explain-intent.js';
const $=id=>document.getElementById(id);
let skyControls,skyStream,skyInspector,customObserver=null,skyClock,skyLayout,dictation,marsView;
let homePending='startup',homeSyncing=false;
let startAttempted=false,startPending=false,startDeadline=0,startError='';
let active=false,running=false,timer=null,lastReport=null;
let refreshing=false,cachedStatus=null,statusAt=0,lastLabelAt=0,frameTimes=[],presented=0;
export const celestialReady=()=>!homePending&&!homeSyncing;
export const celestialDictationBusy=()=>Boolean(dictation?.busy);
export const hasSceneInvestigation=()=>hasActiveScenario()||Boolean(lastReport?.continuationToken);
export const celestialPreviewMetrics=()=>({presented,samples:frameTimes.map(f=>({...f}))});
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
function viewNotice(target){
  const notice=$('celestial-view-notice'),render=lastReport?.renderState;
  if(lastReport?.scenario?.id==='sunrise-year'){
    notice.hidden=false;notice.textContent='Ideal sunrise horizon · terrain hidden · mean refraction and upper solar limb · comparing different mornings.';return;
  }
  const ideal=render&&(render.ground===false||render.atmosphere===false);
  notice.hidden=(!target||target.altitudeDeg>=0)&&!ideal;
  if(!notice.hidden)notice.textContent=(target?.altitudeDeg<0?target.name+' is below the geometric horizon ('+target.altitudeDeg.toFixed(1)+'°). ':'')+(ideal?'Idealized view · '+(render.ground===false?'ground off · ':'')+(render.atmosphere===false?'atmosphere off · ':'')+'Display changes do not make below-horizon objects observable.':'Its direction is centered, but terrain may hide it. Change the UTC time to explore another observing moment.');
}
export const celestialRequest=()=>({...(isMarsMissionPrompt($('prompt').value)?{marsLaunchDate:$('mars-launch-today').checked?undefined:$('mars-launch-date').value}:Object.hasOwn(scenarios,$('celestial-example').value)?{scenario:$('celestial-example').value}:$('celestial-command')?.value?{}:{...scenarioContinuation(),...(lastReport?.continuationToken?{scenarioToken:lastReport.continuationToken}:{})}),mission:'night-sky',site:$('celestial-site').value,...($('celestial-site').value==='custom'?{observer:customObserver}:{}),...skyClock.request(),minAltitude:Number($('celestial-altitude').value)});
export function prepareCelestialRun(){
 const mars=isMarsMissionPrompt($('prompt').value);
 if(marsView?.active&&!isExplainQuestion($('prompt').value)&&isMarsEditPrompt($('prompt').value)){
  marsView.pause();$('error').textContent='Trajectory editing is not implemented. New searches prioritize the earliest validated sampled day, then combined excess speed on that day. Your paused mission is preserved; no agent call was made. Use the timeline or rerun Next Stop: Mars.';return null;
 }
 if(mars)marsView?.clear();else if(marsView?.active&&!isExplainQuestion($('prompt').value))marsView.close();
 return mars;
}
export function initCelestial(change,retire,{nativeStellariumGui=false}={}){
  const initialHelp=$('celestial-example-help').textContent;
  document.addEventListener('celestial-home',()=>{if(!isCelestialApplication)return;$('prompt').value='';$('celestial-example-help').textContent=initialHelp;$('celestial-altitude').value=$('celestial-altitude').defaultValue;$('mars-launch-today').checked=true;syncLaunch();});
  skyLayout=initSkyLayout();
  marsView=createCelestialMars({onClose:()=>{cachedStatus=null;schedule(0);}});
  const launchDate=$('mars-launch-date'),today=$('mars-launch-today');
  const syncLaunch=()=>{const day=new Date().toISOString().slice(0,10);launchDate.min=day;launchDate.max=MARS_LAST_START_DATE;if(today.checked)launchDate.value=day;launchDate.disabled=today.checked;launchDate.readOnly=today.checked;$('mars-launch-options').hidden=!isMarsMissionPrompt($('prompt').value)&&!marsView.active;};
  today.addEventListener('change',syncLaunch);$('prompt').addEventListener('input',syncLaunch);$('celestial-example').addEventListener('change',()=>queueMicrotask(syncLaunch));syncLaunch();
  $('mars-launch-plan').addEventListener('click',()=>{syncLaunch();if(!today.checked&&(!launchDate.value||!launchDate.reportValidity()))return;$('prompt').value=today.checked?MARS_PROMPT:MARS_PROMPT.replace('after today','on or after the selected earliest launch date');syncLaunch();$('run').click();});
  dictation=createCelestialDictation({isBlocked:()=>running||homeSyncing});
  skyClock=createCelestialClock({changed:()=>{resetCelestial();change();schedule(0);}});
  const scenarioGroup=el('optgroup');scenarioGroup.label='Advanced Stellarium scenarios';Object.entries(scenarios).filter(([id])=>!['star_cluster','reveal','sunrise-year'].includes(id)).forEach(([id,s],i)=>{const option=el('option',String(i+5).padStart(2,'0')+' · '+s.title);option.value=id;scenarioGroup.append(option);});$('celestial-example').append(scenarioGroup);
  const missionGroup=el('optgroup');missionGroup.label='Mission simulations';const marsOption=el('option','15 · Next Stop: Mars');marsOption.value='mars-transfer';missionGroup.append(marsOption);$('celestial-example').append(missionGroup);
  const sunriseOption=el('option','16 · '+scenarios['sunrise-year'].title);sunriseOption.value='sunrise-year';missionGroup.append(sunriseOption);
  $('celestial-example').addEventListener('change',()=>{if(isCelestialApplication&&['gravity_playground','gravitational_lensing'].includes($('celestial-example').value)){resetCelestial();change();return;}const example=examples[$('celestial-example').value];if(!example)return;$('prompt').value=example.prompt;if(example.utc)skyClock.simulation(example.utc);$('celestial-example-help').textContent=example.description;if(!isCelestialApplication&&$('celestial-example').value==='mars-transfer')return;resetCelestial();change();});
  $('prompt').addEventListener('input',()=>{if(!isCelestialApplication||!['star_cluster','gravity_playground','gravitational_lensing'].includes($('celestial-example').value))$('celestial-example').value='';});
  document.addEventListener('celestial-future-restored',event=>{stopScenario();lastReport=null;if(event.detail?.clockMode==='live')skyClock.home();});
  document.addEventListener('celestial-scenario-changing',()=>skyInspector?.close());
  skyInspector=initSkyInspector({enabled:()=>active&&!running&&!scenarioBusy()&&!skyClock.syncing&&!document.hidden,
    nativeGui:nativeStellariumGui});
  skyStream=createSkyStream({options:()=>lastReport?.scenario?.id==='star_cluster'?{headers:{'x-cluster-view':lastReport.scenario.playbackId}}:{},image:$('celestial-frame'),enabled:()=>active&&!homeSyncing&&!document.hidden,shown:frame=>{
    $('celestial-frame').dataset.captureAt=String(frame.at);$('celestial-empty').hidden=true;const now=performance.now();presented++;
    frameTimes.push({time:now,ageMs:Math.max(0,Date.now()-frame.at),sequence:frame.sequence});frameTimes=frameTimes.filter(f=>now-f.time<5000);
    if(now-lastLabelAt>1000){
      const recent=frameTimes.filter(f=>now-f.time<2000),fps=recent.length>1?(recent.length-1)*1000/(now-recent[0].time):0;
      const native=cachedStatus?.native;
      $('celestial-frame-status').textContent='Viewing '+(native?.location.name??'local sky')+' · '+(native?.time.utc??'')+' · native stream · '+fps.toFixed(1)+' fps';lastLabelAt=now;
    }
  },error:message=>{frameTimes=[];$('celestial-frame-status').textContent='Live view paused: '+message;if(isCelestialApplication&&$('celestial-frame').hidden&&/another viewer/i.test(message)){$('celestial-empty').querySelector('h3').textContent='The sky is open in another viewer.';$('celestial-empty').querySelector('p').textContent='Use one active Stellarium Agent viewer. Close or hide the other viewer tab to continue here.';}}});
  skyControls=initSkyControls({picked:point=>skyInspector.pick(point),enabled:()=>active&&!running&&!scenarioBusy()&&!document.hidden,changed:()=>schedule(0),error:message=>{$('celestial-frame-status').textContent=message;}});
  for(const id of ['celestial-site','celestial-time','celestial-altitude'])$(id).addEventListener('change',()=>{resetCelestial();change();});
  $('celestial-home').addEventListener('click',async()=>{if(homeSyncing||running&&!isCelestialApplication)return;
    if(isCelestialApplication){
      await homeSky({retire:()=>{const drained=retire();$('celestial-example').value='';document.dispatchEvent(new Event('celestial-home'));return drained;}});
    }else{homePending='manual';dismissScenarioForHome();await homeSky();}
    schedule(0);});
  $('celestial-start').addEventListener('click',()=>void startSky());
  $('celestial-export').addEventListener('click',()=>{if(!lastReport)return;const url=URL.createObjectURL(new Blob([JSON.stringify(lastReport,null,2)],{type:'application/json'}));const link=el('a');link.href=url;link.download='celestial-investigation.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
}
export function celestialVisibility(visible){active=visible;skyLayout?.visible(visible);dictation?.visible(visible);clearTimeout(timer);if(!visible){marsView?.clear();stopScenario(true);skyInspector?.close();skyControls?.pause();skyStream?.stop();frameTimes=[];}if(visible)schedule(0);}
export function celestialRunning(value){running=value;if(value&&(scenarios['sunrise-year'].prompt===$('prompt').value||$('celestial-example').value==='sunrise-year'||/\b(?:sunrise|sun rises?)\b.*\byear\b/i.test($('prompt').value)))skyStream?.stop();marsView?.running(value);$('mars-launch-plan').disabled=value;dictation?.update();$('celestial-home').disabled=homeSyncing||value&&!isCelestialApplication;scenarioInvestigating(value);skyClock?.running(value);if(!value){cachedStatus=null;statusAt=0;lastLabelAt=0;}$('celestial-frame').classList.toggle('controls-paused',value);if(value){if(!isMarsMissionPrompt($('prompt').value)&&!marsView?.active)skyInspector?.close();skyControls?.pause();frameTimes=[];}$('celestial-mouse-help').textContent=value?'Sky controls paused while the agent investigates.':'Click an object for its data · Drag to look around · Scroll to zoom';if(!value&&active)schedule(0);}
function schedule(delay){clearTimeout(timer);if(active)timer=setTimeout(refresh,delay);}
async function startSky(){
 if(startPending)return;
 startAttempted=true;startPending=true;startError='';startDeadline=performance.now()+30000;
 $('celestial-start').disabled=true;
 $('celestial-empty').hidden=false;
 $('celestial-empty').querySelector('h3').textContent='Starting your local planetarium…';
 $('celestial-empty').querySelector('p').textContent='Stellarium is opening on this device. The sky will appear here when it is ready.';
 $('celestial-connection').textContent='Starting Stellarium on this device…';
 try{
  const response=await fetch('/api/celestial/start',{method:'POST',signal:AbortSignal.timeout(10000)}),data=await response.json();
  if(!response.ok)throw Error(data.error||'The local planetarium could not start.');
 }catch(error){startError='Could not start Stellarium: '+error.message;startDeadline=0;}
 finally{startPending=false;cachedStatus=null;schedule(250);}
}
document.addEventListener('visibilitychange',()=>{clearTimeout(timer);if(document.hidden){skyStream?.stop();frameTimes=[];}else if(active)schedule(0);});
async function homeSky({startup=false,retire}={}){
 if(homeSyncing)return;
 homeSyncing=true;const header=$('celestial-home'),picker=$('celestial-example');header.disabled=true;
 try{
  if(retire){homePending=false;const drain=retire();picker.disabled=true;$('run').disabled=true;await drain;}
  else scenarioInvestigating(true);
  for(let attempt=0;;attempt++){
   const response=await fetch('/api/celestial/home',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
   const data=await response.json();
   if(response.status===409){
    if(!retire)return; // Startup/legacy refresh polls again.
    if(attempt<239){await new Promise(resolve=>setTimeout(resolve,250));continue;}
   }
   if(!response.ok)throw Error(data.error||'Starting sky unavailable.');
   break;
  }
  homePending=false;cachedStatus=null;if(startup&&isCelestialApplication&&picker.value)return;
  resetCelestial();customObserver=null;$('celestial-site').value='san-jose';picker.value='';skyClock.home();
  document.dispatchEvent(new Event('celestial-home'));
 }catch(e){$('error').textContent=e.message+(retire?' Retry Reset sky.':'');}
 finally{homeSyncing=false;scenarioInvestigating(false);header.disabled=running&&!isCelestialApplication;if(retire){picker.disabled=false;$('run').disabled=false;}}
}
async function refresh(){
  if(!active||document.hidden||refreshing||homeSyncing)return;
  if(marsView?.active||isCelestialApplication&&document.body.classList.contains('lens-selected')){skyStream?.stop();schedule(500);return;}
  refreshing=true;
  try{
    if(running){
      const response=await fetch('/api/celestial/status');
      if(response.ok&&(await response.json()).previewDuringRun)void skyStream.start();
      return;
    }
    if(!cachedStatus||performance.now()-statusAt>1000){
      const response=await fetch('/api/celestial/status');if(!response.ok)throw Error('Planetarium status unavailable.');
      cachedStatus=await response.json();statusAt=performance.now();
    }
    const status=cachedStatus;if(running||homeSyncing||!active||document.hidden)return;
    $('celestial-connection').textContent=status.connected?'Stellarium 26.3 connected · native sky rendering':status.available?'Planetarium ready to start':'Planetarium not staged · see development setup';$('celestial-start').hidden=status.connected;
    $('celestial-frame').classList.toggle('controls-paused',scenarioBusy());$('celestial-mouse-help').textContent=scenarioBusy()?'Scene playback controls the sky. Pause playback before inspecting or moving the view.':'Click an object for its data · Drag to look around · Scroll to zoom';
    if(status.connected){startAttempted=true;startError='';$('celestial-start').disabled=false;if(homePending){await homeSky({startup:homePending==='startup'});return;}if(await skyClock.synchronize(status)){await skyLayout.resizeNative();void skyStream.start();}}
    else{
     skyStream.stop();$('celestial-frame').hidden=true;$('celestial-empty').hidden=false;
     if(status.available&&!startAttempted){void startSky();return;}
     const waiting=startPending||!startError&&performance.now()<startDeadline;
     $('celestial-start').disabled=waiting;$('celestial-start').hidden=waiting||!status.available;
     $('celestial-start').textContent='Retry planetarium';
     const message=startError||(waiting?'Stellarium is starting on this device…':status.available?'Stellarium is not connected. Select Retry planetarium to start it again.':'The local Stellarium runtime is not installed.');
     $('celestial-empty').querySelector('h3').textContent=waiting?'Starting your local planetarium…':'The local sky is unavailable.';
     $('celestial-empty').querySelector('p').textContent=message;
     $('celestial-connection').textContent=message;$('celestial-frame-status').textContent=message;
    }
  }catch(e){cachedStatus=null;skyStream.stop();frameTimes=[];$('celestial-frame-status').textContent='Live view paused: '+e.message;}
  finally{refreshing=false;schedule(running?250:500);}
}
export function releaseExperiment(options){if(!options.keepStream){skyStream?.dispose();$('celestial-frame').hidden=true;delete $('celestial-frame').dataset.captureAt;}return [releaseScenario(options),marsView?.release()].filter(Boolean);}
export function resetCelestial(){marsView?.clear();stopScenario();lastReport=null;skyInspector?.close();$('celestial-results').replaceChildren();$('celestial-results').hidden=true;$('celestial-export').hidden=true;viewNotice(null);}
export function renderCelestial(report){
  // An explicit, validated native scenario now owns the sky. A cold-start
  // Home deferred during Ask must not restore it after publication.
  if(isCelestialApplication&&report.scenario?.playbackId&&homePending==='startup')homePending=false;
  if(report.mission==='reset-view'){customObserver=null;$('celestial-site').value='san-jose';skyClock.home();document.dispatchEvent(new Event('celestial-home'));}
  if(report.mission==='mars-transfer'){skyControls?.pause();skyStream?.stop();marsView.show(report);return;}
  if(report.mission==='ask-explain'){
   if(marsView.active){marsView.explain(report);return;}
   const root=$('celestial-results');root.hidden=false;
   const card=el('section',undefined,'celestial-explanation');card.setAttribute('aria-label','Ask and Explain answer');
   card.append(el('h3',report.answer.title));
   for(const text of report.answer.paragraphs)card.append(el('p',text));
   const details=el('details',undefined,'celestial-report-details');details.append(el('summary','Sources & answer details'),el('p','You asked: '+report.question.question));
   if(report.contextWarning)card.append(el('p',report.contextWarning,'image-processing'));
   else details.append(el('p','Context snapshot · '+report.context.observer.name+' · '+report.context.utc+(report.selectedObject?' · Selected: '+report.selectedObject:'')));
   if(report.answer.sources.length)details.append(el('p','Bundled references: '+report.answer.sources.map(s=>s.title+' (reviewed '+s.reviewedOn+')').join('; ')));
   details.append(el('p',report.notice),el('p',report.explanation.coverage));card.append(details);
   root.querySelector('.celestial-explanation')?.remove();root.append(card);
   card.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});return;
  }
  if(report.scenarioContinuation&&hasSceneInvestigation()){
   const original=lastReport;lastReport={...original,renderState:report.renderState,sceneEdits:[...(original?.sceneEdits||[]),report].slice(-20)};
   const edit=el('section',undefined,'celestial-scene-edit');edit.append(el('h4',report.answer.title),el('p','You asked: '+report.question.question));for(const text of report.answer.paragraphs)edit.append(el('p',text));
   const root=$('celestial-results');root.append(edit);for(const old of [...root.querySelectorAll('.celestial-scene-edit')].slice(0,-20))old.remove();viewNotice(null);return;
  }

  lastReport=report;$('celestial-object-info').classList.toggle('object-fill',Boolean(report.researchGoals?.zoomMode));$('celestial-object-info').classList.toggle('object-group',Boolean(report.group?.members?.length>1));$('celestial-object-info').classList.toggle('object-closeup',Boolean(report.researchGoals?.closeUp));if(report.presentation)skyInspector?.show({...report.presentation,related:report.group?.members?.length>1?report.catalogRecords.map(r=>r.presentation).filter(Boolean):[]});const root=$('celestial-results');root.replaceChildren();root.hidden=false;$('celestial-export').hidden=false;viewNotice(report.targets[0]);
  if(report.context.site==='custom'){customObserver=report.context.observer;let option=$('celestial-site').querySelector('option[value=custom]');if(!option){option=el('option');option.value='custom';$('celestial-site').append(option);}option.textContent=customObserver.name+' · agent-selected observer';$('celestial-site').value='custom';}
  skyClock.report(report);
  const info=el('details',undefined,'celestial-report-details');info.append(el('summary','Sources & investigation details'),el('p',`${report.context.observer.name} · ${report.context.utc} · Sun altitude ${Number.isFinite(report.sunAltitudeDeg)?report.sunAltitudeDeg.toFixed(1)+'°':'not queried'}`));
  if(!report.scenario&&!report.study)root.append(el('h3',report.answer?.title||(report.targets.length?'Your observing shortlist':'No targets recommended')));
  if(report.displayClock?.mode==='live')info.append(el('p','Evidence measured at '+report.context.utc+'. The live sky has resumed the current computer clock.'));
  if(report.scenario){const player=renderScenario(report.scenario);for(const details of player.querySelectorAll(':scope > .scenario-measurement'))info.append(details);root.append(player);}
  if(report.researchPlan){const details=el('details',undefined,'celestial-plan');details.append(el('summary','Research plan · '+(report.researchPlan.unresolved.length?'clarification needed':report.researchPlan.limitations?.length?'completed with limits':'completed')),el('p',report.researchPlan.objects.map(o=>o.label+(o.parent?' (moon of '+o.parent+')':'')).join(' · ')||'No unambiguous objects resolved.'));for(const item of report.researchPlan.requirements)details.append(el('p',item));info.append(details);if(report.researchPlan.unresolved.length)root.append(el('p','Some requested objects need clarification. Open investigation details to review the research plan.','celestial-result-limits'));}
  if(report.study)root.append(renderStudy(report.study));
  if(report.question?.question)info.append(el('p','You asked: '+report.question.question));
  const journalScenario=isCelestialApplication&&['reveal','future-sky','star_cluster','sunrise-year'].includes(report.scenario?.id);
  if(!journalScenario&&report.answer){for(const paragraph of report.answer.paragraphs)if(paragraph!==report.study?.explanation)(report.scenario?info:root).append(el('p',paragraph));}
  if(!journalScenario&&report.scenario&&!['star_cluster','future-sky','sunrise-year'].includes(report.scenario.id)){for(const text of [...new Set(report.scenario.explanations||[])])root.append(el('p',text));}
  if(!journalScenario&&report.scenario){for(const text of [...new Set(report.scenario.limitations||[])])root.append(el('p',text,'celestial-result-limits'));}
  if(!report.answer&&!report.targets.length)root.append(el('p',report.darkEnough?'No curated target meets the chosen altitude threshold. Lower the threshold or choose another time.':'The Sun is above −6°. Choose a darker time for this night-sky mission.'));
  for(const target of report.targets){const row=el('article',undefined,'celestial-target');row.append(el('h4',target.name),el('p',`${target.type} · altitude ${target.altitudeDeg.toFixed(1)}° · azimuth ${target.azimuthDeg.toFixed(1)}°`),el('p',target.magnitude===null?'Magnitude unavailable':`Apparent magnitude ${target.magnitude.toFixed(2)} · lower means brighter`,'image-processing'));
    const button=el('button',`Show ${target.name}`);button.type='button';button.addEventListener('click',async()=>{if(running)return;button.disabled=true;try{const fov=report.focus?.name===target.id?report.focus.fov:target.id==='M31'?8:target.id==='Moon'?2:['Saturn','Jupiter'].includes(target.id)?1:25;const r=await fetch('/api/celestial/focus',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({target:target.id,fov})});if(!r.ok)throw Error('Target navigation failed');const record=report.catalogRecords?.find(r=>r.name===target.id);if(record?.presentation)skyInspector?.show(record.presentation);viewNotice(target);schedule(300);}catch(e){$('celestial-frame-status').textContent=e.message;}finally{button.disabled=false;}});row.append(button);root.append(row);
  }
  for(const record of report.catalogRecords||[]){const details=el('details',undefined,'celestial-catalog');details.append(el('summary','Native catalog fields · '+record.name),el('p','Original Stellarium field names; units are retained where the native key specifies them.'),el('pre',JSON.stringify(record.facts,null,2)));info.append(details);}
  for(const discovery of report.discoveries||[]){const details=el('details',undefined,'celestial-catalog');details.append(el('summary','Discovered controls/catalog · '+(discovery.query||discovery.catalogType||'capabilities')),el('pre',JSON.stringify(discovery,null,2)));info.append(details);}
  if(report.answer?.sources.length){
    const sources=el('div',undefined,'celestial-sources');sources.append(el('small','BUNDLED EDUCATIONAL CONTEXT · REFERENCES'));
    for(const source of report.answer.sources){const link=el('a',source.title);link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';sources.append(link);}
    info.append(sources);
  }
  info.append(el('p','Altitude is height above the geometric horizon. Azimuth is compass direction: 0° north, 90° east, 180° south, 270° west.'));
  if(report.scenario)info.append(el('p',report.notice));else root.append(el('p',report.notice,'celestial-result-limits'));
  root.append(info);
}

// Keep the original input/button and their listeners when switching demos.
function initSkyLayout(){
 const application=isCelestialApplication;
 const toggle=$('celestial-tools-toggle'),close=$('celestial-tools-close');let open=false;
 const expand=$('celestial-expand'),skyPanel=application?document.documentElement:$('celestial-workspace').closest('.results');
 expand.hidden=!document.fullscreenEnabled;
 expand.addEventListener('click',async()=>{
  try{if(document.fullscreenElement===skyPanel)await document.exitFullscreen();else await skyPanel.requestFullscreen();}
  catch{$('celestial-frame-status').textContent='Expanded view is unavailable. The sky remains available in the page.';}
 });
 document.addEventListener('fullscreenchange',()=>{
  const expanded=document.fullscreenElement===skyPanel;
  expand.textContent=application?(expanded?'Exit fullscreen':'Fullscreen'):(expanded?'Exit expanded sky':'Expand sky');
  expand.setAttribute('aria-pressed',String(expanded));scheduleFit();
 });
 const moved=[[document.querySelector('label[for="prompt"]'),$('celestial-question-slot')],[$('prompt'),$('celestial-question-slot')],[$('run'),$('celestial-query-actions')],[$('error'),$('celestial-query-error')]].map(([node,destination])=>{const marker=document.createComment('Shared investigation control');node.before(marker);return {node,destination,marker};});
 if(application)expand.textContent='Fullscreen';
 function apply(){
  scheduleFit();document.body.classList.toggle('celestial-tools-open',active&&open);toggle.setAttribute('aria-expanded',String(open));
  if(application){const label=open?'Collapse agent sidecar':'Expand agent sidecar';toggle.setAttribute('aria-label',label);toggle.title=label;toggle.textContent='';}
  else{toggle.innerHTML='Mission controls & log <span aria-hidden="true">'+(open?'−':'+')+'</span>';toggle.setAttribute('aria-label','Mission controls & log');}
  close.hidden=!active||!open;
 }
 toggle.addEventListener('click',async()=>{if(!application&&document.fullscreenElement===skyPanel)await document.exitFullscreen();open=!open;apply();if(application)toggle.focus({preventScroll:true});else if(open&&matchMedia('(max-width:900px)').matches)$('mission-panel').scrollIntoView({block:'start',behavior:'instant'});});
 close.addEventListener('click',()=>{open=false;apply();toggle.focus();});
 $('mission-panel').addEventListener('keydown',event=>{if(active&&open&&event.key==='Escape'&&!document.querySelector(':popover-open')){open=false;apply();toggle.focus();}});
 const viewport=document.querySelector('.celestial-viewport');let fitting=0;
 function fit(){
  fitting=0;if(application)return;const height=window.visualViewport?.height||innerHeight;
  const expanded=document.fullscreenElement===skyPanel;
  const top=viewport.getBoundingClientRect().top+(expanded?skyPanel.scrollTop:scrollY);
  const below=document.querySelector('.celestial-query-bar').getBoundingClientRect().height+document.querySelector('.celestial-view-heading').getBoundingClientRect().height;
  const available=Math.floor(height-top-below-16);
  const fitted=active&&(innerWidth>900||expanded)&&height>=520&&available>=120?available+'px':'';
  if(viewport.style.getPropertyValue('--celestial-fitted-height')!==fitted){if(fitted)viewport.style.setProperty('--celestial-fitted-height',fitted);else viewport.style.removeProperty('--celestial-fitted-height');}
 }
 function scheduleFit(){if(!fitting)fitting=requestAnimationFrame(fit);}
 const sizes=new ResizeObserver(scheduleFit);for(const node of [viewport,document.querySelector('.intro'),document.querySelector('.celestial-command-bar'),document.querySelector('.celestial-query-bar'),document.querySelector('.results>.panel-heading'),document.querySelector('.celestial-view-heading')])sizes.observe(node);
 window.addEventListener('resize',scheduleFit,{passive:true});window.visualViewport?.addEventListener('resize',scheduleFit,{passive:true});document.fonts.ready.then(scheduleFit);
 new MutationObserver(scheduleFit).observe($('celestial-object-info'),{attributes:true,attributeFilter:['hidden','class']});
 const syncStatus=()=>{$('celestial-agent-status').textContent=$('status').textContent;};new MutationObserver(syncStatus).observe($('status'),{childList:true,characterData:true,subtree:true});
 let nativeSize='',resizing=false;
 async function resizeNative(){
  if(!active||running||marsView?.active||resizing)return;const image=$('celestial-frame'),r=(image.hidden?viewport:image).getBoundingClientRect();if(r.width<100||r.height<100)return;
  const scale=Math.min(1,2560/r.width,1440/r.height,Math.sqrt(3000000/(r.width*r.height))),width=Math.round(r.width*scale),height=Math.round(r.height*scale),key=width+'x'+height;if(width<320||height<100||nativeSize===key)return;
  resizing=true;try{const response=await fetch('/api/celestial/viewport',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({width,height})});if(response.ok){nativeSize=key;image.dataset.nativeSize=key;}else if(response.status!==409){const data=await response.json();throw Error(data.error||'Native viewport resize failed.');}}finally{resizing=false;}
 }
 return {resizeNative,visible(value){for(const {node,destination,marker} of moved)if(value)destination.append(node);else marker.after(node);apply();syncStatus();}};
}
