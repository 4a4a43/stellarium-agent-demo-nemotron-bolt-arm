import {toolStep} from './public/investigation-journal.js';
import {loadRealObservations,REAL_OBSERVATION_ID} from './core/astronomy/real-observations.mjs';
import {isExplainQuestion} from './core/stellarium-agent/explain-intent.mjs';
import {initializeSky,validateViewportSize} from './core/stellarium-agent/presentation.mjs';
import {studyKind} from './core/stellarium-agent/studies.mjs';
import {sceneEditRequests} from './core/tools/scenario-edit-tools.mjs';
import {surveyTargetSeed,SURVEY_SIZE} from './core/astronomy/survey.mjs';
import {computerClock,validateClockRequest} from './core/stellarium-agent/clock.mjs';
import {randomUUID} from 'node:crypto';
import {scenarioId} from './datasets/stellarium-agent/scenarios.mjs';
import {applyScenarioScene,restoreScenario,scenarioDigest} from './core/stellarium-agent/scenarios.mjs';
import {createSatellitePlayback} from './core/stellarium-agent/satellite-playback.mjs';
import {createFuturePlayback} from './core/stellarium-agent/future-sky.mjs';
import {createSunrisePlayback} from './core/stellarium-agent/sunrise-year.mjs';
import http from 'node:http';
import {jupiterReference,unavailable} from './core/experiments/gravity-agent.mjs';
import {captureM31} from './core/experiments/lens-reference.mjs';
import {planLens} from './core/experiments/lens-plan.mjs';
import {createGravityJobs} from './core/experiments/gravity-host.mjs';
import {readJsonBody} from './core/http-json.mjs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { planTransfer } from './science.mjs';
import { runInvestigation } from './core/agents/controller.mjs';
import {assertSurpriseSeed} from './datasets/astronomy/surprise.mjs';
import {assertSampleIndex,SAMPLE_COUNT} from './datasets/astronomy/sample-bank.mjs';
import {loadObservations,OBSERVATION_IDS} from './core/astronomy/datasets.mjs';
import { imageManifest, loadImage, loadTile, validateImageSelection,validateRegions } from './core/galaxy/images.mjs';
import {catalogTargets} from './core/galaxy/catalog.mjs';
import {stellariumAdapter,validateViewGesture} from './core/stellarium-agent/adapter.mjs';
import {validateCelestialRequest} from './core/stellarium-agent/science.mjs';
import {stageCluster,clusterIntro,withClusterIntro} from './core/stellarium-agent/star-cluster.mjs';
import {runtimeAvailable,launchStellarium,stopOwnedStellarium,framePath,isolatedPreview,startIsolatedSky,ownsSky,ownedSkyIdentity,credential,skyPort} from './core/stellarium-agent/runtime.mjs';
import {createFrameCapture} from './core/stellarium-agent/frames.mjs';
import {nativePick,validatePick} from './core/stellarium-agent/picking.mjs';
import {planQuestion} from './core/stellarium-agent/questions.mjs';
import {streamFrames} from './core/stellarium-agent/stream.mjs';
import {LIFTING_PROMPT} from './core/mechanical/lifting-design.mjs';
import {speechStatus,createSpeechTranscriber} from './core/speech/runtime.mjs';
import {readSpeechBody} from './core/speech/wav.mjs';
import {createDeviceInfo} from './core/device-info.mjs';
import {searchMarsTransfer} from './core/astronomy/mars-transfer.mjs';
import {isMarsMissionPrompt} from './datasets/mars/scenario.mjs';
import {createNativeMarsService,validateMarsNativeOwner,validateMarsNativeControl} from './core/stellarium-agent/mars-native-runtime.mjs';

