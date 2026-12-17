// Evaluation only. Uses explicit event intervals and residual sums, not runtime fit helpers.
export function oracle(points, fit) {
  const inside=[],outside=[];
  for(const [t,f] of points){const cycle=Math.round((t-fit.epoch)/fit.period);(Math.abs(t-(fit.epoch+cycle*fit.period))<fit.duration/2?inside:outside).push(f);}
  const mean=xs=>xs.reduce((a,x)=>a+x,0)/xs.length;
  const a=mean(inside),b=mean(outside),all=points.map(p=>p[1]),mu=mean(all);
  const nullSSE=all.reduce((s,x)=>s+(x-mu)**2,0),fitSSE=inside.reduce((s,x)=>s+(x-a)**2,0)+outside.reduce((s,x)=>s+(x-b)**2,0);
  return {depth:b-a,baseline:b,score:nullSSE-fitSSE,heuristicScore:nullSSE?Math.sqrt(points.length*(nullSSE-fitSSE)/nullSSE):0,inside:inside.length,outside:outside.length};
}
export function independentCurve({period=4.37,depth=.01,duration=.19,epoch=.713,baseline=1,offset=0,noise=0,seed=71,span=32,cadence=1/60,gap=false}={}) {
  let state=seed;const uniform=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state+.5)/4294967296;};
  const centers=[];for(let t=epoch-period;t<span+period;t+=period)centers.push(t);
  const points=[];for(let i=0;i<Math.floor(span/cadence);i++){
    const t=i*cadence;if(gap&&t>10&&t<12)continue;
    const dip=centers.some(c=>t>c-duration/2&&t<c+duration/2)?depth:0;
    const perturb=noise*Math.sqrt(-2*Math.log(uniform()))*Math.sin(2*Math.PI*uniform());
    points.push([t+offset,baseline*(1-dip+perturb)]);
  }return points;
}
