import {stellariumAdapter} from '../stellarium-agent/adapter.mjs';
import {objectSchema,validateArguments} from '../stellarium-agent/control-schema.mjs';
import {explanations,lookupExplanations} from '../../datasets/stellarium-agent/explanations.mjs';

export function createExplanationTools(request,{native=stellariumAdapter(),signal,sceneContext}={}){
 const state={complete:false,result:null};let phase=0,context,selectedName='',matches=[],contextWarning;
 const steps=[['read_explanation_context','Read current native observer/time and selected object without changing the sky.'],['lookup_explanation','Find relevant bundled educational explanations; no internet access.'],['validate_explanation','Verify local source records and topic coverage; this is not an independent scientific review.'],['create_report','Publish the sourced bundled explanation or explicit coverage limit. No generated scientific claims.']];
 const definitions=steps.map(([name,description])=>({type:'function',function:{name,description,parameters:objectSchema({})}}));
 async function execute(name,args={}){
  signal?.throwIfAborted();const definition=definitions[phase];
  if(state.complete||name!==definition?.function.name)throw Error('Follow the currently exposed explanation tool.');
  validateArguments(args,definition.function.parameters);let output;
  if(phase===0){
   try{
    const status=await native.status(signal);
    if(!Number.isFinite(status.time?.jday)||!status.location)throw Error('Missing native observing context.');
    context={utc:new Date((status.time.jday-2440587.5)*86400000).toISOString(),observer:{...status.location},site:'native',minAltitude:request.minAltitude};
   }catch(error){signal?.throwIfAborted();contextWarning='Live Stellarium context is unavailable. This answer uses bundled educational references only.';context={utc:null,observer:{name:'Context unavailable'},site:'unavailable'};}
   if(!contextWarning){try{const selected=await native.selected(signal);if(selected?.selected)selectedName=selected.info?.name||selected.name||'';}catch{signal?.throwIfAborted();contextWarning='The selected object could not be read. Name the object explicitly for a contextual question.';}}
   output={context,selectedObject:selectedName||null,contextWarning,next:steps[1][0],policy:'Read-only question. Do not move the camera or change time, observer, selection, settings or scenarios.'};
  }else if(phase===1){
   matches=lookupExplanations(request.prompt,selectedName);
   output={matches:matches.map(({id,title,paragraphs,sources})=>({id,title,paragraphs,sources})),coverage:explanations.length+' bundled teaching topics, not unrestricted astronomy Q&A.',next:steps[2][0]};
  }else if(phase===2){
   if(matches.some(e=>!explanations.includes(e)||!e.sources.length))throw Error('Explanation is not backed by the bundled library.');
   output={valid:true,scope:'Bundled source identity and supported topic lookup only',next:steps[3][0]};
  }else{
   const sources=[...new Map(matches.flatMap(e=>e.sources).map(s=>[s.url,s])).values()];
   state.result={kind:'celestial',mission:'ask-explain',outcome:matches.length?'bundled-explanation':'explanation-unavailable',question:{question:request.prompt},context,targets:[],changes:[],catalogRecords:[],selectedObject:selectedName||null,readOnly:true,...(sceneContext?{scenarioContinuation:{id:sceneContext.id,title:sceneContext.title}}:{}),answer:{title:matches.length===1?matches[0].title:matches.length?'Ask & Explain':'Let’s narrow the question',paragraphs:matches.length?matches.flatMap(e=>e.paragraphs):['I do not have a bundled explanation that reliably answers this question yet. Try planet colors and atmospheres, Moon phases and eclipses, seasons, orbits, stars, light-years, galaxies, or exoplanets.'],sources},contextWarning,explanation:{topics:matches.map(e=>e.id),topicTitles:matches.map(e=>e.title),source:'Bundled educational summaries',libraryTopics:explanations.length,coverage:'This answer covers: '+(matches.length?matches.map(e=>e.title).join('; '):'no matching topic')+'. Other parts of a question may require additional references.',reviewStatus:'Independent scientific review pending'},validation:{valid:true,scope:'Bundled reference provenance and topic coverage; no new scientific measurement',independentScientificReview:false},notice:'Answered entirely on this device using the local agent and bundled references. No online lookup. The sky was not changed.'};
   state.complete=true;output={complete:true};
  }
  phase++;return {output,trace:[name.replaceAll('_',' '),phase===4?'Published a bundled explanation or explicit coverage limit.':steps[phase-1][1]]};
 }
 return {state,mode:'celestial-explain',get definitions(){return state.complete?[]:[definitions[phase]];},execute};
}
