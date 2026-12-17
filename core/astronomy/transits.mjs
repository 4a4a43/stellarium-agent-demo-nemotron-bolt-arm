import { inspectObservations, observationHash } from './observations.mjs';
import { assertTransitResult } from './contracts.mjs';

export const SCIENCE_VERSION = 'transits-3';
export const SEARCH_PROFILE = Object.freeze({id:'box-grid-refined-v2',minPeriod:1.5,maxPeriod:8.1,coarseStep:.003,coarseTrials:2201,minDuration:.025,maxDuration:.6,threshold:8});
// IAU 2015 B3 nominal solar and terrestrial equatorial radii, in metres.
export const NOMINAL_SOLAR_RADIUS_M=695700000, NOMINAL_EARTH_RADIUS_M=6378100;
const mod = (x,p) => ((x%p)+p)%p;
const distance = (t,e,p) => mod(t-e+p/2,p)-p/2;

// Center before summing: flat flux at any normalization must have zero variance
// and zero dip score, rather than a detection from cancellation near unit flux.
function fluxVariance(points){const reference=points[0][1],mean=points.reduce((s,p)=>s+(p[1]-reference),0)/points.length;return points.reduce((s,p)=>s+((p[1]-reference)-mean)**2,0)/points.length;}

function gridFit(points,period,bins,durations) {
  const sums=new Float64Array(bins*2+1),counts=new Int32Array(bins*2+1),raw=new Float64Array(bins),nraw=new Int32Array(bins);
  const reference=points[0][1];let total=0;
  for (const [t,f] of points) { const b=Math.min(bins-1,Math.floor(mod(t,period)/period*bins)); raw[b]+=f-reference; nraw[b]++; total+=f-reference; }
  for(let b=0;b<bins*2;b++){sums[b+1]=sums[b]+raw[b%bins];counts[b+1]=counts[b]+nraw[b%bins];}
  let best={period,epoch:0,duration:.1,depth:0,baseline:reference+total/points.length,score:0};
  const widths=[...new Set(durations.map(d=>Math.max(1,Math.ceil(.025/period*bins),Math.min(Math.floor(.6/period*bins),Math.round(d/period*bins)))))];
  for(const width of widths)for(let start=0;start<bins;start++){
    const n=counts[start+width]-counts[start];
    if(n<3 || points.length-n<12)continue;
    const inside=(sums[start+width]-sums[start])/n,outside=(total-inside*n)/(points.length-n),depth=outside-inside;
    const score=depth>0?depth**2*n*(points.length-n)/points.length:0;
    if(score>best.score)best={period,epoch:mod((start+width/2)/bins*period,period),duration:Math.min(.6,Math.max(.025,width/bins*period)),depth,baseline:reference+outside,score};
  }
  return best;
}
function exactFit(points,period,epoch,duration) {
  const reference=points[0][1];let sumIn=0,sumOut=0,n=0;
  for(const [t,f] of points){if(Math.abs(distance(t,epoch,period))<duration/2){sumIn+=f-reference;n++;}else sumOut+=f-reference;}
  if(n<3 || points.length-n<12)return null;
  const outside=sumOut/(points.length-n),baseline=reference+outside,depth=outside-sumIn/n;
  return {period,epoch:mod(epoch,period),duration,depth,baseline,score:depth>0?depth**2*n*(points.length-n)/points.length:0};
}
function refine(points,seed) {
  let best=seed;
  for(const [range,step,bins] of [[.012,.0003,1024],[.001,.00005,2048]]){
    const center=best.period,ds=[.65,.8,1,1.2,1.4].map(f=>Math.max(.025,Math.min(.6,best.duration*f)));
    for(let p=Math.max(1.5,center-range);p<=Math.min(8.1,center+range)+1e-9;p+=step){const candidate=gridFit(points,Math.min(8.1,Math.max(1.5,p)),bins,ds);if(candidate.score>best.score)best=candidate;}
  }
  // Refine boundaries against original observations rather than binned flux.
  for(let pass=0;pass<2;pass++){
    const center={...best},eRange=center.period/(pass?4096:1024),dRange=center.duration*(pass?.06:.2);
    for(let e=-4;e<=4;e++)for(let d=-4;d<=4;d++){
      const fit=exactFit(points,center.period,center.epoch+e*eRange/4,Math.min(.6,Math.max(.025,center.duration+d*dRange/4)));
      if(fit && fit.score>best.score)best=fit;
    }
  }
  return exactFit(points,best.period,best.epoch,best.duration)||best;
}

