import { writeOnDeviceAiBadge } from './device-info.js';
import {beginJournal,clearJournal,preparedEvidence,reportConclusion} from './investigation-journal.js';
import {createSurveyUI} from './survey.js';
import {initCelestial,celestialRequest,celestialVisibility,celestialRunning,resetCelestial,renderCelestial,celestialDictationBusy,releaseExperiment,prepareCelestialRun} from './stellarium-agent.js';
import {createTransitPlayer} from './transit-player.js';
import {createLocalCost} from './local-cost.js';
import {createMechanicalBench} from './mechanical.js';
import {initDeviceInfo} from './device-info.js';
import {isCelestialApplication,initCelestialApplication} from './stellarium-agent-app-shell.js';
const $ = id => document.getElementById(id);
let demo = 'home', view = 'raw', result = null, busy = false;
let marsRequest=null,askGravity=null;
$('celestial-mars-cancel').addEventListener('click',()=>marsRequest?.abort());
// Only one owner may publish a result. Rapid selections share the outstanding
// release queue; failed cleanup stays at its head for the next explicit Ask.
let generation=0,askPending=false,lensPublished=false,releaseWork=null,activityInterval=null;
const releases=[];
function drainReleases(){
 if(!releaseWork&&releases.length)releaseWork=Promise.resolve().then(async()=>{
  while(releases.length){await releases[0]();releases.shift();}
 }).finally(()=>{releaseWork=null;});
 return releaseWork;
}
async function settlePreviousSky(){
 // Disconnecting fetch is not an acknowledgement that the host released its lock.
 for(let attempt=0;;attempt++){
  const r=await fetch('/api/celestial/handoff',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  const reply=await r.json();if(r.ok&&reply.released===true)return;if(r.status!==409||attempt>=39)throw Error(reply.error||'Previous run has not released the sky.');
  await new Promise(resolve=>setTimeout(resolve,250));
 }
}
function retireExperiment(home=false,defer=false){
 clearInterval(activityInterval);activityInterval=null;
 clearJournal();
 const owner=++generation;const hostReservation=Boolean(result?.mission==='mars-transfer'||result?.scenario?.id==='reveal'||lensPublished);
 lensPublished=false;releases.push(...releaseExperiment({home,keepStream:defer&&askPending}));
 if(askPending)marsRequest?.abort();
 if(!home&&(askPending||hostReservation))releases.push(settlePreviousSky);askPending=false;marsRequest=null;
 lockControls(false);$('runtime').textContent='STELLARIUM AGENT / LOCAL PLANETARIUM';$('celestial-mars-cancel').hidden=true;$('trace').setAttribute('aria-busy','false');
 return {owner,drain:defer?null:drainReleases()};
}
// A published experiment owns its visible renderer until an explicit handoff.
let commandNeedsRelease=false;
if(isCelestialApplication)$('celestial-example').addEventListener('command-draft',event=>{
 if(askPending||busy){
  // Invalidate the outstanding owner now, including a run waiting on release.
  $('celestial-example').dispatchEvent(new CustomEvent('change',{detail:'command-draft'}));
 }else if(event.detail.previous||result?.scenario||result?.mission==='mars-transfer'||lensPublished){
  commandNeedsRelease=true;
 }
});
if(isCelestialApplication)$('celestial-example').addEventListener('change',event=>{
 commandNeedsRelease=false;
 const draft=event.detail==='command-draft'||event.detail==='command-ask';
 const {owner,drain}=retireExperiment(false,draft);
 if(draft){resetSky();celestialCost.reset();}
 drain?.catch(e=>{if(owner===generation)$('error').textContent='Could not release previous experiment: '+e.message+' Retry with Ask.';});
},true);
let sampleIndex=0,sampleCount=1;
let surpriseSeed=null;
function freshSurpriseSeed(){let seed;do{seed=crypto.getRandomValues(new Uint32Array(1))[0];}while(seed===surpriseSeed);return seed;}
let observations=null,localAgentEnabled=false,nativeStellariumGui=false;
const canvas = $('chart'), ctx = canvas.getContext('2d');
const transitPlayer=createTransitPlayer();
const mechanicalBench=createMechanicalBench();
initDeviceInfo();
const celestialCost=createLocalCost({prefix:'celestial',scope:'agent run',readyText:'Ask the local agent to measure tokens and estimate cloud API fees avoided. API fees only; this is not net savings.'});
const survey=createSurveyUI({lock:lockControls,isLocal:()=>localAgentEnabled,onDetail:(r,target)=>{transitPlayer.reset();result=r;observations=target||null;$('single-observation').hidden=!r;if(r){resetChartView();renderResults();updateAnalysisViews();draw();$('analyze-sample').hidden=true;$('dataset-summary').textContent=`15,000 synthetic stellar light curves · Inspecting ${target.id}`;$('survey-detail-title').textContent=`Detailed follow-up · ${target.id}`;$('survey-detail-title').hidden=false;}},onLog:(payload,error)=>{$('trace').replaceChildren();for(const [title,detail] of payload?.trace||[['Investigation incomplete',error]]){const li=document.createElement('li'),strong=document.createElement('strong'),p=document.createElement('p');strong.textContent=title;p.textContent=detail;li.append(strong,p);$('trace').append(li);}$('status').textContent=payload?'COMPLETE':'FAILED';if(payload){writeOnDeviceAiBadge($('mode'), payload.planner.source);$('runtime').textContent=`${payload.planner.promptUsed?'LOCAL AGENT':'DETERMINISTIC DIAGNOSTIC'} / ${payload.metrics.calls} TOOL CALLS / ${(payload.elapsed/1000).toFixed(2)} s`;}}});
const config = {
  home: {crumb:'DISCOVERY ENGINE'},
  mechanical: {crumb:'MECHANICAL ENGINEER',eyebrow:'NVIDIA RTX / MECHANICAL ENGINEERING',title:'Mechanical Engineer',subtitle:'Design, test and compare lifting machines with your local AI agent.'},
  celestial: { crumb:'RTX SCIENCE / STELLARIUM AGENT',eyebrow:'NVIDIA RTX / AGENTIC ASTRONOMY',title:'Stellarium Agent',subtitle:'Direct your astronomy assistant. Explore a real planetarium. <br>Ask a question, follow the tools, test the evidence.',prompt:'Show the galactic grid, remove the atmosphere, and get rid of the ground.',label:'Plan an observing mission',button:'Ask local agent',badge:'ACTUAL STELLARIUM' },
  astronomy: { crumb: 'COSMIC EXPLORER', eyebrow: 'NVIDIA RTX / AGENTIC ASTRONOMY', title: 'Exoplanet Hunter', subtitle: 'Explore stellar light curves. Screen thousands of stars. <br>Follow the evidence with a local AI agent.', prompt: 'Investigate the loaded observations and validate the evidence.', label: 'Start an investigation', button: 'Run investigation', badge: 'SYNTHETIC DATA' },
  orbital: { crumb: 'ORBITAL MISSION ENGINEER', eyebrow: 'NVIDIA RTX / ORBITAL MECHANICS', title: 'Orbital Mission Engineer', subtitle: 'Design an orbit transfer, simulate the coast, <br>and check the mission against the mathematics.', prompt: 'Transfer our satellite from the initial orbit to the target orbit. Calculate both burns and verify the arrival.', label: 'Define a mission', button: 'Plan & simulate', badge: 'TWO-BODY SIMULATION' }
};
for (const key of Object.keys(config)) $(key).addEventListener('click', () => {
  if (busy || demo === key) return;
  demo = key; document.body.dataset.demo=key;window.scrollTo({top:0,behavior:'instant'}); result = null; view = 'raw';survey.setVisible(false);$('survey-detail-title').hidden=true;
  transitPlayer.reset();celestialVisibility(key==='celestial');mechanicalBench.visible(key==='mechanical');
  document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('selected', b.dataset.view === 'raw'));
  for (const nav of Object.keys(config)) {$(nav).classList.toggle('active', nav === key);$(nav).setAttribute('aria-pressed',String(nav===key));}
  $('home-workspace').hidden=key!=='home';document.querySelector('.intro').hidden=key==='home';
  $('science-workspace').hidden=key==='home'||key==='mechanical';$('mechanical-workspace').hidden=key!=='mechanical';
  const c = config[key];
  if(key==='home'){$('crumb').textContent=c.crumb;document.title='Discovery Engine · RTX Science';$('runtime').textContent='RTX SCIENCE LAB / DISCOVERY ENGINE';return;}
  $('crumb').textContent = c.crumb; $('eyebrow').textContent = c.eyebrow;
  $('title').innerHTML = c.title; $('subtitle').innerHTML = c.subtitle;

  if(key==='mechanical'){document.title='Mechanical Engineer · RTX Science Lab';$('status').textContent='READY';$('error').textContent='';$('runtime').textContent='MECHANICAL ENGINEER / INTERACTIVE VISUAL BENCH';return;}
  document.title = `${key === 'orbital' ? 'Orbital Mission Engineer' : key==='celestial'?'RTX Stellarium Agent':'Cosmic Explorer'} · RTX Science Lab`;
  if(key==='astronomy'){$('dataset').value='survey';sampleIndex=0;surpriseSeed=freshSurpriseSeed();updateSampleLabel();}
  $('prompt').value = c.prompt; $('investigation-title').textContent = c.label;
  $('plot-title').textContent = key === 'celestial' ? 'Planetarium workspace' : key === 'astronomy' ? 'Observation workspace' : 'Mission workspace';
  $('run').innerHTML = `${c.button} <span>↗</span>`; $('data-badge').textContent = c.badge;
  $('run').hidden=key==='astronomy';
  $('astro-controls').hidden = key !== 'astronomy'; $('orbit-controls').hidden = key !== 'orbital';
  $('celestial-question-help').hidden=key!=='celestial';$('celestial-controls').hidden=key!=='celestial';$('celestial-workspace').hidden=key!=='celestial';
  $('chart').hidden=key==='celestial';$('chart-heading').hidden=key==='celestial';
  $('chart-tabs').hidden = key !== 'astronomy';
  $('analyze-sample').hidden=true;$('finding-card').classList.remove('awaiting-analysis');$('metrics').hidden=false;
  if(key==='celestial'){$('runtime').textContent='STELLARIUM AGENT / LOCAL PLANETARIUM';$('controller-note').textContent='Ask the local agent to control the sky, discover settings, or search installed Stellarium catalogs. Changes and catalog evidence are verified and logged.';resetSky();lockControls(false);}else{$('controller-note').textContent='The controller runs approved scientific tools using the selected controls. In local model mode the agent chooses tools and reads their results. Reports require validation.';if(key==='astronomy')loadSample();else run();}
});
function resetSky(){result=null;resetCelestial();$('status').textContent='READY';$('error').textContent='';$('trace').replaceChildren();metrics([['TARGETS','—',''],['SUN ALTITUDE','—','°'],['EVIDENCE','—','']]);$('finding-title').textContent='Your observing mission is ready.';$('finding-text').textContent='Run the local agent to survey the selected sky, rank targets and move Stellarium.';$('caveat').textContent='Stellarium computes catalog and ephemeris coordinates. Real observing conditions require weather, equipment and obstruction information not supplied by this demo.';}
document.addEventListener('real-observation-run',event=>{const {phase,payload}=event.detail;if(phase==='start'){if(busy){event.preventDefault();return;}lockControls(true);celestialCost.start();}else{if(phase==='complete')celestialCost.show(payload);else celestialCost.fail(payload?.localUsage);lockControls(false);}});
document.addEventListener('celestial-home',()=>{celestialCost.reset();if(demo==='celestial'){resetSky();if(isCelestialApplication)writeOnDeviceAiBadge($('mode'), startupMode);}});
$('run').addEventListener('click', run);
$('prompt').addEventListener('keydown',event=>{if(demo==='celestial'&&event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();if(!busy)run();}});
$('analyze-sample').addEventListener('click',run);
function lockControls(locked){
  busy=locked;celestialRunning(locked&&demo==='celestial');for(const control of document.querySelectorAll('select,textarea,input'))control.disabled=locked&&!(isCelestialApplication&&['celestial-example','celestial-command'].includes(control.id));
  $('run').disabled=locked||(demo==='astronomy'&&!observations);$('analyze-sample').disabled=$('run').disabled;
  $('new-sample').disabled=locked||(!['surprise','survey'].includes($('dataset').value)&&sampleCount<2);
}
function updateAnalysisViews(){document.querySelectorAll('[data-view]').forEach(b=>{b.disabled=b.dataset.view!=='raw'&&!result;});}
async function loadSample(){
  if(busy)return;
  survey.setVisible(false);$('survey-detail-title').hidden=true;
  if($('dataset').value==='survey'){
    transitPlayer.reset();result=null;observations=null;
    if(surpriseSeed===null)surpriseSeed=freshSurpriseSeed();
    survey.load(surpriseSeed);$('status').textContent='READY';$('error').textContent='';$('trace').replaceChildren();
    $('runtime').textContent='SYNTHETIC SURVEY / NOT ANALYZED';$('dataset-summary').textContent='15,000 synthetic stellar light curves · generated locally';
    $('caveat').textContent='Synthetic teaching survey. Contrasting follow-up targets are selected from measured evidence; a candidate is not a confirmed planet.';
    lockControls(false);return;
  }
  transitPlayer.reset();
  result=null;observations=null;resetChartView();updateAnalysisViews();lockControls(true);
  $('metrics').hidden=true;$('analyze-sample').hidden=true;$('finding-card').classList.add('awaiting-analysis');
  $('finding-title').textContent='Loading your observations…';$('finding-text').textContent='Preparing the light curve. Analysis has not started.';
  $('status').textContent='LOADING';$('error').textContent='';$('trace').replaceChildren();$('runtime').textContent='OBSERVATIONS ONLY / NOT ANALYZED';
  $('caveat').textContent='Synthetic observations for learning. No signal interpretation has been made.';draw();
  try{
    if($('dataset').value==='surprise'&&surpriseSeed===null)surpriseSeed=freshSurpriseSeed();
    const response=await fetch(`/api/observations?dataset=${encodeURIComponent($('dataset').value)}&sample=${sampleIndex}${$('dataset').value==='surprise'?`&seed=${surpriseSeed}`:''}`);
    const payload=await response.json();if(!response.ok)throw Error(payload.error||'The observations could not be loaded.');
    observations=payload;$('status').textContent='READY';
    $('dataset-summary').textContent=`Synthetic photometry · ${payload.summary.spanDays.toFixed(1)} days · ${payload.summary.samples.toLocaleString()} samples`;
    $('finding-title').textContent='Your light curve is ready to explore.';
    $('finding-text').textContent=localAgentEnabled?'Run the local agent to investigate this sample. Its observations, measurements, and findings will appear here after analysis.':'Run the deterministic diagnostic to analyze this sample. Measurements and findings will appear here afterward.';
    $('analyze-sample').textContent=localAgentEnabled?'Run local agent ↗':'Run diagnostic analysis ↗';$('analyze-sample').hidden=false;
    const pending=document.createElement('li');pending.className='placeholder';pending.textContent='Observations loaded. Start an analysis to follow the investigation here.';$('trace').append(pending);
    draw();
  }catch(error){$('status').textContent='FAILED';$('error').textContent=error.message;$('finding-title').textContent='Observations could not be loaded.';$('finding-text').textContent='Choose another sample or reload the preview to try again.';}
  finally{lockControls(false);}
}
function updateSampleLabel(){
  if($('dataset').value==='survey'){$('sample-label').textContent='15,000-star survey';$('new-sample').textContent='Shuffle survey ↻';$('sample-help').textContent='Generate a new reproducible survey, screen every star, then investigate three contrasting leads. Shuffling clears all earlier reports.';return;}
  const surprise=$('dataset').value==='surprise';
  $('sample-label').textContent=surprise?'Mystery sample':`Sample ${sampleIndex+1} of ${sampleCount}`;
  $('new-sample').textContent=surprise?'New random sample ↻':'New sample ↻';
  $('sample-help').textContent=surprise?'Fresh randomized synthetic observations. The scenario stays hidden—run the local agent to investigate.':'New sample loads the next example. Run the local agent from the results card when you are ready. Each kind has six reproducible samples; the sequence repeats after six.';
}
function resetChartView(){view='raw';document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('selected',b.dataset.view==='raw'));}
$('dataset').addEventListener('change',()=>{sampleIndex=0;surpriseSeed=['surprise','survey'].includes($('dataset').value)?freshSurpriseSeed():null;updateSampleLabel();loadSample();});
$('new-sample').addEventListener('click',()=>{if(busy||demo!=='astronomy')return;if(['surprise','survey'].includes($('dataset').value))surpriseSeed=freshSurpriseSeed();else sampleIndex=(sampleIndex+1)%sampleCount;updateSampleLabel();loadSample();});
for (const button of document.querySelectorAll('[data-view]')) button.addEventListener('click', () => {
  view = button.dataset.view;
  document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('selected', b === button)); draw();
});
async function run() {
  if(demo==='celestial'&&(celestialDictationBusy()||$('celestial-home').disabled))return;
  if (busy||demo==='mechanical'||demo==='astronomy'&&!observations) return;
  if(commandNeedsRelease)$('celestial-example').dispatchEvent(new CustomEvent('change',{detail:'command-ask'}));
  const owner=generation;
  if(isCelestialApplication&&releases.length){lockControls(true);try{await drainReleases();}catch(e){if(owner===generation)$('error').textContent='Could not release previous experiment: '+e.message+' Retry with Ask.';return;}finally{if(owner===generation)lockControls(false);}if(owner!==generation)return;}
  if(demo==='celestial'&&askGravity&&['gravity_playground','gravitational_lensing'].includes($('celestial-example').value)){
    askPending=true;try{await askGravity(v=>{if(owner===generation)lockControls(v);});if(owner===generation)lensPublished=$('celestial-example').value==='gravitational_lensing';return;}finally{if(owner===generation)askPending=false;}
  }
  // This exact shortcut shares Reset sky's restoration and UI synchronization.
  if(demo==='celestial'&&!$('celestial-command')?.value&&/^\s*(?:please\s+)?reset\s+(?:the\s+)?view[.!?]?\s*$/i.test($('prompt').value)){
    $('celestial-home').click();return;
  }
  transitPlayer.reset();
  const marsRun=demo==='celestial'&&prepareCelestialRun();
  if(marsRun===null)return;
  const journal=isCelestialApplication&&demo==='celestial'?beginJournal(marsRun?'mars-transfer':$('celestial-example').value):null;
  askPending=isCelestialApplication; marsRequest=marsRun||askPending?new AbortController():null;$('celestial-mars-cancel').hidden=!marsRun;
  lockControls(true); $('status').textContent = 'RUNNING'; $('error').textContent = '';
  if(demo==='celestial')celestialCost.start();
  $('runtime').textContent='LOCAL ANALYSIS / RUNNING';
  result=null;$('analyze-sample').hidden=demo!=='astronomy';if(demo==='astronomy')$('analyze-sample').textContent='Analyzing…';$('finding-card').classList.remove('awaiting-analysis');$('metrics').hidden=demo==='astronomy';
  if(demo==='astronomy'){resetChartView();updateAnalysisViews();}if(demo!=='celestial')draw();
  metrics([['RESULT','—',''],['RESULT','—',''],['RESULT','—','']]);$('finding-title').textContent='Investigation in progress.';$('finding-text').textContent='The previous result has been cleared. Waiting for local tools and validation.';
  if(isCelestialApplication)$('celestial-example').disabled=false;
  $('trace').replaceChildren();
  const pending=document.createElement('li');pending.className='analysis-activity';
  const orbit=document.createElement('span');orbit.className='activity-orbit';orbit.setAttribute('aria-hidden','true');
  const activity=document.createElement('div'),heading=document.createElement('strong'),dots=document.createElement('span');
  heading.textContent=localAgentEnabled?'Local agent is analyzing':'Running diagnostic analysis';
  dots.className='activity-dots';dots.setAttribute('aria-hidden','true');
  for(let i=0;i<3;i++)dots.append(document.createElement('i'));
  heading.append(dots);
  const detail=document.createElement('p');detail.textContent=demo==='celestial'&&/International Space Station|bundled orbital.elements|satellite/i.test($('prompt').value)?'Searching a bounded day around the bundled satellite epoch. This can take about two minutes. The live viewer resumes with scene controls when the evidence is ready.':demo==='celestial'&&/retrograde|track.*Jupiter|observing plan/i.test($('prompt').value)?'Collecting native sky samples and checking the evidence. Longer time-series investigations can take about two minutes. Completed steps will appear here.':'Working with your selected observations and approved tools. Completed steps will appear here.';
  const elapsed=document.createElement('small');elapsed.className='activity-elapsed';elapsed.setAttribute('aria-hidden','true');elapsed.textContent='0.0 s elapsed';
  activity.append(heading,detail,elapsed);pending.append(orbit,activity);$('trace').append(pending);$('trace').setAttribute('aria-busy','true');
  const activityStarted=performance.now();
  const activityTimer=activityInterval=setInterval(()=>{elapsed.textContent=`${((performance.now()-activityStarted)/1000).toFixed(1)} s elapsed`;},100);
  try {
    const body=demo==='celestial'?{demo,prompt:$('prompt').value,...celestialRequest()}:{demo,prompt:$('prompt').value,dataset:$('dataset').value,sample:sampleIndex,...($('dataset').value==='surprise'?{seed:surpriseSeed}:{}),initial:Number($('initial').value),target:Number($('target').value)};
    if(journal){body.journalId=journal.id;void journal.poll();}
    const response = await fetch('/api/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),...(marsRequest?{signal:marsRequest.signal}:{}) });
    const payload = await response.json();if(owner!==generation)return;
    if (!response.ok){const failure=new Error(payload.error||'The investigation failed.');failure.partialEffects=payload.partialEffects;failure.localUsage=payload.localUsage;throw failure;}
    journal?.stop();journal?.ingest(payload.journal);
    if(demo==='celestial')celestialCost.show(payload);
    if(demo==='astronomy'&&payload.result?.manifest?.sha256!==observations.manifest.sha256)throw Error('Analysis does not match the loaded sample. Reload the observations before retrying.');
    result = payload.result; $('trace').replaceChildren();
    for (const [title, detail] of payload.trace) {
      const li = document.createElement('li'), strong = document.createElement('strong'), p = document.createElement('p');
      strong.textContent = title; p.textContent = detail; li.append(strong, p); $('trace').append(li);
    }
    $('status').textContent = 'COMPLETE'; writeOnDeviceAiBadge($('mode'), payload.planner.source);
    $('runtime').textContent = `${payload.planner.promptUsed ? 'LOCAL AGENT' : 'DETERMINISTIC TOOLS'} / ${payload.metrics.calls} TOOL CALLS / ${(payload.elapsed / 1000).toFixed(2)} s`;
    journal?.prepare(result.scenario?.id||result.mission,reportConclusion(result));journal?.ready();journal?.evidence(preparedEvidence(result));
    renderResults();updateAnalysisViews(); draw();
    if(journal&&result.scenario?.id==='reveal'&&result.validation?.valid&&result.scenario.activeIndex===result.scenario.frames.length-1)journal.end('reveal',result.scenario.frames.length);

  } catch (e) {
    if(owner!==generation)return;
    journal?.fail(e.name==='AbortError');
    if(demo==='celestial')celestialCost.fail(e.localUsage);
    $('runtime').textContent='LOCAL ANALYSIS / INCOMPLETE';
    result = null; draw(); metrics([['RESULT', '—', ''], ['RESULT', '—', ''], ['RESULT', '—', '']]);
    $('finding-title').textContent = 'Investigation incomplete.'; $('finding-text').textContent = 'Resolve the error and run the investigation again.';
    $('error').textContent = e.name==='AbortError'?'Mission planning cancelled. Some token usage may be unavailable; session totals are a recorded minimum. Your sky was preserved.':e.message; $('status').textContent = 'FAILED'; $('trace').replaceChildren();
    if(e.partialEffects){for(const [title,detail] of e.partialEffects.trace){const li=document.createElement('li'),strong=document.createElement('strong'),p=document.createElement('p');strong.textContent=title;p.textContent=detail;li.append(strong,p);$('trace').append(li);}if(e.partialEffects.changes.length)$('finding-text').textContent='The run stopped before publication. Verified display changes listed in the log were already applied.';}
  }
  finally {clearInterval(activityTimer);if(owner!==generation)return;activityInterval=null;askPending=false;marsRequest=null;$('celestial-mars-cancel').hidden=true;$('trace').setAttribute('aria-busy','false');if(demo==='astronomy'&&observations){$('analyze-sample').hidden=false;$('analyze-sample').textContent=result?'Analyze again ↗':'Retry analysis ↗';}lockControls(false);}
}
function metrics(items) {
  $('metrics').replaceChildren(...items.map(([label, value, unit]) => {
    const div = document.createElement('div'), small = document.createElement('small'), strong = document.createElement('strong'), span = document.createElement('span');
    small.textContent = label; strong.textContent = `${value} `; span.textContent = unit; strong.append(span); div.append(small, strong); return div;
  }));
}
function renderResults() {
  $('metrics').hidden=false;
  const r = result;
  if(demo==='celestial'){
    renderCelestial(r);return;
  }
  if (demo === 'astronomy') {
    transitPlayer.show(r);
    metrics([['SIGNAL PERIOD', r.detected ? r.period.toFixed(3) : '—', 'days'], ['DIP DEPTH', r.detected ? (r.depth / r.baseline * 100).toFixed(2) : '—', '%'], ['SIGNAL SCORE', r.snr.toFixed(1), '']]);
    $('dataset-summary').textContent=`Synthetic photometry · ${r.quality.spanDays.toFixed(1)} days · ${r.quality.samples.toLocaleString()} samples`;
    const inconclusive=r.outcome==='inconclusive';
    $('finding-title').textContent = inconclusive?'More observations needed.':r.binaryFlag ? 'A companion, with a caution.' : r.detected ? 'A repeating signal emerges.' : 'No convincing transit signal.';
    $('finding-text').textContent = inconclusive?`The evidence is inconclusive: ${r.validation.flags.join('; ')}. A promising dip alone cannot establish a repeating planet signal. No planet period or radius is reported.`:r.binaryFlag ? `${r.validation.checks.oddEvenFlag?'Alternating deep and shallow eclipses':'A secondary eclipse'} suggest an eclipsing binary. Best photometric repetition: ${r.period.toFixed(3)} days; the physical orbital period may be a multiple of this. A planet interpretation is not supported.` : r.detected ? `${r.events} sampled dips repeat every ${r.period.toFixed(3)} days. Assuming a solar-radius star, the depth implies a companion radius of roughly ${r.radiusEarth.toFixed(1)} Earth radii. This is a candidate signal requiring further validation.` : 'The strongest period does not pass the demonstration threshold. A period-search peak alone is insufficient evidence for a planet.';
    $('caveat').textContent = 'Synthetic observations. Signal score is heuristic, not a false-alarm probability. A repeated photometric signal does not confirm an orbital period or a planet; equal-depth binary eclipses can mimic transits. Radius, when shown, assumes an undiluted transit and solar-radius host.';
  } else {
    metrics([['TOTAL DELTA-V', (r.deltaV * 1000).toFixed(1), 'm/s'], ['TRANSFER TIME', (r.seconds / 60).toFixed(1), 'min'], ['ARRIVAL ERROR', (r.radiusError * 1000).toFixed(4), 'm']]);
    $('finding-title').textContent = r.verified ? 'Transfer verified numerically.' : 'Arrival outside tolerance.';
    $('finding-text').textContent = `Burn 1: ${(r.burn1 * 1000).toFixed(2)} m/s. Burn 2: ${(r.burn2 * 1000).toFixed(2)} m/s. ${r.burn1 < 0 ? 'Retrograde' : 'Prograde'} tangential burns connect the selected circular orbits. The numerical coast agrees with the analytical arrival radius${r.verified ? ' within 1 cm' : ''}.`;
    $('caveat').textContent = 'Ideal instantaneous burns, spherical Earth, coplanar circular orbits. No drag, perturbations, finite-burn effects, rendezvous phasing, or fuel-mass model. Hohmann is a baseline; global optimality is not evaluated.';
  }
}
let plot = null;
function text(str, x, y, color = '#71889a', size = 10, align = 'left') { ctx.fillStyle = color; ctx.font = `${size}px Arial, sans-serif`; ctx.textAlign = align; ctx.fillText(str, x, y); }
function draw() {
  if(demo==='home'||demo==='celestial'||demo==='mechanical'||$('single-observation').hidden)return;
  const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h); plot = null;
  if (!result&&!(demo==='astronomy'&&observations)) { text('Waiting for observations…', w / 2, h / 2, '#999999', 12, 'center'); return; }
  if (demo === 'orbital') return drawOrbit(w, h);
  const titles = { raw: ['Stellar light curve', result?'Normalized flux over time':'Loaded observations · Awaiting analysis', 'Time (days)'], folded: ['Phase-folded light curve', result?`Aligned to a ${result.period.toFixed(3)}-day trial period`:'Analysis required', 'Time from transit center (days)'], spectrum: ['Period search', 'Box-fit improvement across trial periods', 'Trial period (days)'] };
  $('chart-title').textContent = titles[view][0]; $('chart-subtitle').textContent = titles[view][1]; $('legend-text').textContent = view === 'spectrum' ? 'Fit improvement' : 'Observed flux';
  const data = view === 'raw' ? (result?.points||observations.points) : view === 'folded' ? result.folded : result.spectrum;
  let xmin = data[0][0], xmax = data.at(-1)[0], ymin = Math.min(...data.map(p => p[1])), ymax = Math.max(...data.map(p => p[1]));
  const pad = (ymax - ymin) * .15 || .001; ymin -= pad; ymax += pad;
  const left = 61, right = w - 26, top = 20, bottom = h - 46;
  const sx = x => left + (x - xmin) / (xmax - xmin) * (right - left), sy = y => bottom - (y - ymin) / (ymax - ymin) * (bottom - top);
  ctx.strokeStyle = '#383838'; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { const y = top + i / 4 * (bottom - top); ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke(); text((ymax - i / 4 * (ymax - ymin)).toFixed(view === 'spectrum' ? 3 : 3), left - 9, y + 3, '#aaaaaa', 9, 'right'); }
  for (let i = 0; i <= 6; i++) { const x = left + i / 6 * (right - left); text((xmin + i / 6 * (xmax - xmin)).toFixed(1), x, bottom + 19, '#aaaaaa', 9, 'center'); }
  text(titles[view][2], (left + right) / 2, h - 7, '#aaaaaa', 9, 'center');
  if (view === 'spectrum') { ctx.strokeStyle = '#76b900'; ctx.beginPath(); data.forEach(([x, y], i) => i ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y))); ctx.stroke(); }
  else { ctx.fillStyle = '#76b900cc'; for (const [x, y] of data) { ctx.beginPath(); ctx.arc(sx(x), sy(y), 1.4, 0, Math.PI * 2); ctx.fill(); } }
  if (view === 'folded' && result.detected) { ctx.strokeStyle = '#eeeeee'; ctx.lineWidth = 2; ctx.beginPath(); const d = result.duration / 2, b = result.baseline; [[xmin,b],[-d,b],[-d,b-result.depth],[d,b-result.depth],[d,b],[xmax,b]].forEach(([x,y], i) => i ? ctx.lineTo(sx(x),sy(y)) : ctx.moveTo(sx(x),sy(y))); ctx.stroke(); }
  plot = { data, sx, sy, left, right, top, bottom };
}
function drawOrbit(w, h) {
  $('chart-title').textContent = 'Two-impulse orbit transfer'; $('chart-subtitle').textContent = 'Numerically integrated coast · Earth-centered view'; $('legend-text').textContent = 'Transfer path';
  const r = result, center = [w / 2, h / 2], scale = Math.min(w * .40, h * .40) / Math.max(r.r1, r.r2);
  const sx = x => center[0] + x * scale, sy = y => center[1] - y * scale;
  const gradient = ctx.createRadialGradient(center[0] - 15, center[1] - 20, 3, ...center, 6378 * scale);
  gradient.addColorStop(0, '#40647a'); gradient.addColorStop(.7, '#1c394c'); gradient.addColorStop(1, '#122633');
  ctx.fillStyle = gradient; ctx.beginPath(); ctx.arc(...center, 6378 * scale, 0, Math.PI * 2); ctx.fill();
  for (const [radius, color] of [[r.r1, '#8c8c8c'], [r.r2, '#777777']]) { ctx.setLineDash([4, 4]); ctx.strokeStyle = color; ctx.beginPath(); ctx.arc(...center, radius * scale, 0, Math.PI * 2); ctx.stroke(); } ctx.setLineDash([]);
  ctx.strokeStyle = '#76b900'; ctx.lineWidth = 2.5; ctx.beginPath(); r.path.forEach(([x,y], i) => i ? ctx.lineTo(sx(x),sy(y)) : ctx.moveTo(sx(x),sy(y))); ctx.stroke(); ctx.lineWidth = 1;
  for (const [x,y,label] of [[r.r1,0,'BURN 1'],[-r.r2,0,'BURN 2']]) { ctx.fillStyle = '#e9f5d8'; ctx.beginPath(); ctx.arc(sx(x),sy(y),4,0,Math.PI*2);ctx.fill(); text(label,sx(x),sy(y)+22,'#c5dbac',9,'center'); }
  text('EARTH',...center,'#97acba',9,'center'); text(`${r.initial.toLocaleString()} → ${r.target.toLocaleString()} km altitude`,w/2,h-12,'#aaaaaa',10,'center');
}
canvas.addEventListener('pointermove', e => {
  draw(); if (!plot) return;
  const rect = canvas.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top;
  if (x < plot.left || x > plot.right || y < plot.top || y > plot.bottom) return;
  const point = plot.data.reduce((best, p) => Math.abs(plot.sx(p[0]) - x) < Math.abs(plot.sx(best[0]) - x) ? p : best);
  const label = `${point[0].toFixed(3)} d · ${point[1].toFixed(5)}`, tx = Math.min(x + 8, canvas.clientWidth - 180);
  ctx.fillStyle = '#262626'; ctx.fillRect(tx, plot.top, 172, 24); text(label, tx + 8, plot.top + 16, '#eeeeee', 10);
});
canvas.addEventListener('pointerleave', draw);
new ResizeObserver(draw).observe(canvas);
await fetch('/api/status').then(r => r.json()).then(s => {sampleCount=s.observationSamplesPerKind||1;localAgentEnabled=s.mode.startsWith('Local model');nativeStellariumGui=s.nativeStellariumGui===true;updateSampleLabel(); writeOnDeviceAiBadge($('mode'), s.mode); if (localAgentEnabled) $('controller-note').textContent = 'The local agent selects approved tools and reads their results. Controls set the experiment inputs. A report is accepted only after scientific validation.'; }).catch(() => {});
const startupMode=$('mode').textContent;
initCelestial(()=>{if(demo==='celestial')resetSky();},()=>{commandNeedsRelease=false;return retireExperiment(true).drain;},{nativeStellariumGui});

// Homepage entry points share the demo navigation lifecycle.
for(const button of document.querySelectorAll('[data-open-demo]'))button.addEventListener('click',()=>$(button.dataset.openDemo).click());
for(const link of document.querySelectorAll('.nv-logo,.nv-product'))link.addEventListener('click',event=>{event.preventDefault();$('home').click();});
if(isCelestialApplication){$('celestial').click();askGravity=initCelestialApplication();}
