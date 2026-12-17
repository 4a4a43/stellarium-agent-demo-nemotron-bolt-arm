import {CLOUD_PRICE_REFERENCE,estimateCloudCost,formatUsd} from './cloud-cost.js';
import {createTokenSession} from './token-session.js';

export function createLocalCost({prefix,scope,readyText,resetLabel='Reset sky'}){
 const $=suffix=>document.getElementById(prefix+'-cost-'+suffix);
 let metrics=null,state='ready';
 const session=$('session-count')?createTokenSession():null;
 const input=$('input-rate'),output=$('output-rate'),runs=$('runs');
 input.value=CLOUD_PRICE_REFERENCE.inputUsdPerMillion;output.value=CLOUD_PRICE_REFERENCE.outputUsdPerMillion;
 $('source').textContent=`Reference: ${CLOUD_PRICE_REFERENCE.model} standard API pricing, checked ${CLOUD_PRICE_REFERENCE.verifiedOn}. Source: ${CLOUD_PRICE_REFERENCE.sourceUrl}. Bundled snapshot; no online lookup.`;
 function render(){
  $('cloud').textContent='—';$('projection').textContent='—';
  $('projection-label').textContent=`AT ${runs.value||'—'} ${scope.toUpperCase()}S`;
  $('panel').dataset.state=state;if($('count'))$('count').textContent='—';
  if(session){
   const total=session.snapshot();$('session-count').textContent=(total.incomplete?'≥ ':'')+total.tokens.toLocaleString();
   $('session-note').textContent=total.incomplete?`Some usage is unavailable; this is a recorded minimum. ${resetLabel} starts a new session.`:`Cumulative input + output tokens since ${resetLabel}. Includes measured failed attempts; playback adds no tokens.`;
  }
  if(!metrics){
   $('status').textContent=state==='running'?'Measuring this local agent run…':state==='failed'?'Run incomplete. Complete local token counts are unavailable; no cloud estimate is shown.':readyText;
   $('tokens').textContent=state==='running'?'Waiting for measured token counts.':'No measured run available.';return;
  }
  try{
   if(![input,output,runs].every(el=>el.value!==''&&el.validity.valid))throw Error('Enter valid rates and a whole-number run count.');
   const estimate=estimateCloudCost(metrics,{inputUsdPerMillion:Number(input.value),outputUsdPerMillion:Number(output.value)},Number(runs.value));
   if(!estimate.available){$('status').textContent=estimate.reason;$('tokens').textContent='Token usage unavailable.';return;}
   $('cloud').textContent=formatUsd(estimate.estimatedCloudApiUsd);
   if($('count'))$('count').textContent=(estimate.inputTokens+estimate.outputTokens).toLocaleString();
   $('projection').textContent=formatUsd(estimate.projectedCloudApiUsd);
   const rateLabel=estimate.reference.model==='Custom rate scenario'?estimate.reference.model:estimate.reference.model+' rate scenario';
   $('status').textContent=`${state==='failed'?'Incomplete run · ':''}Estimated cloud API fees avoided for this ${scope} · ${rateLabel}.`;
   $('tokens').textContent=`${estimate.inputTokens.toLocaleString()} local input tokens + ${estimate.outputTokens.toLocaleString()} local output tokens across all agent turns. Calculation: (${estimate.inputTokens.toLocaleString()} × $${input.value} + ${estimate.outputTokens.toLocaleString()} × $${output.value}) ÷ 1,000,000. Projection assumes ${estimate.projectedRuns.toLocaleString()} identical runs.`;
  }catch(error){$('status').textContent=error.message;$('tokens').textContent='Correct the assumptions to calculate an estimate.';}
 }
 for(const field of [input,output,runs])field.addEventListener('input',render);
 render();return {
  reset(){metrics=null;state='ready';session?.reset();render();},
  start(){metrics=null;state='running';render();},
  fail(payload){session?.record(payload);metrics=payload?.planner?.promptUsed?payload.metrics:null;state='failed';render();},
  show(payload){session?.record(payload);metrics=payload.planner?.promptUsed?payload.metrics:null;state='measured';render();if(!metrics)$('status').textContent='Deterministic diagnostic: no measured local-model token use, so no cloud estimate is shown.';}
 };
}
