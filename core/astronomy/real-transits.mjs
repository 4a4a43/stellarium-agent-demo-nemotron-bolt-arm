import {inspectObservations,observationHash,median} from './observations.mjs';
export const REAL_SEARCH=Object.freeze({version:'real-bls-1',minPeriodDays:2,maxPeriodDays:20,stepDays:.005,durationsDays:[.08,.12,.16,.2,.25,.3,.4],bins:512});
const mod=(x,p)=>((x%p)+p)%p;
export const transitDistance=(t,epoch,period)=>mod(t-epoch+period/2,period)-period/2;
function inputs(points,errors){inspectObservations(points);if(!Array.isArray(errors)||errors.length!==points.length||errors.some(e=>!Number.isFinite(e)||e<=0))throw Error('Every real measurement requires a positive finite uncertainty.');}
function fit(points,errors,period,epoch,duration){
 let wi=0,wo=0,yi=0,yo=0,inside=0;for(let i=0;i<points.length;i++){const [t,f]=points[i],w=1/errors[i]**2;if(Math.abs(transitDistance(t,epoch,period))<duration/2){wi+=w;yi+=w*(f-1);inside++;}else{wo+=w;yo+=w*(f-1);}}
 if(inside<5||points.length-inside<20||!wi||!wo)return null;
 const baseline=1+yo/wo,depth=yo/wo-yi/wi,error=Math.sqrt(1/wi+1/wo);
 return {period,epoch:mod(epoch,period),duration,baseline,depth,depthError:error,score:depth>0?(depth/error)**2:0,inside};
}
function grid(points,errors,period,bins,durations){
 const weights=new Float64Array(bins*2+1),sums=new Float64Array(bins*2+1),counts=new Int32Array(bins*2+1);
 for(let i=0;i<points.length;i++){const b=Math.min(bins-1,Math.floor(mod(points[i][0],period)/period*bins)),w=1/errors[i]**2;weights[b+1]+=w;sums[b+1]+=w*(points[i][1]-1);counts[b+1]++;}
 for(let i=1;i<=bins;i++){weights[i+bins]=weights[i];sums[i+bins]=sums[i];counts[i+bins]=counts[i];}
 for(let i=1;i<=2*bins;i++){weights[i]+=weights[i-1];sums[i]+=sums[i-1];counts[i]+=counts[i-1];}
 let best={period,epoch:0,duration:.2,score:0};
 for(const duration of durations){const width=Math.max(1,Math.round(duration/period*bins));if(width>=bins/4)continue;
  for(let b=0;b<bins;b++){const n=counts[b+width]-counts[b],wi=weights[b+width]-weights[b],wo=weights[bins]-wi;if(n<5||points.length-n<20||wi<=0||wo<=0)continue;
   const yi=sums[b+width]-sums[b],depth=(sums[bins]-yi)/wo-yi/wi,score=depth>0?depth**2/(1/wi+1/wo):0;
   if(score>best.score)best={period,epoch:mod((b+width/2)/bins*period,period),duration:width/bins*period,score};
  }
 }return best;
}
export async function searchRealTransits(points,errors,{signal}={}){
 inputs(points,errors);if(Math.abs(points[0][0])>1e-8)throw Error('Use elapsed days from the real observation origin.');
 const trials=[],spectrum=[];
 for(let k=0;k<=3600;k++){const f=grid(points,errors,2+k*.005,512,REAL_SEARCH.durationsDays);trials.push(f);if(k%10===0)spectrum.push([f.period,Math.sqrt(f.score)]);if(k%100===0){signal?.throwIfAborted();await new Promise(r=>setImmediate(r));}}
 const seeds=[];for(const trial of trials.sort((a,b)=>b.score-a.score)){if(seeds.every(s=>Math.abs(s.period-trial.period)>.12)){seeds.push(trial);if(seeds.length===3)break;}}
 const refined=[];for(const seed of seeds){let best=seed;
  for(let k=-20;k<=20;k++){const p=seed.period+k*.001;if(p<2||p>20)continue;const candidate=grid(points,errors,p,2048,REAL_SEARCH.durationsDays);if(candidate.score>best.score)best=candidate;}
  let exact=fit(points,errors,best.period,best.epoch,best.duration);
  for(let p=-5;p<=5;p++)for(let e=-5;e<=5;e++)for(let d=-3;d<=3;d++){
   const period=best.period+p*.0002,duration=best.duration+d*.004;if(period<2||period>20||duration<.04||duration>.6)continue;
   const c=fit(points,errors,period,best.epoch+e*.002,duration);if(c&&(!exact||c.score>exact.score))exact=c;
  }if(exact)refined.push(exact);signal?.throwIfAborted();await new Promise(r=>setImmediate(r));
 }
 refined.sort((a,b)=>b.score-a.score);if(!refined.length)throw Error('No supported box fit could be measured.');
 return {...refined[0],alternatives:refined.slice(1),spectrum,profile:REAL_SEARCH,observationSha256:observationHash(points)};
}
export function validateRealTransits(points,errors,analysis){
 inputs(points,errors);
 if(analysis?.profile?.version!==REAL_SEARCH.version||analysis.observationSha256!==observationHash(points)||![analysis.period,analysis.epoch,analysis.duration,analysis.depth,analysis.baseline,analysis.depthError,analysis.score].every(Number.isFinite)||analysis.period<2||analysis.period>20||analysis.duration<.04||analysis.duration>.6)throw Error('Real transit analysis does not match the supported observations.');
 const checked=fit(points,errors,analysis.period,analysis.epoch,analysis.duration);
 if(!checked||['depth','baseline','score','depthError'].some(k=>Math.abs(checked[k]-analysis[k])>1e-8*Math.max(1,Math.abs(checked[k]))))throw Error('Real transit fit failed independent recomputation.');
 const out=points.map((p,i)=>({t:p[0],f:p[1],e:errors[i]})).filter(p=>Math.abs(transitDistance(p.t,analysis.epoch,analysis.period))>=analysis.duration/2);
 const residual=out.map(p=>p.f-analysis.baseline),center=median(residual),noise=1.4826*median(residual.map(x=>Math.abs(x-center))),inflation=Math.max(1,noise/median(errors)),events=[];
 for(let c=Math.ceil(-analysis.epoch/analysis.period);c<=Math.floor((points.at(-1)[0]-analysis.epoch)/analysis.period);c++){
  const center=analysis.epoch+c*analysis.period;let w=0,y=0,n=0;for(let i=0;i<points.length;i++)if(Math.abs(points[i][0]-center)<analysis.duration/2){const weight=1/errors[i]**2;w+=weight;y+=weight*points[i][1];n++;}
  if(n>=3){const depth=analysis.baseline-y/w,error=inflation/Math.sqrt(w);events.push({cycle:c,centerDay:center,samples:n,depth,error,supported:depth>3*error&&depth>analysis.depth*.3});}
 }
 // Exclude the primary and secondary windows from the secondary baseline.
 let sw=0,sy=0,rw=0,ry=0,sn=0,rn=0;
 for(let i=0;i<points.length;i++){const [t,f]=points[i],w=1/errors[i]**2;
  if(Math.abs(transitDistance(t,analysis.epoch,analysis.period))<analysis.duration/2)continue;
  if(Math.abs(transitDistance(t,analysis.epoch+analysis.period/2,analysis.period))<analysis.duration/2){sw+=w;sy+=w*f;sn++;}else{rw+=w;ry+=w*f;rn++;}
 }
 const secondaryDepth=sw&&rw?ry/rw-sy/sw:0,secondaryError=sw&&rw?inflation*Math.sqrt(1/sw+1/rw):Infinity;
 const secondaryFlag=sn>=6&&rn>=20&&secondaryDepth>analysis.depth*.25&&secondaryDepth>4*secondaryError;
 const parity=[0,1].map(p=>events.filter(e=>mod(e.cycle,2)===p)),means=parity.map(es=>es.length?es.reduce((s,e)=>s+e.depth,0)/es.length:0),parityError=Math.sqrt(parity.reduce((s,es)=>s+(es.length?es.reduce((a,e)=>a+e.error**2,0)/es.length**2:0),0));
 const oddEvenFlag=parity.every(es=>es.length>=2)&&Math.abs(means[0]-means[1])>Math.max(analysis.depth*.25,4*parityError);
 const supported=events.filter(e=>e.supported).length,snr=analysis.depth/(analysis.depthError*inflation),flags=[];
 if(supported<3)flags.push('Fewer than three individually supported dips.');
 if(events.length&&supported/events.length<.7)flags.push('Several predicted dips are not supported.');
 const alias=analysis.alternatives.some(f=>f.score>=analysis.score*.98);if(alias)flags.push('Comparable competing period remains.');
 const outcome=snr<8?'no convincing periodic dip':flags.length?'inconclusive':secondaryFlag||oddEvenFlag?'binary-like evidence':'repeating transit-like dips';
 return {...analysis,outcome,heuristicSnr:snr,depthFraction:analysis.depth/analysis.baseline,events,checks:{supportedEvents:supported,secondaryFlag,oddEvenFlag,noiseInflation:inflation,alias},flags,validated:true,limitations:['This box model measures a transit-like signal, not independent planet confirmation.','Reported flux errors and residual scatter do not fully describe time-correlated noise; the score is not a false-alarm probability.','Long-cadence integration, limb darkening, dilution and stellar activity are not fitted.','Search limited to one repeating signal with periods of 2–20 days; no claim about other planets.']};
}
