// Evaluation-only injection truth. Runtime astronomy modules must not import this file.
export function inject({period=4.72,depth=.009,duration=.18,epoch=1.3,noise=.0012,span=30,cadence=1/60,seed=701,secondary=0,gaps=[],offset=0,sinusoid=0,single=false}) {
  let state=seed;
  const random=()=>{state=(1664525*state+1013904223)>>>0;return (state+1)/4294967297;};
  const points=[];
  for(let i=0;i<Math.floor(span/cadence);i++){
    const t=i*cadence,phase=((t-epoch)%period+period)%period;
    const gaussian=Math.sqrt(-2*Math.log(random()))*Math.cos(2*Math.PI*random())*noise;
    let dip=(single?Math.abs(t-epoch)<duration/2:Math.min(phase,period-phase)<duration/2)?depth:0;
    if(secondary && Math.abs(phase-period/2)<duration/2)dip=secondary;
    if(!gaps.some(([a,b])=>t>=a&&t<=b))points.push([t+offset,1-dip+gaussian+sinusoid*Math.sin(2*Math.PI*t/period)]);
  }
  return points;
}
// Expected evidence outcomes declared independently of the detector implementation.
export const FIXTURES = [
  {id:'lower-period-boundary',config:{period:1.5,duration:.15,depth:.012,seed:120},outcome:'transit candidate'},
  {id:'upper-period-boundary',config:{period:8.1,duration:.15,depth:.012,seed:121},outcome:'transit candidate'},
  {id:'short-period',config:{period:2.31,duration:.10,depth:.009,seed:101},outcome:'transit candidate'},
  {id:'long-period',config:{period:7.11,duration:.29,depth:.012,seed:102},outcome:'transit candidate'},
  {id:'shallow',config:{period:3.41,duration:.14,depth:.004,noise:.001,seed:103},outcome:'transit candidate'},
  {id:'noisier',config:{period:5.37,duration:.25,depth:.012,noise:.003,seed:104},outcome:'transit candidate'},
  {id:'gapped',config:{period:4.13,duration:.18,depth:.01,gaps:[[9,12],[20,23]],seed:105},outcome:'transit candidate'},
  {id:'shifted-origin',config:{period:3.73,duration:.17,depth:.01,offset:1000,seed:106},outcome:'transit candidate'},
  {id:'alternating-eclipses',config:{period:4.1,duration:.2,depth:.022,secondary:.012,seed:107},outcome:'likely eclipsing binary'},
  {id:'equal-eclipses-not-identifiable',config:{period:5.62,duration:.18,depth:.012,secondary:.012,seed:108},outcome:'transit candidate',apparentPeriod:2.81,note:'Equal eclipse depths can mimic a transit train. A candidate is not confirmation of the injected nature.'},
  {id:'white-noise-control',config:{depth:0,noise:.003,seed:109},outcome:'no convincing transit'},
  {id:'constant-control',config:{depth:0,noise:0},outcome:'no convincing transit'},
  {id:'two-events',config:{period:7.1,depth:.015,duration:.2,span:10,seed:111},outcome:'inconclusive'},
  {id:'isolated-dip',config:{depth:.025,duration:.2,single:true,seed:112},outcome:'inconclusive'},
  {id:'correlated-variability',config:{period:4.32,depth:0,sinusoid:.008,seed:113},outcome:'inconclusive'},
  {id:'too-short',config:{period:2.1,span:2,epoch:.6,depth:.02,seed:114},outcome:'inconclusive'},
  {id:'too-sparse',config:{period:4.1,cadence:.5,span:30,depth:.02,seed:115},outcome:'inconclusive'}
];
