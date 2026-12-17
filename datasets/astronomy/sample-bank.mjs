// Project-authored teaching observations. Generation parameters stay here;
// analysis and validation receive only observed time/flux pairs.
export const SAMPLE_COUNT=6;
export const SAMPLE_GENERATOR_VERSION='teaching-bank-1';
export function assertSampleIndex(sample=0){
  if(!Number.isInteger(sample)||sample<0||sample>=SAMPLE_COUNT)throw Error(`Sample must be an integer from 0 to ${SAMPLE_COUNT-1}.`);
  return sample;
}
export function generateTeachingSample(kind,sample){
  if(!['planet','binary','quiet','limited'].includes(kind))throw Error('Unknown teaching sample kind.');
  assertSampleIndex(sample);
  if(sample===0)throw Error('Sample zero uses the original bundled observations.');
  let state=1009+sample*7919;
  const random=()=>{state=(1664525*state+1013904223)>>>0;return (state+1)/4294967297;};
  const period=[0,3.27,4.13,5.37,6.19,7.11][sample];
  const depth=[0,.007,.012,.009,.014,.01][sample];
  const duration=[0,.15,.18,.22,.24,.27][sample];
  const epoch=.75+sample*.11,noise=.0009+sample*.00012;
  return Array.from({length:kind==='limited'?240:1800},(_,i)=>{
    const t=i/60,phase=((t-epoch)%period+period)%period;
    const gaussian=Math.sqrt(-2*Math.log(random()))*Math.cos(2*Math.PI*random())*noise;
    let dip=kind!=='quiet'&&Math.min(phase,period-phase)<duration/2?depth:0;
    if(kind==='binary'){
      if(Math.min(phase,period-phase)<duration/2)dip=depth*3;
      if(Math.abs(phase-period/2)<duration/2)dip=depth*1.5;
    }
    return [t,1-dip+gaussian+.0002*Math.sin(t*1.7)];
  });
}
