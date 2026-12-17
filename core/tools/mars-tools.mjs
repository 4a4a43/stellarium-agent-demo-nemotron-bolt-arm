import {createHash} from 'node:crypto';
import {searchMarsTransfer,verifyMarsMission} from '../astronomy/mars-transfer.mjs';
import {assertMarsMissionPrompt,marsLaunchAnchor} from '../../datasets/mars/scenario.mjs';
import {objectSchema,validateArguments} from '../stellarium-agent/control-schema.mjs';

const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function createMarsTools(request,{signal,now=()=>new Date().toISOString()}={}){
 assertMarsMissionPrompt(request.prompt);
 const askUtc=now(),anchorUtc=marsLaunchAnchor(request.marsLaunchDate,askUtc),state={complete:false,result:null};let phase=0,draft=null,validation=null,searchedHash='';
 const steps=[['read_mars_brief','Read the fixed Earth-to-Mars search, earliest-launch anchor and scientific limits.'],['search_mars_routes','Search bounded departures and flight durations using bundled geometric planetary states.'],['validate_mars_route','Independently repropagate the selected route and verify all playback states and scores.'],['create_report','Publish only the validated, unchanged route with tool-authored explanations and source attribution.']];
 const definitions=steps.map(([name,description])=>({type:'function',function:{name,description,parameters:objectSchema({})}}));
 return {state,mode:'celestial-mars',get definitions(){return state.complete?[]:[definitions[phase]];},async execute(name,args={}){
  signal?.throwIfAborted();if(state.complete||name!==definitions[phase]?.function.name)throw Error('Follow the currently exposed Mars mission tool.');
  validateArguments(args,definitions[phase].function.parameters);let output,detail;
  if(phase===0){output={anchorUtc,departureWindow:'Next three years',flightDays:[150,330],criterion:'First eligible UTC day with a validated intercept; minimize combined excess speed on that day. Daily departures and integer flight days.',limits:'Sun-only educational coast; no landing, capture, ascent, multi-revolution transfers or fuel-mass claim. All dates, data, equations and rendering are local. Native sky is preserved.',next:steps[1][0]};detail='Read the chosen earliest departure and fixed mission constraints.';}
  else if(phase===1){draft=await searchMarsTransfer(askUtc,{signal,earliestDate:request.marsLaunchDate});searchedHash=digest(draft);validation=null;output={departureUtc:draft.departureUtc,arrivalUtc:draft.arrivalUtc,days:draft.days,scoreKmS:draft.scoreKmS,c3Km2S2:draft.c3Km2S2,counts:draft.counts,boundaryWinner:draft.boundaryWinner,selection:draft.selection,next:steps[2][0]};detail=`Compared ${draft.counts.attempted.toLocaleString()} branches; ${draft.counts.solved.toLocaleString()} prograde candidates. Selected ${draft.days} days; independent publication checks follow.`;}
  else if(phase===2){if(digest(draft)!==searchedHash)throw Error('Search evidence changed. Start a new mission.');validation=verifyMarsMission(draft);output={...validation,next:steps[3][0],scope:'Numerical consistency within an educational Sun-only model, not real mission accuracy.'};detail='Repropagated the selected route; verified endpoint, convergence, conservation, relative speeds and all playback positions.';}
  else{
   if(!validation||digest(draft)!==searchedHash)throw Error('The mission is not validated or its evidence changed.');validation=verifyMarsMission(draft);draft.validation=validation;
   const sources=[{title:'NASA/JPL · Calculating Mars launch windows',url:'https://www.jpl.nasa.gov/edu/resources/lesson-plan/lets-go-to-mars-calculating-launch-windows/',reviewedOn:'2026-11-02'},{title:'NASA/JPL · Horizons geometric ephemerides',url:'https://ssd.jpl.nasa.gov/horizons/manual.html',reviewedOn:'2026-11-02'}];
   state.result={kind:'celestial',mission:'mars-transfer',readOnly:true,route:draft,context:{utc:anchorUtc,observer:{name:'Sun-centered mission simulation'},site:'mission'},targets:[],changes:[],catalogRecords:[],validation:{valid:true,...validation},answer:{title:'Next Stop: Mars',paragraphs:[`We could leave Earth on ${draft.departureUtc.slice(0,10)} UTC in this model, about ${(draft.waitSeconds/3600).toFixed(1)} hours after Ask. After ${draft.days} days we would meet Mars on ${draft.arrivalUtc.slice(0,10)} UTC.`,
    `Why that day? Starting ${draft.bounds.firstDepartureUtc.slice(0,10)} UTC, we tested one departure per day in order, with flights lasting 150 through 330 whole days. This was the first day with a checked intercept. Among valid sampled flights that day, this one had the lowest combined departure and arrival excess speed (${draft.scoreKmS.toFixed(2)} km/s).`,
    `We aimed ahead because Mars moved during the flight: the spacecraft had to reach the same place at the same time. Waiting for a different alignment could lower the speed needed. We chose the earliest sampled departure, not the least-energy date. This speed score is not a fuel limit. A Sun-only coast does not establish that a rocket could launch, enter Mars orbit, or land.`],sources},notice:draft.notice};
   state.complete=true;output={complete:true,validated:true};detail='Published the independently validated local mission. The native sky was not changed.';
  }
  phase++;return {output,trace:[steps[phase-1][0].replaceAll('_',' '),detail]};
 }};
}
