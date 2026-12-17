import {stellariumAdapter,TARGETS} from '../stellarium-agent/adapter.mjs';
import {validateCelestialRequest,targetMeasurement,assertObserver} from '../stellarium-agent/science.mjs';
import {planQuestion,researchResult} from '../stellarium-agent/questions.mjs';
const define=(name,description)=>({type:'function',function:{name,description,parameters:{type:'object',properties:{},additionalProperties:false}}});
export function createCelestialTools(request,{native=stellariumAdapter(),signal}={}){
  const context=validateCelestialRequest(request),question=planQuestion(request.prompt),state={result:null,complete:false,validated:false},completed=new Set();
  const definitions=[define('set_observer','First: set the selected Earth observer and UTC time in real local Stellarium, freeze time, and read back the context.'),define('survey_sky','After set_observer: obtain numerical geometric coordinates from installed Stellarium for the curated targets and Sun.'),define('rank_targets','After survey_sky: answer a supported named-object question from catalog evidence, or select a three-target observing shortlist. Unsupported questions receive explicit scope guidance.'),define('navigate_target','After rank_targets: center the first requested object, even below the horizon, or first ranked target. Skip navigation for unsupported questions or empty shortlists.'),define('validate_celestial_evidence','After navigation: check fresh native time/location and independently recompute the target ranking.'),define('create_report','After validation: publish numerical evidence and clear limits. Completes the investigation, including daylight/no-target outcomes.')];
  async function execute(name,args={}){
    if(!definitions.some(d=>d.function.name===name)||!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length)throw Error('Use an approved celestial tool with empty arguments; controls supply the inputs.');
    if(state.complete)throw Error('Investigation already complete.');signal?.throwIfAborted();let output,detail;
    if(name==='set_observer'){
      completed.clear();
      state.validated=false;state.result=null;state.survey=null;state.ranking=null;state.navigated=false;state.configured=false;
      await native.location(context.observer,signal);await native.time(context.julianDay,signal);state.native=await native.status(signal);assertObserver(context,state.native);
      // Acknowledging a time command can precede the renderer's ephemeris
      // refresh. Check against independent sidereal time before measuring.
      for(let attempt=0;;attempt++){try{targetMeasurement('Sun',await native.info('Sun',signal),context);break;}catch(e){if(attempt>=19)throw e;await new Promise(resolve=>setTimeout(resolve,150));signal?.throwIfAborted();}}
      state.configured=true;
      output={context,question};detail=`Configured ${context.observer.name} at ${context.utc}; simulation time frozen.`;
    }else if(name==='survey_sky'){
      if(!state.configured)throw Error('Call set_observer first.');state.validated=false;state.result=null;state.ranking=null;state.navigated=false;
      assertObserver(context,await native.status(signal));let values=[],previous=null;
      for(let pass=0;;pass++){
        values=[];for(const id of [...TARGETS,'Sun'])values.push(targetMeasurement(id,await native.info(id,signal),context));
        if(previous&&values.every((v,i)=>Math.abs(v.altitudeDeg-previous[i].altitudeDeg)<.005&&Math.abs(v.azimuthDeg-previous[i].azimuthDeg)<.005))break;
        if(pass>=19)throw Error('Native ephemerides did not stabilize. Bring the Stellarium window into view and retry.');
        previous=values;await new Promise(resolve=>setTimeout(resolve,200));signal?.throwIfAborted();
      }
      assertObserver(context,await native.status(signal));state.survey=values;output={measurements:values};detail=`Read ${TARGETS.length} targets and the Sun from actual local Stellarium.`;
    }else if(name==='rank_targets'){
      if(!state.survey)throw Error('Call survey_sky first.');state.validated=false;state.result=null;state.navigated=false;
      if(state.ranking)throw Error('Ranking already completed for these fixed inputs. An empty target list is a final scientific result. Call navigate_target, then validate_celestial_evidence and create_report.');
      state.ranking=researchResult(question,state.survey,context);output={...state.ranking,rankingComplete:true,nextRequiredTool:'navigate_target',instruction:'Do not repeat this search. An empty list is a valid final outcome. Continue through navigation (which skips empty lists), validation, and create_report.'};detail=output.targets.length?question.kind==='objects'?`Answered the question about ${question.ids.join(', ')} using native catalog evidence.`:`Ranked ${output.targets.length} targets by geometric altitude.`:'No target recommendation: '+output.outcome+'.';
    }else if(name==='navigate_target'){
      if(!state.ranking)throw Error('Call rank_targets first.');state.validated=false;state.result=null;
      const target=state.ranking.targets[0];if(target)await native.focus(target.id,target.id==='M31'?8:['Moon','Saturn','Jupiter'].includes(target.id)?2:25,signal);state.navigated=true;output={target:target?.id||null};detail=target?`Centered the real Stellarium view on ${target.id}.`:'Navigation skipped because no target qualified.';
    }else if(name==='validate_celestial_evidence'){
      if(!state.navigated)throw Error('Call navigate_target after ranking, including when no targets qualify.');
      const current=await native.status(signal);assertObserver(context,current);
      for(const old of state.survey){const fresh=targetMeasurement(old.id,await native.info(old.id,signal),context);if(Math.abs(fresh.altitudeDeg-old.altitudeDeg)>.02||Math.abs(fresh.azimuthDeg-old.azimuthDeg)>.02||['name','type','spectralClass'].some(k=>fresh[k]!==old[k])||['magnitude','distanceLy','distanceKm'].some(k=>fresh[k]!==old[k]&&(fresh[k]===null||old[k]===null||Math.abs(fresh[k]-old[k])>1e-6*Math.max(1,Math.abs(old[k])))))throw Error(`Native coordinates changed while measuring ${old.id}. Set observer and survey again.`);}
      const expected=researchResult(question,state.survey,context);
      if(JSON.stringify(expected)!==JSON.stringify(state.ranking))throw Error('Ranking is inconsistent with the measured coordinates.');
      state.validated=true;state.native=current;output={valid:true,scope:'Input/readback consistency and deterministic ranking; not real-world observation conditions.'};detail=output.scope;
    }else{
      if(!state.validated)throw Error('Validate celestial evidence before publishing.');assertObserver(context,await native.status(signal));
      state.result={kind:'celestial',mission:'night-sky',context,...state.ranking,measurements:state.survey,engine:{name:'Stellarium',version:'26.3',mode:'Actual local process'},validation:{valid:true,independentScientificReview:false},notice:'Planetarium calculations, not new telescope observations. Geometric altitude excludes refraction. Ranked targets are not guaranteed observable through weather, local obstructions, light pollution or equipment. The curated list is not a survey of the whole sky.'};
      state.complete=true;output={complete:true,validated:true};detail='Published the reproducible observing context, coordinates and target ranking.';
    }
    completed.add(name);return {output,trace:[name.replaceAll('_',' '),detail]};
  }return {state,get definitions(){return definitions.filter(d=>!completed.has(d.function.name));},execute};
}
