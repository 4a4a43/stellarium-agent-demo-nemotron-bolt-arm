export function unwrapDegrees(values){let previous=null,unwrapped=0;return values.map(value=>{if(!Number.isFinite(value))throw Error('Invalid angular sample.');if(previous===null)unwrapped=value;else unwrapped+=((value-previous+540)%360)-180;previous=value;return unwrapped;});}
export function retrogradeEvidence(samples){
  if(samples.length<5)throw Error('At least five trajectory samples are required.');
  const ra=unwrapDegrees(samples.map(s=>s.raDeg)),points=samples.map((s,i)=>({...s,unwrappedRaDeg:ra[i]})),intervals=[];
  for(let i=1;i<points.length;i++){const days=(Date.parse(points[i].utc)-Date.parse(points[i-1].utc))/86400000;if(!Number.isFinite(days)||days<=0)throw Error('Trajectory times must increase.');const speed=(ra[i]-ra[i-1])/days;if(speed<0)intervals.push({start:points[i-1].utc,end:points[i].utc,raRateDegPerDay:speed});}
  return {points,retrogradeIntervals:intervals,frame:'Topocentric sky track from the selected Earth site, using native equatorial J2000 RA/Dec; negative sampled RA rate indicates westward motion in this coordinate. Sampling brackets, not exact stationary instants.'};
}
export function estimatePeriod(times,values){
  if(times.length!==values.length||times.length<2||!times.every(Number.isFinite)||!values.every(Number.isFinite))throw Error('Invalid period samples.');
  const dt=times[1]-times[0],span=times.at(-1)-times[0];if(dt<=0||times.some((t,i)=>i&&Math.abs(t-times[i-1]-dt)>dt*1e-4))throw Error('Period samples must be uniformly spaced.');
  if(times.length<16)return {periodDays:null,status:'inconclusive',reason:'Fewer than 16 uniformly spaced samples; collect a longer or finer time series.'};
  const mean=values.reduce((a,b)=>a+b,0)/values.length,variance=values.reduce((a,b)=>a+(b-mean)**2,0)/values.length;
  if(variance<1e-12)return {periodDays:null,status:'inconclusive',reason:'No resolved variation in the measured offsets.'};
  const candidates=[];
  for(let lag=4;lag<=Math.floor((times.length-1)/2);lag++){
    const a=values.slice(0,-lag),b=values.slice(lag),ma=a.reduce((x,y)=>x+y,0)/a.length,mb=b.reduce((x,y)=>x+y,0)/b.length;
    let xy=0,xx=0,yy=0;for(let i=0;i<a.length;i++){xy+=(a[i]-ma)*(b[i]-mb);xx+=(a[i]-ma)**2;yy+=(b[i]-mb)**2;}candidates.push({lag,correlation:xy/Math.sqrt(xx*yy)});
  }
  const peaks=candidates.filter((p,i)=>i>0&&i<candidates.length-1&&p.correlation>candidates[i-1].correlation&&p.correlation>=candidates[i+1].correlation&&p.correlation>.8);
  const peak=peaks[0];if(!peak)return {periodDays:null,status:'inconclusive',reason:'No strong repeating pattern supported by at least two cycles in this window.'};
  const i=candidates.indexOf(peak),a=candidates[i-1].correlation,b=peak.correlation,c=candidates[i+1].correlation,delta=.5*(a-c)/(a-2*b+c),period=(peak.lag+Math.max(-.5,Math.min(.5,delta)))*dt;
  if(span/period<2)return {periodDays:null,status:'inconclusive',reason:'The observation window contains fewer than two estimated cycles.'};
  return {periodDays:period,status:'estimated',samplingStepDays:dt,correlation:peak.correlation,cycles:span/period,reason:'First strong local autocorrelation maximum of signed sky offsets; an approximate apparent repetition period, not a fitted orbital solution or a formal uncertainty interval.'};
}