export function searchTransits(points) {
  const quality=inspectObservations(points),start=points[0][0];
  // Shift the origin to keep precision and support absolute/negative supplied times.
  const local=points.map(([t,f])=>[t-start,f]),trials=[],spectrum=[];
  for(let k=0;k<2201;k++){
    const p=1.5+k*.003,c=gridFit(local,p,320,[.05,.08,.12,.18,.24,.36,.5,.6].filter(d=>d<p*.15));
    trials.push(c);if(k%8===0)spectrum.push([p,c.score]);
  }
  const seeds=[];
  for(const trial of [...trials].sort((a,b)=>b.score-a.score)){
    if(seeds.every(s=>Math.abs(s.period-trial.period)>.04)){seeds.push(trial);if(seeds.length===3)break;}
  }
  const refined=seeds.map(seed=>refine(local,seed)).sort((a,b)=>b.score-a.score),fit=refined[0];
  const variance=fluxVariance(local);
  const folded=local.map(([t,f])=>[distance(t,fit.epoch,fit.period),f]).sort((a,b)=>a[0]-b[0]);
  return {...fit,epoch:fit.epoch+start,snr:variance>0?Math.sqrt(fit.score/variance):0,folded,spectrum,quality,scienceVersion:SCIENCE_VERSION,searchProfile:{...SEARCH_PROFILE},observationSha256:observationHash(points),coarseBest:trials.reduce((a,b)=>a.score>b.score?a:b),alternatives:refined.slice(1).map(c=>({...c,epoch:c.epoch+start}))};
}