const port = Number(process.env.PORT || 3000);
const files = { '/stellarium-agent-scenarios.js':['../datasets/stellarium-agent/scenarios.mjs','text/javascript'], '/stellarium-agent-scenario-player.js':['stellarium-agent-scenario-player.js','text/javascript'], '/stellarium-agent-studies.js':['stellarium-agent-studies.js','text/javascript'], '/stellarium-agent-hover.js':['stellarium-agent-hover.js','text/javascript'], '/stellarium-agent-inspector.js':['stellarium-agent-inspector.js','text/javascript'], '/stellarium-agent-stream.js':['stellarium-agent-stream.js','text/javascript'], '/stellarium-agent-controls.js':['stellarium-agent-controls.js','text/javascript'], '/stellarium-agent-clock.js':['stellarium-agent-clock.js','text/javascript'], '/stellarium-agent.js':['stellarium-agent.js','text/javascript'], '/galaxy-detail.js':['galaxy-detail.js','text/javascript'], '/': ['index.html', 'text/html'], '/survey.js':['survey.js','text/javascript'], '/app.js': ['app.js', 'text/javascript'], '/galaxy.js':['galaxy.js','text/javascript'], '/galaxy-animation.js':['galaxy-animation.js','text/javascript'], '/transit-player.js':['transit-player.js','text/javascript'], '/style.css': ['style.css', 'text/css'] };
files['/investigation-journal.js']=['investigation-journal.js','text/javascript'];
files['/cloud-cost.js']=['../core/usage/cloud-cost.mjs','text/javascript'];
files['/survey-cost.js']=['survey-cost.js','text/javascript'];
files['/local-cost.js']=['local-cost.js','text/javascript'];
files['/token-session.js']=['../core/usage/token-session.mjs','text/javascript'];
files['/mechanical.js']=['mechanical.js','text/javascript'];
files['/mechanical-model.js']=['../core/mechanical/hoist.mjs','text/javascript'];
files['/kaizen-foundations.css']=['vendor/kaizen/foundations.css','text/css'];
files['/rtx-foundations.css']=['rtx-foundations.css','text/css'];
files['/stellarium-agent-dictation.js']=['stellarium-agent-dictation.js','text/javascript'];
files['/dictation-worklet.js']=['dictation-worklet.js','text/javascript'];
files['/dictation-audio.js']=['dictation-audio.js','text/javascript'];
files['/device-info.js']=['device-info.js','text/javascript'];
files['/mars-transfer']=['mars-transfer.html','text/html'];
files['/mars-transfer.js']=['mars-transfer.js','text/javascript'];
files['/mars-transfer.css']=['mars-transfer.css','text/css'];
files['/mars-scenario.js']=['../datasets/mars/scenario.mjs','text/javascript'];
files['/mars-playback.js']=['mars-playback.js','text/javascript'];
files['/mars-plot.js']=['mars-plot.js','text/javascript'];
files['/stellarium-agent-mars.js']=['stellarium-agent-mars.js','text/javascript'];
files['/stellarium-agent-mars-native.js']=['stellarium-agent-mars-native.js','text/javascript'];
files['/mars-surface.js']=['mars-surface.js','text/javascript'];
files['/stellarium-agent-explain-intent.js']=['../core/stellarium-agent/explain-intent.mjs','text/javascript'];
files['/view-intent.mjs']=['../core/stellarium-agent/view-intent.mjs','text/javascript'];
files['/real-observations.js']=['real-observations.js','text/javascript'];
files['/stellarium-agent-satellite.js']=['stellarium-agent-satellite.js','text/javascript'];
files['/cluster-lab.js']=['cluster-lab.js','text/javascript'];
files['/stellarium-agent-future-sky.js']=['stellarium-agent-future-sky.js','text/javascript'];
files['/stellarium-agent-sunrise.js']=['stellarium-agent-sunrise.js','text/javascript'];
files['/nvidia-logo.svg']=['nvidia-logo.svg','image/svg+xml'];
const model = process.env.LOCAL_MODEL;
files['/stellarium-agent']=['index.html','text/html'];
files['/stellarium-agent/']=['index.html','text/html'];
// Keep existing Preview bookmarks working; advertise only the new URL.
files['/celestial-app']=files['/stellarium-agent'];
files['/celestial-app/']=files['/stellarium-agent/'];
files['/basic-commands.js']=['basic-commands.js','text/javascript'];
files['/stellarium-agent-app-shell.js']=['stellarium-agent-app-shell.js','text/javascript'];
for(const file of ['lensing-map.js','lensing-lab.js','lensing-live.js'])files['/'+file]=[file,'text/javascript'];
files['/stellarium-agent-app.css']=['stellarium-agent-app.css','text/css'];
const transcribeSpeech=createSpeechTranscriber();
const deviceInfo=createDeviceInfo();
let marsCalculating=false;
const nativeMars=createNativeMarsService();let marsMissionSession=null,nativeMarsStream=false;
let abandonedCelestialRun=false;
let latestJournal=null;
let running = false;let scenarioSession=null;let studySession=null;let surveyProgress=null;let mechanicalProgress=null;
let viewTask=null,streamActive=false,clockMode='live',previewDuringRun=false;
let lensKey,lensDrain;
const manualCamera=stellariumAdapter();
const captureFrame=createFrameCapture({path:framePath,capture:()=>stellariumAdapter().capture()});
async function restoreSession(session,native){
 await session.futurePlayback?.pause();await session.satellitePlayback?.dispose();
 const output=await restoreScenario(session.plan,native);
 if(session.plan.futureSky?.restoreLive||session.plan.sunriseYear?.restoreLive){await native.computerTime();clockMode='live';output.clockMode='live';}else output.clockMode=clockMode;
 for(const change of session.edits?.values()||[])if(!Object.hasOwn(session.plan.original.properties,change.id))await native.setProperty(change.id,change.before);
 session.edits?.clear();return output;
}
let lensBusy=false;
const gravityJobs=createGravityJobs({referenceView:async signal=>{
 if(running||viewTask||scenarioSession||studySession||marsMissionSession||!ownsSky())return unavailable('Sky busy, reserved, or not owned by this host.');
 running=true;
 try{return await jupiterReference(manualCamera,signal,captureFrame);}finally{running=false;}
}});
export const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data: blob:; object-src 'none'; frame-ancestors 'none'");
  try {
    const url = new URL(req.url, 'http://localhost');
    if(req.method==='POST'&&req.headers.origin&&![`http://localhost:${port}`,`http://127.0.0.1:${port}`].includes(req.headers.origin)){res.writeHead(403);res.end();return;}
    if(nativeMars.inPlaceActive()&&/^\/api\/(?:celestial\/|experiments\/)/.test(url.pathname)&&!url.pathname.startsWith('/api/celestial/mars-native/')&&!['/api/celestial/status','/api/celestial/handoff','/api/celestial/home','/api/celestial/journal'].includes(url.pathname)){
      res.writeHead(409,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Finish or hand off the same-window Mars mission before changing the sky.'}));return;
    }
    if(url.pathname==='/api/experiments/cluster'){
      const body=await readJsonBody(req,500,'Seeded cluster');
      if(req.method!=='POST'||!scenarioSession||scenarioSession.plan.id!=='star_cluster'||body.token!==scenarioSession.token||Date.now()>scenarioSession.expiresAt||Object.keys(body).some(k=>!['token','particleCount','seed','virialRatio'].includes(k)))throw Error('Ask for the Hyades before running a hypothetical cluster.');
      const {particleCount,seed,virialRatio}=body;if(![256,1024].includes(particleCount)||![0.5,1.5].includes(virialRatio)||!Number.isInteger(seed)||seed<0||seed>2147483647)throw Error('Invalid seeded cluster preset.');
      const controller=new AbortController();res.once('close',()=>controller.abort());
      const {runCluster}=await import('./core/experiments/cluster-compute.mjs');const result=await runCluster({particleCount,seed,virialRatio},{signal:controller.signal});
      res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));return;
    }
    if(url.pathname==='/api/experiments/lensing/live'){
      if(req.method!=='POST'||!lensKey||req.headers['x-lens-run']!==lensKey)throw Error('Ask for a lens run first.');
      const {fov}=await readJsonBody(req,128,'Live field');if(![2,4].includes(fov))throw Error('Unsupported native field.');
      if(lensDrain)await lensDrain;
      if(res.destroyed)return;
      if(req.headers['x-lens-run']!==lensKey)throw Error('Lens run has ended.');
      if(!ownsSky()||running||viewTask||scenarioSession||studySession||marsMissionSession)throw Error('Native sky unavailable or reserved.');
      running=true;let release;lensDrain=new Promise(ok=>release=ok);
      const stop=new AbortController(),end=()=>stop.abort(),timer=setTimeout(()=>res.destroy(),120000);
      res.once('close',end);res.setTimeout(12000,()=>res.destroy());
      try{const result=await captureM31(manualCamera,stop.signal,captureFrame,{fov,during:async()=>{
        stop.signal.throwIfAborted();res.writeHead(200,{'Content-Type':'application/x-celestial-frames','Cache-Control':'no-store'});
        await streamFrames(res,{capture:captureFrame,allowed:()=>!stop.signal.aborted,prepare:()=>manualCamera.previewRate(true),release:()=>manualCamera.previewRate(false)});
      }});if(result.status!=='verified')throw Error(result.reason);
      }finally{clearTimeout(timer);res.off('close',end);running=false;lensDrain=null;release();}return;
    }
    if(url.pathname==='/api/experiments/lensing'){
      res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');
      if(req.method!=='POST'||url.search){res.writeHead(405);res.end('{}');return;}
      if(lensBusy){res.writeHead(409);res.end(JSON.stringify({error:'Lens planner busy'}));return;}
      lensBusy=true;const stop=new AbortController(),signal=AbortSignal.any([stop.signal,AbortSignal.timeout(60000)]);res.once('close',()=>stop.abort());
      try{const record=await planLens(await readJsonBody(req,8192,'Lens request'),signal);let context={status:'unavailable'};
        if(ownsSky()&&!running&&!viewTask&&!scenarioSession&&!studySession&&!marsMissionSession){running=true;try{context=await captureM31(manualCamera,signal,captureFrame);}finally{running=false;}}else context.reason='Native sky not owned or reserved.';
        signal.throwIfAborted();record.liveKey=lensKey=randomUUID();record.context=context;res.end(JSON.stringify(record));
      }catch(error){if(!res.destroyed){res.writeHead(400);res.end(JSON.stringify({error:error.message}));}}finally{lensBusy=false;}return;
    }
    const gravityPath='/api/experiments/gravity';
    if(url.pathname===gravityPath||url.pathname.startsWith(gravityPath+'/')){
      res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');
      try{
        if(url.search)throw Error('Unsupported gravity query.');
        const id=url.pathname.slice(gravityPath.length+1);
        if(req.method==='POST'&&url.pathname===gravityPath){
          const body=await readJsonBody(req,8192,'Gravity request');
          const runId=gravityJobs.start(body);res.writeHead(202);res.end(JSON.stringify({runId}));
        }else if(id&&(req.method==='GET'||req.method==='DELETE')){
          if(req.method==='DELETE'&&req.headers.origin&&![`http://localhost:${port}`,`http://127.0.0.1:${port}`].includes(req.headers.origin)){res.writeHead(403);res.end();return;}
          res.end(JSON.stringify(req.method==='GET'?gravityJobs.get(id):gravityJobs.cancel(id)));
        }else{res.writeHead(405);res.end(JSON.stringify({error:'Unsupported gravity method.'}));}
      }catch(error){res.writeHead(error.statusCode||400);res.end(JSON.stringify({error:error.message}));}return;
    }
    if(req.method==='GET'&&url.pathname==='/api/device'){
      res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');res.end(JSON.stringify(await deviceInfo()));return;
    }
    if(url.pathname.startsWith('/api/celestial/mars-native/')){
      const path=url.pathname.split('/').at(-1);
      res.setHeader('Cache-Control','no-store');
      if(req.method==='POST'&&path==='start'){
        const body=await readJsonBody(req,600,'Native mission request');validateMarsNativeOwner(body);
        if(Object.keys(body).some(k=>!['missionId','requestId','width','height','presentation'].includes(k))||body.presentation!==undefined&&body.presentation!=='in-place')throw Error('Unsupported native mission opening parameters.');
        let inPlace=null;
        if(body.presentation==='in-place'){
          if(process.env.CELESTIAL_MARS_IN_PLACE!=='1')throw Error('In-place Mars playback is not enabled.');
          const identity=ownedSkyIdentity();
          if(!identity||viewTask||running||lensBusy||lensDrain||streamActive||scenarioSession||studySession||clockMode!=='live')throw Error('In-place Mars playback requires the idle owned native sky and no Preview stream.');
          if(body.width!==undefined||body.height!==undefined)throw Error('In-place Mars playback preserves the existing window size.');
          inPlace={port:skyPort,secret:credential(),catalog:fileURLToPath(new URL('./.local/stellarium/profile/data/ssystem_minor.ini',import.meta.url)),backup:fileURLToPath(new URL('./.local/stellarium/mars-in-place-recovery.ini',import.meta.url)),assertOwned:()=>{const current=ownedSkyIdentity();if(!current||current.pid!==identity.pid||current.startedAt!==identity.startedAt)throw Error('The owned native Stellarium window changed.');}};
        }else validateViewportSize({width:body.width,height:body.height});
        if(running)throw Error('Wait for the current investigation to finish.');
        if(!marsMissionSession||body.missionId!==marsMissionSession.id||Date.now()>marsMissionSession.expiresAt)throw Error('Run Next Stop: Mars before opening its native view.');
        const controller=new AbortController(),disconnected=()=>{if(!res.writableEnded)controller.abort();};res.once('close',disconnected);
        try{const state=await nativeMars.open(body,marsMissionSession.route,controller.signal,inPlace);if(!res.destroyed){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(state));}}finally{res.removeListener('close',disconnected);}return;
      }
      if(req.method==='POST'&&path==='control'){
        const body=validateMarsNativeControl(await readJsonBody(req,600,'Native mission control'));
        const result=await nativeMars.control(body);res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));return;
      }
      if(req.method==='GET'&&['status','stream'].includes(path)){
        if(path==='stream'&&nativeMars.inPlaceActive())throw Error('In-place Mars is shown only in the native window.');
        if([...url.searchParams.keys()].some(k=>!['missionId','requestId'].includes(k)))throw Error('Unsupported native mission query.');
        const owner=validateMarsNativeOwner(Object.fromEntries(url.searchParams));
        const state=nativeMars.status(owner);
        if(path==='status'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(state));return;}
        if(nativeMarsStream)throw Error('Native mission preview is already open in another viewer.');
        nativeMarsStream=true;res.writeHead(200,{'Content-Type':'application/octet-stream','X-Accel-Buffering':'no'});
        try{await streamFrames(res,{capture:()=>nativeMars.capture(owner),allowed:()=>{try{return !nativeMars.status(owner).closed;}catch{return false;}},prepare:async()=>{},release:async()=>{}});}catch{res.destroy();}finally{nativeMarsStream=false;}return;
      }
      res.writeHead(404);res.end();return;
    }
    if(req.method==='POST'&&url.pathname==='/api/celestial/mars-transfer'){
      const body=await readJsonBody(req);
      if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length)throw Error('The Mars physics preview takes no parameters; its start comes from the computer clock.');
      if(running||marsCalculating){res.writeHead(429,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Another calculation is running. Wait for it to finish.'}));return;}
      marsCalculating=true;const controller=new AbortController(),closed=()=>{if(!res.writableEnded)controller.abort();};res.once('close',closed);
      try{const result=await searchMarsTransfer(new Date().toISOString(),{signal:controller.signal});if(!res.destroyed){res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));}}
      finally{res.removeListener('close',closed);marsCalculating=false;}
      return;
    }
    if(req.method==='GET'&&url.pathname==='/api/speech/status'){
      res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');res.end(JSON.stringify(speechStatus()));return;
    }
    if(req.method==='POST'&&url.pathname==='/api/speech/transcribe'){
      if(req.headers['content-type']?.split(';')[0]!=='audio/wav')throw Error('Send a WAV recording from the microphone control.');
      if(running)throw Error('Wait for the current investigation before dictating a question.');
      const audio=await readSpeechBody(req),controller=new AbortController();
      const closed=()=>{if(!res.writableEnded)controller.abort();};res.once('close',closed);
      try{const result=await transcribeSpeech(audio,{signal:controller.signal});if(!res.destroyed){res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));}}
      finally{res.removeListener('close',closed);}
      return;
    }
    if(req.method==='GET'&&url.pathname==='/api/mechanical/progress'){
      if(!mechanicalProgress||url.searchParams.get('id')!==mechanicalProgress.id)throw Error('No matching mechanical investigation.');
      res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');res.end(JSON.stringify(mechanicalProgress));return;
    }
    if(req.method==='POST'&&url.pathname==='/api/mechanical/design'){
      const body=await readJsonBody(req);
      if(!body||Object.keys(body).some(k=>k!=='progressId')||typeof body.progressId!=='string'||!/^[0-9a-f-]{36}$/i.test(body.progressId))throw Error('Supply a mechanical progress ID only. The fixed lifting brief runs on the server.');
      if(running){res.writeHead(429,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Another investigation is running. Try again after it finishes.'}));return;}
      running=true;
      const progress={id:body.progressId,phase:'running',events:[]};mechanicalProgress=progress;
      try{
        const result=await runInvestigation({demo:'mechanical',scenario:'lifting-machine',prompt:LIFTING_PROMPT},{model,maxTurns:16,onToolEvent:event=>progress.events.push(event)});
        progress.phase='complete';res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));
      }catch(error){progress.phase='failed';throw error;}
      finally{running=false;}
      return;
    }
    if(req.method==='GET'&&url.pathname==='/api/survey/progress'){
      res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');
      res.end(JSON.stringify(surveyProgress?.id===url.searchParams.get('id')?surveyProgress:null));return;
    }
    if(req.method==='GET'&&url.pathname==='/api/celestial/status'){
      let native=null;try{const status=await stellariumAdapter().status();native={time:status.time,location:status.location,fov:status.view?.fov};}catch{}
      res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify({available:runtimeAvailable(),connected:Boolean(native),native,clockMode,previewDuringRun,activeScenario:scenarioSession?.plan.id||null,computerUtc:new Date().toISOString(),version:'26.3',viewer:'Continuous native frame stream; measured presentation rate shown in viewer. Native GPU capture remains planned.'}));return;
    }
    if(req.method==='POST'&&url.pathname==='/api/celestial/clock'){
      const body=validateClockRequest(await readJsonBody(req,300,'Clock request'));
      if(['star_cluster','future-sky','sunrise-year'].includes(scenarioSession?.plan.id)){res.writeHead(409,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Use Return to starting sky or Reset sky before changing the clock.'}));return;}
      if(running||viewTask){res.writeHead(409,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Wait for the current sky operation before changing its clock.'}));return;}
      viewTask=(async()=>{studySession=null;if(scenarioSession){await restoreSession(scenarioSession,stellariumAdapter());scenarioSession=null;}const native=stellariumAdapter();if(body.mode==='live')await native.computerTime();else await native.time(Date.parse(body.utc)/86400000+2440587.5);clockMode=body.mode;const status=await native.status();return {mode:clockMode,native:{time:status.time,location:status.location,fov:status.view?.fov}};})();
      let result;try{result=await viewTask;}finally{viewTask=null;}
      res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));return;
    }
    // Picker fence. Restore displaced experiment state, but do not initialize a new Home view.
    if(req.method==='POST'&&url.pathname==='/api/celestial/handoff'){
      const body=await readJsonBody(req,128,'Experiment handoff');
      if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length)throw Error('Experiment handoff takes no arguments.');
      // A disconnected non-Mars Ask may still be measuring the sky. Let its
      // validated transaction finish rather than aborting halfway through native writes.
      const deadline=Date.now()+3000;
      while(abandonedCelestialRun&&running&&!res.destroyed&&Date.now()<deadline)await new Promise(ok=>setTimeout(ok,75));
      if(res.destroyed)return;
      if(running||viewTask||lensBusy||marsCalculating){res.writeHead(409,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Wait for the outgoing investigation to finish.'}));return;}
      viewTask=(async()=>{await nativeMars.close();if(scenarioSession&&!scenarioSession.restored)await restoreSession(scenarioSession,stellariumAdapter());scenarioSession=null;marsMissionSession=null;studySession=null;lensKey=null;})();
      try{await viewTask;}finally{viewTask=null;}
      res.setHeader('Content-Type','application/json');res.end(JSON.stringify({released:true}));return;
    }
    if(req.method==='POST'&&['/api/celestial/home','/api/celestial/viewport'].includes(url.pathname)){
      const body=await readJsonBody(req,300,'Presentation request');
      const home=url.pathname.endsWith('/home');if(home&&(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length))throw Error('Reset sky takes no arguments.');if(!home)validateViewportSize(body);
      if(home){await scenarioSession?.futurePlayback?.pause();await scenarioSession?.satellitePlayback?.pause();}
      if(running||viewTask||home&&(lensBusy||marsCalculating)){res.writeHead(409,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Wait for the current sky operation.'}));return;}
      viewTask=(async()=>{const native=stellariumAdapter();if(!home)return native.resizeViewport(body);lensKey=null;marsMissionSession=null;await nativeMars.close();studySession=null;if(scenarioSession){if(!scenarioSession.restored)await restoreSession(scenarioSession,native);scenarioSession=null;}manualCamera.resetCamera();const result=await initializeSky(native);clockMode='live';return result;})();let result;try{result=await viewTask;}finally{viewTask=null;}res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));return;
    }
    if(req.method==='POST'&&url.pathname==='/api/celestial/start'){
      if(running)throw Error('Wait for the investigation to finish.');
      if(isolatedPreview||process.env.CELESTIAL_REQUIRE_OWNED==='1'){res.end(JSON.stringify(await startIsolatedSky()));return;}
      try{await stellariumAdapter().status();res.end(JSON.stringify({started:true,existing:true}));}catch{res.end(JSON.stringify(launchStellarium()));}return;
    }
    if(req.method==='POST'&&url.pathname==='/api/celestial/scenario'){
      const body=await readJsonBody(req,1000,'Scenario request');
      if(!body||Object.keys(body).some(k=>!['token','index','action'].includes(k))||!scenarioSession||body.token!==scenarioSession.token)throw Error('Run a scenario before using its scene controls.');
      const future=['star_cluster','future-sky','sunrise-year'].includes(scenarioSession.plan.id),satellite=Boolean(scenarioSession.satellitePlayback);
      if(body.action!==undefined&&!['restore',...(future||satellite?['play','pause','status']:[])].includes(body.action))throw Error('Unknown scenario action.');
      if(!body.action&&(!Number.isInteger(body.index)||body.index<0||body.index>=scenarioSession.plan.scenes.length))throw Error('Choose a prepared scene.');
      if(scenarioDigest(scenarioSession.plan)!==scenarioSession.digest)throw Error('Stored scenario evidence changed. Run it again.');
      if(!body.action&&Date.now()>scenarioSession.expiresAt)throw Error('This scenario expired. Reset or run it again.');
      if(satellite&&['play','pause','status'].includes(body.action)){
        if(body.index!==undefined)throw Error('Use either a pass sample or a playback action.');
        if(body.action==='play'&&Date.now()>scenarioSession.expiresAt)throw Error('This scenario expired. Run it again.');
        if(running||viewTask)throw Error('Wait for the current sky operation.');
        viewTask=scenarioSession.satellitePlayback.command(body.action);let output;
        try{output=await viewTask;}finally{viewTask=null;}
        res.setHeader('Content-Type','application/json');res.end(JSON.stringify(output));return;
      }
      if(future&&['play','pause','status'].includes(body.action)){
        const player=scenarioSession.futurePlayback;
        if(scenarioSession.plan.sunriseYear&&body.index!==undefined)throw Error('Use either a sunrise sample or a playback action.');
        player.touch?.();
        if(body.action==='play'){
          if(Date.now()>scenarioSession.expiresAt)throw Error('This scenario expired. Run it again.');
          if(running)throw Error('Wait for the current sky operation.');if(viewTask&&!player.snapshot().playing)await viewTask;
          if(!player.snapshot().playing){if(player.snapshot().fraction>=1)await applyScenarioScene(scenarioSession.plan,0,stellariumAdapter());const task=player.play();viewTask=task;void task.finally(()=>{if(viewTask===task)viewTask=null;});}
        }else if(body.action==='pause')await player.pause();
        res.setHeader('Content-Type','application/json');res.end(JSON.stringify(player.snapshot()));return;
      }
      if(future)await scenarioSession.futurePlayback.pause();
      if(satellite)await scenarioSession.satellitePlayback.pause();
      if(running||viewTask){res.writeHead(409,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Wait for the current sky operation.'}));return;}
      manualCamera.resetCamera();const plan=scenarioSession.plan;viewTask=body.action==='restore'?restoreSession(scenarioSession,stellariumAdapter()):applyScenarioScene(plan,body.index,stellariumAdapter(),AbortSignal.timeout(15000));let output;
      try{output=await viewTask;scenarioSession.restored=body.action==='restore';if(future&&!body.action)await scenarioSession.futurePlayback.seek(body.index);if(satellite&&!body.action)await scenarioSession.satellitePlayback.seek(body.index);if((future||satellite)&&body.action==='restore')scenarioSession=null;}finally{viewTask=null;}res.setHeader('Content-Type','application/json');res.end(JSON.stringify(output));return;
    }
    if(req.method==='POST'&&url.pathname==='/api/celestial/focus'){
      if(running)throw Error('Wait for the investigation to finish.');
      const body=await readJsonBody(req,1000);if(running||viewTask)throw Error('Wait for the current sky operation to finish.');
      manualCamera.resetCamera();viewTask=stellariumAdapter().catalogFocus(body.target,body.fov??25);
      try{await viewTask;}finally{viewTask=null;}res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true}));return;
    }
    if(req.method==='POST'&&url.pathname==='/api/celestial/view'){
      const gesture=validateViewGesture(await readJsonBody(req,1000));
      if(running||viewTask){res.writeHead(409,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Sky controls are paused while another sky operation finishes.'}));return;}
      viewTask=manualCamera.gesture(gesture);
      try{await viewTask;}finally{viewTask=null;}
      res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true}));return;
    }
    if(req.method==='POST'&&url.pathname==='/api/celestial/pick'){
      const click=validatePick(await readJsonBody(req,1000));
      if(running||viewTask){res.writeHead(409,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Wait for the current sky operation to finish before selecting an object.'}));return;}
      viewTask=(async()=>{const native=stellariumAdapter();await native.clearSelection();await nativePick(click);await new Promise(r=>setTimeout(r,80));return native.selected();})();
      let selection;try{selection=await viewTask;}finally{viewTask=null;}
      res.setHeader('Content-Type','application/json');res.end(JSON.stringify(selection));return;
    }
    if(req.method==='GET'&&url.pathname==='/api/celestial/stream'){
      const ownsClusterStream=()=>scenarioSession?.plan.id!=='star_cluster'||req.headers['x-cluster-view']===scenarioSession.token;
      if(!ownsClusterStream()||running&&!previewDuringRun||streamActive){res.writeHead(409,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Preview is paused or already open in another viewer.'}));return;}
      streamActive=true;res.socket?.setNoDelay(true);res.setTimeout(5000,()=>res.destroy());
      res.writeHead(200,{'Content-Type':'application/x-celestial-frames','Cache-Control':'no-store','X-Accel-Buffering':'no'});
      try{await streamFrames(res,{capture:captureFrame,allowed:()=>ownsClusterStream()&&(!running||previewDuringRun),prepare:()=>manualCamera.previewRate(true),release:()=>manualCamera.previewRate(false)});}
      catch{res.destroy();}finally{streamActive=false;}return;
    }
    if(req.method==='GET'&&url.pathname==='/api/celestial/frame'){
      if(running&&!previewDuringRun)throw Error('Frame refresh waits while the investigation measures the sky.');
      const frame=await captureFrame();
      res.setHeader('Content-Type','image/jpeg');res.setHeader('Cache-Control','no-store');res.setHeader('X-Capture-Time',String(frame.at));res.end(frame.bytes);return;
    }
    if(req.method==='GET'&&url.pathname==='/api/real-observations'){
      const data=loadRealObservations(url.searchParams.get('id'));res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));return;
    }
    if(req.method==='POST'&&url.pathname==='/api/real-observations/analyze'){
      const body=await readJsonBody(req,400,'Real observation request');
      if(!body||Object.keys(body).some(k=>!['observationId','scenarioToken'].includes(k))||body.observationId!==REAL_OBSERVATION_ID)throw Error('Choose an installed real observation set.');
      if(!scenarioSession||scenarioSession.plan.id!=='exoplanets'||body.scenarioToken!==scenarioSession.token||Date.now()>scenarioSession.expiresAt||scenarioDigest(scenarioSession.plan)!==scenarioSession.digest)throw Error('Run Exoplanet Explorer before analyzing its bundled evidence.');
      if(running||viewTask)throw Error('Wait for the current investigation to finish.');
      running=true;const controller=new AbortController(),disconnected=()=>{if(!res.writableEnded)controller.abort();};res.once('close',disconnected);
      try{const payload=await runInvestigation({demo:'real-photometry',observationId:body.observationId,prompt:'Inspect the selected real measurements, search for repeated dips, validate the evidence, then reveal the published comparison. Do not assume a planet from the host name.'},{model,signal:controller.signal,maxTurns:8});if(!res.destroyed){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(payload));}}
      finally{running=false;res.removeListener('close',disconnected);}return;
    }
    if(req.method==='GET'&&url.pathname==='/api/observations'){

      const dataset=url.searchParams.get('dataset'),sampleText=url.searchParams.get('sample')??'0';
      if(!OBSERVATION_IDS.includes(dataset)||!/^\d+$/.test(sampleText))throw Error('Choose an observation kind and valid sample number.');
      const sample=assertSampleIndex(Number(sampleText));
      const seedText=url.searchParams.get('seed');
      if(dataset==='surprise'&&(seedText===null||!/^\d+$/.test(seedText)))throw Error('A random observation requires a valid seed.');
      const {points,summary,manifest}=loadObservations(dataset,sample,dataset==='surprise'?assertSurpriseSeed(Number(seedText)):undefined);
      // Loading raw observations never invokes an agent, period search or validator.
      res.setHeader('Content-Type','application/json');res.end(JSON.stringify({points,manifest,summary:{samples:summary.samples,spanDays:summary.spanDays,timeUnit:summary.timeUnit,fluxUnit:summary.fluxUnit}}));return;
    }
    if(req.method==='GET'&&url.pathname==='/api/galaxy/catalog'){
      res.setHeader('Content-Type','application/json');res.end(JSON.stringify(imageManifest));return;
    }
    const targetPath=url.pathname.match(/^\/api\/galaxy\/targets\/(gi\d\d)$/);
    if(req.method==='GET'&&targetPath){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(catalogTargets(targetPath[1])));return;}
    const tilePath=url.pathname.match(/^\/api\/tiles\/(gi\d\d)\/(\d{1,2})\/(\d{1,3})-(\d{1,3})\.jpg$/);
    if(req.method==='GET'&&tilePath){const [,id,l,x,y]=tilePath,tile=loadTile(id,Number(l),Number(x),Number(y));res.setHeader('Content-Type','image/jpeg');res.end(tile.bytes);return;}
    if(req.method==='GET'&&/^\/api\/images\/gi\d\d\.jpg$/.test(url.pathname)){
      const image=loadImage(url.pathname.split('/').at(-1).replace('.jpg',''));
      res.setHeader('Content-Type','image/jpeg');res.end(image.bytes);return;
    }
    if (req.method === 'GET' && url.pathname === '/api/status') {
      res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ mode: model ? `Local model · ${model}` : 'Deterministic controller', local: true, observationSamplesPerKind:SAMPLE_COUNT, nativeStellariumGui:process.env.CELESTIAL_NATIVE_GUI==='1' })); return;
    }
    if(req.method==='GET'&&url.pathname==='/api/celestial/journal'){res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify(latestJournal?.id===url.searchParams.get('id')?latestJournal.events:[]));return;}
    if (req.method === 'POST' && url.pathname === '/api/run') {
      const askUtc=new Date().toISOString();
      const body = await readJsonBody(req);
      if (!['astronomy', 'orbital', 'galaxy','celestial'].includes(body.demo)) throw new Error('Choose a valid demo.');
      if(body.demo==='celestial'&&nativeMars.inPlaceActive())throw Error('Hand off the active in-place Mars mission before starting another experiment.');
      if (typeof body.prompt !== 'string' || body.prompt.length > 4000) throw new Error('Prompt must contain at most 4,000 characters.');
      if(body.demo==='celestial'&&body.timeMode!==undefined){if(!['live','simulation'].includes(body.timeMode))throw Error('Invalid clock mode.');if(body.timeMode==='live')body.utc=computerClock().utc;}
      if (body.demo === 'astronomy' && ![...OBSERVATION_IDS,'survey'].includes(body.dataset)) throw new Error('Choose an observation kind.');
      if (body.demo === 'astronomy') assertSampleIndex(body.sample);
      if(body.demo==='astronomy'&&body.dataset==='survey'){assertSurpriseSeed(body.seed);if(body.surveyTarget!==undefined)surveyTargetSeed(body.seed,body.surveyTarget);if(body.sample!==0)throw Error('Survey samples use a target index.');}
      if(body.demo==='astronomy'&&body.dataset==='surprise'){assertSurpriseSeed(body.seed);if((body.sample??0)!==0)throw Error('Random observations use a seed rather than a bank sample index.');}
      if (body.demo === 'orbital') planTransfer(body.initial, body.target);
      if (body.demo === 'galaxy') {validateImageSelection(body.imageIds);validateRegions(body.imageIds,body.regions);}
      if(body.demo==='celestial'){validateCelestialRequest(body);scenarioId(body);planQuestion(body.prompt);}
      if(body.demo==='celestial'&&scenarioId(body)==='star_cluster'&&!ownsSky())throw Error('Hyades requires the native renderer owned by this host.');
      const marsMission=body.demo==='celestial'&&!scenarioId(body)&&isMarsMissionPrompt(body.prompt);
      const explainOnly=body.demo==='celestial'&&!scenarioId(body)&&!marsMission&&isExplainQuestion(body.prompt);
      const preserveSky=explainOnly||marsMission;
      let editSession=null;
      if(body.scenarioToken!==undefined){
       if(body.demo!=='celestial'||typeof body.scenarioToken!=='string'||body.scenario!==undefined||![scenarioSession?.token,studySession?.token].includes(body.scenarioToken))throw Error('This scenario is no longer active. Run or select the scenario again; no sky changes were applied.');
       const session=body.scenarioToken===scenarioSession?.token?scenarioSession:studySession;
       if(Date.now()>session.expiresAt||session.plan&&scenarioDigest(session.plan)!==session.digest)throw Error('This scenario session expired or changed. Reset or run it again.');
       if(!preserveSky)sceneEditRequests(body.prompt);editSession=session;
      }

      if(body.demo==='astronomy'&&body.dataset==='survey'&&body.progressId!==undefined&&(!/^[0-9a-f-]{36}$/i.test(body.progressId)||typeof body.progressId!=='string'))throw Error('Invalid survey progress ID.');
      if (running) { res.writeHead(429, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'Another investigation is running. Try again after it finishes.' })); return; }
      const journal=body.demo==='celestial'&&typeof body.journalId==='string'&&/^[a-f0-9-]{36}$/i.test(body.journalId)?{id:body.journalId,events:[],seq:0}:null;
      const kind=journal?scenarioId(body):null;
      const recordStep=(tool,status)=>{if(!journal||!toolStep(tool,status,kind))return;journal.events.push({seq:++journal.seq,tool,status,kind});if(journal.events.length>32)journal.events.shift();};
      if(journal)latestJournal=journal;
      const marsRunController=marsMission?new AbortController():null;
      const disconnected=()=>{if(!res.writableEnded){abandonedCelestialRun=true;marsRunController?.abort();}};
      if(body.demo==='celestial')res.once('close',disconnected);
      running=true;try{await scenarioSession?.futurePlayback?.pause();await scenarioSession?.satellitePlayback?.pause();}catch(e){running=false;abandonedCelestialRun=false;res.removeListener('close',disconnected);throw e;}
      running = true;previewDuringRun=body.demo==='celestial'&&(scenarioId(body)==='reveal'||!scenarioId(body)&&!studyKind(body.prompt));
      const progress=body.demo==='astronomy'&&body.dataset==='survey'&&body.surveyTarget===undefined?{id:body.progressId||randomUUID(),total:SURVEY_SIZE,screened:0,sampleCount:0,phase:'waiting'}:null;
      if(progress)surveyProgress=progress;
      const onSurveyProgress=(screened,detail)=>{if(progress&&surveyProgress===progress&&!['complete','failed'].includes(progress.phase))Object.assign(progress,detail,{screened});};
      let investigation;
      try {
        let clusterStart;
        if(body.demo==='celestial'&&scenarioId(body)==='star_cluster'&&!scenarioSession){
          if(viewTask)throw Error('Wait for the current sky operation before starting the Hyades.');
          const n=stellariumAdapter();clusterStart={status:await n.status(),view:await n.view(),horizontal:await n.horizontalView(),properties:await n.properties(),selection:await n.selected()};
        }
        if(!explainOnly){marsMissionSession=null;await nativeMars.close();}
        if(viewTask)await viewTask;
        if(!editSession&&!preserveSky)studySession=null;
        if(scenarioSession&&!editSession&&!preserveSky){
          await restoreSession(scenarioSession,stellariumAdapter());
          scenarioSession=null;
        }
        if(!preserveSky)manualCamera.resetCamera();
        const sceneContext=editSession?{
          id:editSession.plan?.id||editSession.id,
          title:editSession.plan?.title||editSession.title,
          hasPlayback:Boolean(editSession.plan)
        }:null;
        investigation=await runInvestigation(body,{
          ...(marsMission?{marsAskUtc:askUtc}:{}),
          ...(clusterStart?{native:Object.assign(stellariumAdapter(),{clusterStart})}:{}),model,onSurveyProgress,sceneContext,...(journal?{onJournalAction:recordStep,onToolEvent:e=>recordStep(e.tool,e.status)}:{}),signal:marsRunController?.signal,
          onPreviewChange:visible=>{previewDuringRun=visible===true;},
          onSceneChange:change=>{
            if(!editSession)return;
            const before=editSession.edits.get(change.id)?.before??
              (editSession.plan&&Object.hasOwn(editSession.plan.original.properties,change.id)?editSession.plan.original.properties[change.id]:change.before);
            editSession.edits.set(change.id,{...change,before});
          }
        });
        if(investigation.result?.study){
          studySession={token:randomUUID(),id:investigation.result.study.kind,title:investigation.result.answer?.title||'STEM investigation',edits:new Map(),expiresAt:Date.now()+3600000};
          investigation.result.continuationToken=studySession.token;
        }
        if(investigation.result?.scenarioPlan){
          const plan=investigation.result.scenarioPlan;
          scenarioSession={token:randomUUID(),plan,digest:scenarioDigest(plan),edits:new Map(),expiresAt:Date.now()+3600000};
          if(plan.futureSky)scenarioSession.futurePlayback=createFuturePlayback(plan,stellariumAdapter());
          if(plan.id==='star_cluster'){
            const n=stellariumAdapter();let up;try{up=await stageCluster(plan,n);}catch(e){await restoreSession(scenarioSession,n);scenarioSession=null;throw e;}
            scenarioSession.futurePlayback=withClusterIntro(scenarioSession.futurePlayback,(s,phase)=>clusterIntro(plan,n,s,phase,up));
          }
          if(plan.sunriseYear)scenarioSession.futurePlayback=createSunrisePlayback(plan,stellariumAdapter());
          if(plan.id==='satellite'&&plan.scenes.length>1)scenarioSession.satellitePlayback=createSatellitePlayback(plan,stellariumAdapter(),{restart:()=>applyScenarioScene(plan,0,stellariumAdapter(),AbortSignal.timeout(15000))});
          investigation.result.scenario.playbackId=scenarioSession.token;
        }
        if(body.demo==='celestial'){
          if(!preserveSky){
            const live=investigation.result.mission==='reset-view'||!editSession&&body.timeMode==='live'&&!investigation.result.scenario&&!investigation.result.study&&!investigation.events.some(e=>e.tool==='set_time'&&e.status==='ok');
            if(live)await stellariumAdapter().computerTime();
            clockMode=live?'live':'simulation';
          }
          investigation.result.displayClock={mode:clockMode,measuredUtc:investigation.result.context.utc};
        }
      } catch(error){
        if(progress)progress.phase='failed';
        if(!editSession&&!preserveSky&&body.demo==='celestial'&&body.timeMode==='live'){
          try{await stellariumAdapter().computerTime();clockMode='live';}
          catch{clockMode='simulation';error.message+=' Live clock could not be resumed; reconnect and enable Live computer clock.';}
        }
        throw error;
      }
      finally { running = false;previewDuringRun=false;abandonedCelestialRun=false;res.removeListener('close',disconnected); }
      if(progress)progress.phase='complete';
      if(res.destroyed)return;
      if(marsMission&&investigation.result?.mission==='mars-transfer'){
        marsMissionSession={id:randomUUID(),route:investigation.result.route,expiresAt:Date.now()+3600000};
        investigation.result.nativeMissionId=marsMissionSession.id;
      }
      res.setHeader('Content-Type', 'application/json');
      if(journal)investigation.journal=journal.events;
      res.end(JSON.stringify(investigation)); return;
    }
    const file = files[url.pathname];
    if (req.method !== 'GET' || !file) { res.writeHead(404); res.end('Not found'); return; }
    const content = await readFile(new URL(`./public/${file[0]}`, import.meta.url));
    res.setHeader('Content-Type', `${file[1]}; charset=utf-8`); res.end(content);
  } catch (error) { if(res.destroyed||res.writableEnded)return;res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: error.message,...(error.partialEffects?{partialEffects:error.partialEffects}:{}),...(error.localUsage?{localUsage:error.localUsage}:{}) })); }
});
if (process.argv[1] === fileURLToPath(import.meta.url)) server.listen(port, '127.0.0.1', () => console.log(`Local science lab: http://localhost:${port}`));
server.on('close',()=>{gravityJobs.close();stopOwnedStellarium();void nativeMars.dispose();});
