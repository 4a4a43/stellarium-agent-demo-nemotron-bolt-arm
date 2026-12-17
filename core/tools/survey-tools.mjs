import {screenSurvey,SURVEY_SIZE} from '../astronomy/survey.mjs';
export function createSurveyTools(request,{signal,onProgress}={}){
  const state={complete:false,result:null};let stage=0;
  const steps=[['inspect_survey','Inspect the selected reproducible 15,000-star synthetic survey.'],['screen_survey','Screen ALL 15,000 curves with the dip-event heuristic and select contrasting leads. Not validated classifications.'],['validate_survey','Verify coverage and distinct shortlist identities.'],['create_report','Publish the survey shortlist after coverage validation.']];
  return {mode:'astronomy-survey',state,get definitions(){return steps.slice(stage,stage+1).map(([name,description])=>({type:'function',function:{name,description,parameters:{type:'object',properties:{},additionalProperties:false}}}));},async execute(name,args={}){
    if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length)throw Error('Survey tools take no arguments. Selected seed is authoritative.');
    if(name!==steps[stage]?.[0])throw Error('Follow the currently available survey tool.');
    let output;
    if(stage===0)output={synthetic:true,stars:SURVEY_SIZE,seed:request.seed,method:'Fast event triage, then individual full period searches; contrasting teaching shortlist.'};
    if(stage===1){state.result=await screenSurvey(request.seed,{signal,onProgress});const r=state.result;output={screened:r.screened,sampleCount:r.sampleCount,counts:r.counts,sha256:r.sha256,leads:r.targets.map(t=>({id:t.id,...t.triage})),notice:r.notice};onProgress?.(r.screened,{total:SURVEY_SIZE,sampleCount:r.sampleCount,phase:'validating'});}
    if(stage===2){const r=state.result;if(r.screened!==SURVEY_SIZE||new Set(r.targets.map(t=>t.index)).size!==r.targets.length||r.targets.some(t=>!t.manifest.sha256))throw Error('Survey coverage or target identity validation failed.');output={validated:true,screened:r.screened,shortlisted:r.targets.length};r.validated=true;}
    if(stage===3){state.complete=true;output={complete:true,validated:true};}
    const detail=stage===0?'Loaded the reproducible 15,000-star synthetic survey. Analysis receives observed flux and time, not injected scenario labels.':stage===1?`Screened ${state.result.screened.toLocaleString()} curves (${state.result.sampleCount.toLocaleString()} flux measurements). Refined ${state.result.refined} leads with full searches; selected ${state.result.targets.length} contrasting follow-ups.`:stage===2?'Verified that every curve was screened and each follow-up refers to distinct, reproducible observations.':'Published provisional leads. Run individual analyses to reveal their scientific reports.';
    stage++;return {output,trace:[steps[stage-1][0].replaceAll('_',' '),detail]};
  }};
}
