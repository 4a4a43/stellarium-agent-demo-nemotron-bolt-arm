import {computerClock} from '../stellarium-agent/clock.mjs';
import {setTimeout as delay} from 'node:timers/promises';
import {REVEAL_TIMING} from '../stellarium-agent/reveal-transition.mjs';
import {revealFutureSky} from '../stellarium-agent/future-sky.mjs';
import {sunriseSpan} from '../stellarium-agent/sunrise-year.mjs';
import {scenarioId,scenarios} from '../../datasets/stellarium-agent/scenarios.mjs';
import {stellariumAdapter} from '../stellarium-agent/adapter.mjs';
import {validateCelestialRequest,assertObserver} from '../stellarium-agent/science.mjs';
import {buildScenario,applyScenarioScene,validateScenarioScene,scenarioDigest,restoreScenario} from '../stellarium-agent/scenarios.mjs';
import {objectSchema,validateArguments} from '../stellarium-agent/control-schema.mjs';
export function createScenarioTools(request,{native=stellariumAdapter(),signal,onJournalAction,onPreviewChange=()=>{}}={}){
 const id=scenarioId(request),context=validateCelestialRequest(['star_cluster','future-sky','sunrise-year'].includes(id)?{...request,utc:computerClock().utc}:request);if(!id)throw Error('Choose an installed scenario.');
 if(id==='sunrise-year'){
  const captured=new Date(context.utc);
  context.sunriseDate=[captured.getFullYear(),String(captured.getMonth()+1).padStart(2,'0'),String(captured.getDate()).padStart(2,'0')].join('-');
  sunriseSpan(context.sunriseDate,context.observer.latitude);
 }
 const state={complete:false,validated:false,result:null};let phase=0,plan=null,digest=null,view=null,activeIndex=0;
 const names=['read_state','run_scenario','validate_scenario','create_report'];
 const definitions=names.map(name=>({type:'function',function:{name,description:({read_state:'Establish the selected Earth observer and UTC; read this fixed offline scenario.',run_scenario:'Execute the selected bounded scientific scenario, collect native evidence and configure its scenes. The reveal plays its three steps automatically. No arbitrary scripts, files or settings arguments.',validate_scenario:'Recheck native scene, fixed observing context, deterministic measurements and plan integrity.',create_report:'Publish the validated scenario with scene controls and scientific limitations. Expose the validated current scene and replay controls.'})[name],parameters:objectSchema({})}}));
 async function execute(name,args={}){
  const definition=definitions.find(d=>d.function.name===name);if(!definition||name!==names[phase]||state.complete)throw Error('Follow the current scenario step: '+names[phase]);validateArguments(args,definition.function.parameters);signal?.throwIfAborted();let output,detail;
  try{
   if(name==='read_state'){
    if(['star_cluster','sunrise-year'].includes(id))await native.status(signal);
    else{await native.location(context.observer,signal);await native.time(context.julianDay,signal);assertObserver(context,await native.status(signal));}
    output={scenario:id,...scenarios[id],context,next:'run_scenario'};detail=id==='sunrise-year'?'Read the starting sky without changing it; captured the computer date and selected Earth site.':'Established the initial Earth site and frozen UTC for '+scenarios[id].title+'.';
   }
   else if(name==='run_scenario'){plan=await buildScenario(id,context,native,signal);if(plan.futureSky)plan.futureSky.restoreLive=request.timeMode!=='simulation';if(id==='sunrise-year')plan.sunriseYear.restoreLive=request.timeMode!=='simulation';digest=scenarioDigest(plan);if(id==='reveal'){
      for(let index=0;index<plan.scenes.length;index++){
        const step=['reveal_air','reveal_grid','reveal_ground'][index];onJournalAction?.(step,'started');
        view=await applyScenarioScene(plan,index,native,signal);activeIndex=index;onJournalAction?.(step,'ok');
        // Native display flags settle before their visual fades finish. Hold the final grid too.
        await delay(index===0?REVEAL_TIMING.atmosphereHoldMs:REVEAL_TIMING.settleMs,undefined,{signal});
      }
    }else{
      if(id==='future-sky'){
        await restoreScenario(plan,native);signal?.throwIfAborted();
        onPreviewChange(true);
        await revealFutureSky(plan,native,signal);
      }
      view=await applyScenarioScene(plan,0,native,signal);
    }output={title:plan.title,sceneCount:plan.scenes.length,measurements:id==='sunrise-year'?[{name:'Native weekly sunrise crossings',value:{sampleCount:plan.sunriseYear.samples.length,minimumAzimuthDeg:plan.sunriseYear.minAzimuthDeg,maximumAzimuthDeg:plan.sunriseYear.maxAzimuthDeg}}]:plan.measurements,limitations:plan.limitations,next:'validate_scenario'};detail=id==='reveal'?'Revealed the sky in order: atmosphere off, orange galactic grid on above visible ground, then ground off with the grid retained.':id==='future-sky'?'Faded atmosphere and ground, then glided to the Big Dipper before the time journey.':'Collected local native evidence and prepared '+plan.scenes.length+' reproducible scenes.';}
   else if(name==='validate_scenario'){if(scenarioDigest(plan)!==digest)throw Error('Scenario evidence changed.');output=await validateScenarioScene(plan,activeIndex,native,signal);state.validated=true;detail='Verified the native scene, observer/time and bounded scenario evidence.';}
   else{
    if(!state.validated||scenarioDigest(plan)!==digest)throw Error('Scenario is not validated.');await validateScenarioScene(plan,activeIndex,native,signal);const props=await native.properties(signal);
    state.result={kind:'celestial',mission:'stem-scenario',outcome:'scenario-prepared',context,targets:[],catalogRecords:[],changes:[],discoveries:[],queries:[],focus:null,researchGoals:{properties:false,closeUp:false},renderState:{ground:props['LandscapeMgr.landscapeDisplayed'].value,atmosphere:props['LandscapeMgr.atmosphereDisplayed'].value,fog:props['LandscapeMgr.fogDisplayed'].value},scenario:{id,title:plan.title,frames:plan.scenes.map((s,index)=>({index,label:s.label,caption:s.caption})),measurements:plan.measurements,sources:plan.sources,explanations:plan.explanations,limitations:plan.limitations,plugins:plan.plugins,view,activeIndex,...(id==='satellite'&&plan.scenes.length>1?{satellitePlayback:{speed:1,autoPlay:true}}:{}),...(plan.futureSky?{futureSky:{...plan.futureSky,autoPlay:true}}:{}),...(plan.sunriseYear?{sunriseYear:{...plan.sunriseYear,autoPlay:true}}:{})},question:{question:request.prompt},answer:{title:plan.title,paragraphs:[id==='satellite'&&plan.scenes.length>1?'Watch the ISS move across a fixed sky at 1×: one simulated second per actual second. This replays the bundled June 2026 orbital snapshot, not today’s ISS location. Pause, resume or select a sampled pass instant; Reset returns to your starting sky.':id==='reveal'?'The three reveal steps have played in order in actual Stellarium. Use the scene buttons or Play to replay the reveal; Reset returns to the starting sky.':'The first scene is configured in actual Stellarium. Use the scene buttons or Play to compare the prepared views; Reset returns to the starting Earth site and time.',...plan.explanations,...plan.limitations],sources:[]},sunAltitudeDeg:null,validation:{valid:true,scope:'Native readback and bounded deterministic calculations',independentScientificReview:false},notice:'Offline native Stellarium simulation. Scene changes use labeled dates and observers. Optical framing, catalog estimates and historical reconstructions are not observations or guarantees of visibility.'};
    Object.defineProperty(state.result,'scenarioPlan',{value:plan,enumerable:false});state.complete=true;output={complete:true};detail='Published the verified scenario and its bounded scene controls.';
   }
   phase++;return {output,trace:[name.replaceAll('_',' '),detail]};
  }catch(error){state.validated=false;if(id==='future-sky')onPreviewChange(false);if(plan)await restoreScenario(plan,native).catch(()=>{});throw error;}
 }
 return {state,mode:'celestial-scenario',get definitions(){return definitions.filter(d=>d.function.name===names[phase]);},execute};
}
