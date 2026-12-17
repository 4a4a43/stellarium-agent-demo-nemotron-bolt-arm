import {createHash} from 'node:crypto';
import {generateSurprise,assertSurpriseSeed} from '../../datasets/astronomy/surprise.mjs';
import {inspectObservations,median} from './observations.mjs';
import {loadObservations} from './datasets.mjs';
import {detectTransit} from './transits.mjs';

export const SURVEY_SIZE=15000, SURVEY_VERSION='survey-triage-3';
export function surveyTargetSeed(seed,index){
  assertSurpriseSeed(seed);
  if(!Number.isInteger(index)||index<0||index>=SURVEY_SIZE)throw Error('Survey target index must be 0–14999.');
  return (seed+Math.imul(index+1,2654435761))>>>0;
}
export function loadSurveyTarget(seed,index){return loadObservations('surprise',0,surveyTargetSeed(seed,index));}
// A cheap event-based screen, NOT the full periodic box search or a classifier.
// Only measured flux and elapsed time enter this function; no injected labels.
export function triageCurve(points){
  const q=inspectObservations(points),threshold=Math.max(4*q.noiseSigma,.003),events=[];
  let group=[];
  const flush=()=>{if(group.length>=3)events.push({time:median(group.map(p=>p[0])),depth:q.medianFlux-median(group.map(p=>p[1]))});group=[];};
  for(const p of points){if(q.medianFlux-p[1]>threshold){if(group.length&&p[0]-group.at(-1)[0]>q.cadenceDays*2.1)flush();group.push(p);}else flush();}flush();
  const depth=median(events.map(e=>e.depth));
  const depthScatter=depth>0?Math.sqrt(events.reduce((sum,e)=>sum+(e.depth-depth)**2,0)/events.length)/depth:0;
  const intervals=events.slice(1).map((e,i)=>e.time-events[i].time),gap=median(intervals),timingScatter=gap>0?Math.sqrt(intervals.reduce((sum,g)=>sum+(g-gap)**2,0)/intervals.length)/gap:0;
  const score=events.length?depth/Math.max(q.noiseSigma,1e-12)*Math.sqrt(events.length)/(1+10*depthScatter+10*timingScatter):0;
  // Six-cadence excursions expose quiet-looking controls without inventing dips.
  // Many windows are scanned: this is NOT a significance or false-alarm measure.
  let sum=0,weakDipScore=0;
  for(let i=0;i<points.length;i++){sum+=q.medianFlux-points[i][1];if(i>=6)sum-=q.medianFlux-points[i-6][1];if(i>=5)weakDipScore=Math.max(weakDipScore,sum/(Math.max(q.noiseSigma,1e-12)*Math.sqrt(6)));}
  const bucket=events.length===0?'near-noise evidence':events.length<3?'limited-event evidence':depth>.025||depthScatter>.3?'deep-dip lookalike':'repeating-dip lead';
  return {bucket,score,weakDipScore,eventCount:events.length,depthFraction:depth/q.medianFlux,depthScatter,timingScatter,spanDays:q.spanDays,samples:q.samples};
}
export async function screenSurvey(seed,{signal,onProgress}={}){
  assertSurpriseSeed(seed);const started=performance.now(),hash=createHash('sha256'),counts={},best=new Map();let sampleCount=0;
  hash.update(SURVEY_VERSION+':'+seed+':');
  onProgress?.(0,{total:SURVEY_SIZE,sampleCount:0,phase:'screening'});
  for(let index=0;index<SURVEY_SIZE;index++){
    signal?.throwIfAborted();const points=generateSurprise(surveyTargetSeed(seed,index)),evidence=triageCurve(points);
    hash.update(JSON.stringify(points));sampleCount+=points.length;counts[evidence.bucket]=(counts[evidence.bucket]||0)+1;
    // Retain a contrasting teaching shortlist; it is deliberately not top-three ranking.
    // Quiet-looking controls have modest observed excursions but no grouped dips.
    const subtle=evidence.bucket==='near-noise evidence'&&evidence.spanDays>=18&&evidence.weakDipScore>=2&&evidence.weakDipScore<=4.5;
    if(evidence.eventCount>0||subtle){const pool=best.get(evidence.bucket)||[];pool.push({index,id:`S-${String(index+1).padStart(4,'0')}`,triage:evidence});pool.sort(subtle?(a,b)=>Math.abs(a.triage.weakDipScore-3)-Math.abs(b.triage.weakDipScore-3):(a,b)=>b.triage.score-a.triage.score);best.set(evidence.bucket,pool.slice(0,12));}
    if(index%50===49){onProgress?.(index+1,{total:SURVEY_SIZE,sampleCount,phase:'screening'});await new Promise(resolve=>setImmediate(resolve));}
  }
  onProgress?.(SURVEY_SIZE,{total:SURVEY_SIZE,sampleCount,phase:'refining'});
  const targets=[];let refined=0;
  const third=seed%2===0?['near-noise evidence','no convincing transit']:['limited-event evidence','inconclusive'];
  for(const [key,wanted] of [['repeating-dip lead','transit candidate'],['deep-dip lookalike','likely eclipsing binary'],third]){
    const pool=best.get(key)||[];let chosen=pool[0];
    for(const target of pool){signal?.throwIfAborted();const outcome=detectTransit(generateSurprise(surveyTargetSeed(seed,target.index))).outcome;refined++;await new Promise(resolve=>setImmediate(resolve));if(outcome===wanted){chosen=target;break;}}
    if(chosen)targets.push({...chosen,...loadSurveyTarget(seed,chosen.index)});
  }
  return {kind:'synthetic-survey',version:SURVEY_VERSION,seed,screened:SURVEY_SIZE,sampleCount,sha256:hash.digest('hex'),counts,refined,targets,elapsedMs:performance.now()-started,notice:'All 15,000 synthetic curves receive fast dip-event triage. Full period searches on up to 12 leads per group help choose contrasting follow-ups; the third slot varies between limited-event and subtle near-noise evidence. This is not a top-three ranking or an unbiased population survey. Final reports remain hidden until individual analysis. Near-noise fluctuations may be ordinary stellar measurements; no convincing transit does not rule out planets. Labels are provisional; a candidate is not a confirmed planet. Recovery completeness and false-alarm rates are not calibrated.'};
}