export function validateTransits(points,analysis) {
  const quality=inspectObservations(points);
  if(!analysis || analysis.scienceVersion!==SCIENCE_VERSION || analysis.observationSha256!==observationHash(points))throw new Error('Analysis does not match these observations and science version.');
  if(![analysis.period,analysis.epoch,analysis.duration,analysis.depth,analysis.baseline,analysis.score,analysis.snr].every(Number.isFinite)||analysis.period<1.5||analysis.period>8.1||analysis.duration<.025||analysis.duration>.6||analysis.duration>=analysis.period/2)throw new Error('Invalid transit fit.');
  const fit=exactFit(points,analysis.period,analysis.epoch,analysis.duration);
  const variance=fluxVariance(points);
  const expectedScore=variance>0?Math.sqrt(analysis.score/variance):0;
  if(!fit || Math.abs(fit.depth-analysis.depth)>1e-9 || Math.abs(fit.baseline-analysis.baseline)>1e-9 || Math.abs(fit.score-analysis.score)>1e-9 || Math.abs(expectedScore-analysis.snr)>1e-7)throw new Error('Transit fit is inconsistent with the observations.');
  const outsideCount=points.filter(([t])=>Math.abs(distance(t,analysis.epoch,analysis.period))>=analysis.duration/2).length;
  const sigma=Math.max(quality.noiseSigma,1e-12),events=[];
  const startCycle=Math.ceil((points[0][0]-analysis.epoch)/analysis.period),lastCycle=Math.floor((points.at(-1)[0]-analysis.epoch)/analysis.period);
  for(let cycle=startCycle;cycle<=lastCycle;cycle++){
    const center=analysis.epoch+cycle*analysis.period,samples=points.filter(p=>Math.abs(p[0]-center)<analysis.duration/2);
    if(samples.length<3)continue;
    const depth=analysis.baseline-samples.reduce((s,p)=>s+p[1],0)/samples.length;
    const error=sigma*Math.sqrt(1/samples.length+1/outsideCount);
    events.push({cycle,samples:samples.length,depth,error,supported:depth>Math.max(analysis.depth*.3,3*error)});
  }
  const supported=events.filter(e=>e.supported),secondary=points.filter(([t])=>Math.abs(distance(t,analysis.epoch+analysis.period/2,analysis.period))<analysis.duration/2);
  // Exclude both eclipse windows from the secondary reference: including the
  // secondary samples in their own baseline dilutes the depth and correlates errors.
  const reference=points.filter(([t])=>Math.abs(distance(t,analysis.epoch,analysis.period))>=analysis.duration/2&&Math.abs(distance(t,analysis.epoch+analysis.period/2,analysis.period))>=analysis.duration/2);
  const secondaryBaseline=reference.length?reference.reduce((s,p)=>s+p[1],0)/reference.length:analysis.baseline;
  const secondaryDepth=secondary.length&&reference.length?secondaryBaseline-secondary.reduce((s,p)=>s+p[1],0)/secondary.length:0;
  const secondaryError=sigma*Math.sqrt(1/Math.max(1,secondary.length)+1/Math.max(1,reference.length));
  const parity=[0,1].map(parity=>events.filter(e=>mod(e.cycle,2)===parity));
  const parityDepth=parity.map(es=>es.length?es.reduce((s,e)=>s+e.depth,0)/es.length:null);
  const oddEvenDifference=parityDepth.every(x=>x!==null)?Math.abs(parityDepth[0]-parityDepth[1]):0;
  // Equal event weights require the sum of event variances / event count squared.
  // The shared fitted baseline cancels in the difference of parity means.
  const oddEvenError=sigma*Math.sqrt(parity.reduce((s,es)=>s+(es.length?es.reduce((v,e)=>v+1/e.samples,0)/es.length**2:0),0));
  const secondaryFlag=reference.length>=12&&secondary.length>=6&&secondaryDepth>analysis.depth*.25&&secondaryDepth>4*secondaryError;
  const oddEvenFlag=parity.every(es=>es.length>=2)&&oddEvenDifference>analysis.depth*.25&&oddEvenDifference>4*oddEvenError;
  const residual=points.filter(([t])=>Math.abs(distance(t,analysis.epoch,analysis.period))>=analysis.duration/2).map(p=>p[1]-analysis.baseline);
  const denominator=residual.reduce((s,x)=>s+x*x,0);
  const lagCorrelation=denominator>0?residual.slice(1).reduce((s,x,i)=>s+x*residual[i],0)/denominator:0;
  const alias=analysis.alternatives.some(c=>c.score>=analysis.score*.98&&Math.abs(c.period-analysis.period)>.04);
  const flags=[],strong=analysis.snr>8;
  if(!quality.sufficient)flags.push('insufficient observations');
  if(strong && supported.length<3)flags.push('fewer than three supported events');
  if(strong && events.length && supported.length/events.length<.7 && !oddEvenFlag)flags.push('predicted events are inconsistent');
  if(strong && alias)flags.push('competing period aliases');
  if(strong && lagCorrelation>.5)flags.push('correlated variability is not modeled');
  if(strong && analysis.duration/analysis.period>.12)flags.push('dip is too broad for this teaching transit model');
  const binaryFlag=strong&&supported.length>=3&&(secondaryFlag||oddEvenFlag)&&quality.sufficient;
  const outcome=flags.length?'inconclusive':binaryFlag?'likely eclipsing binary':strong?'transit candidate':'no convincing transit';
  const detected=['transit candidate','likely eclipsing binary'].includes(outcome);
  return assertTransitResult({...analysis,schemaVersion:1,units:{period:'day',duration:'day',depth:'normalized flux'},periodMeaning:'photometric repetition; not a confirmed orbital period',detected,binaryFlag:outcome==='likely eclipsing binary',outcome,events:supported.length,secondaryDepth,radiusEarth:outcome==='transit candidate'?Math.sqrt(Math.max(0,analysis.depth/analysis.baseline))*NOMINAL_SOLAR_RADIUS_M/NOMINAL_EARTH_RADIUS_M:null,validation:{schemaVersion:1,reportEligible:true,outcome,flags,qualityWarnings:quality.warnings,limitations:['Heuristic score, not a calibrated false-alarm probability.','Equal-depth binary eclipses and other astrophysical false positives can mimic a candidate.','A photometric repetition period may be a harmonic of the physical orbital period.'],checks:{sampledWindows:events.length,supportedEvents:supported.length,secondarySamples:secondary.length,secondaryFlag,oddEvenFlag,oddEvenDifference,oddEvenError,secondaryError,secondaryBaseline,secondaryReferenceSamples:reference.length,outsideSamples:outsideCount,lagCorrelation,aliasAmbiguity:alias},eventEvidence:events}});
}
export function detectTransit(points) { return validateTransits(points,searchTransits(points)); }
