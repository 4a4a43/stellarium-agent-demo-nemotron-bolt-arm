// Hidden synthetic scenarios. Only generated observations leave this module;
// neither the detector nor agent receives the injected scenario or its parameters.
export const SURPRISE_GENERATOR_VERSION='surprise-1';
export function assertSurpriseSeed(seed){
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('A random observation requires an unsigned 32-bit seed.');
  return seed;
}
export function generateSurprise(seed){
  let state=assertSurpriseSeed(seed);
  const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return (state+.5)/4294967296;};
  const range=(min,max)=>min+(max-min)*random();
  const scenario=Math.floor(random()*5),period=range(2.2,7.8),depth=range(.003,.018),duration=range(.09,.28),epoch=range(.35,period);
  const noise=range(.0008,.003),span=scenario===3?range(3,6):range(18,32),cadence=1/60;
  const amplitude=scenario===4?range(.004,.012):range(0,.0003);
  const secondaryDepth=depth*range(.9,1.6);
  const points=[];
  for(let i=0;i<Math.floor(span/cadence);i++){
    const t=i*cadence,phase=((t-epoch)%period+period)%period;
    const gaussian=Math.sqrt(-2*Math.log(random()))*Math.cos(2*Math.PI*random())*noise;
    let dip=0;
    if([0,2,3].includes(scenario)&&Math.min(phase,period-phase)<duration/2)dip=depth*(scenario===2?3:1);
    if(scenario===2&&Math.abs(phase-period/2)<duration/2)dip=secondaryDepth;
    points.push([t,1-dip+gaussian+amplitude*Math.sin(2*Math.PI*t/period)]);
  }
  return points;
}
