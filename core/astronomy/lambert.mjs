// Universal-variable, zero-revolution Lambert boundary-value solver.
// Independent RK4 propagation lives in mars-transfer.mjs; no rendered endpoint is forced to Mars.
export const norm=a=>Math.hypot(...a),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const subtract=(a,b)=>a.map((v,i)=>v-b[i]);
function stumpff(z){
 if(Math.abs(z)<1e-5)return [.5-z/24+z*z/720-z**3/40320,1/6-z/120+z*z/5040-z**3/362880];
 const x=Math.sqrt(Math.abs(z));return z>0?[(1-Math.cos(x))/z,(x-Math.sin(x))/x**3]:[(Math.cosh(x)-1)/(-z),(Math.sinh(x)-x)/x**3];
}
export function solveLambert(r1,r2,seconds,mu,{longWay=false}={}){
 if(![r1,r2].every(r=>Array.isArray(r)&&r.length===3&&r.every(Number.isFinite)&&norm(r)>0)||!Number.isFinite(seconds)||seconds<=0||!Number.isFinite(mu)||mu<=0||typeof longWay!=='boolean')throw Error('Invalid Lambert positions, time or gravitational parameter.');
 const a=norm(r1),b=norm(r2),cos=Math.max(-1,Math.min(1,dot(r1,r2)/(a*b))),sin=norm(cross(r1,r2))/(a*b);
 if(sin<1e-8)throw Error('Collinear Lambert endpoints need a separately qualified solver.');
 const A=(longWay?-1:1)*Math.sqrt(a*b*(1+cos));
 const time=z=>{
  const [C,S]=stumpff(z);if(C<=0)return {seconds:Infinity};
  const y=a+b+A*(z*S-1)/Math.sqrt(C);if(y<0)return {seconds:-Infinity};
  return {seconds:((y/C)**1.5*S+A*Math.sqrt(y))/Math.sqrt(mu),y};
 };
 let lo=-4*Math.PI**2,hi=4*Math.PI**2-1e-5;
 if(time(lo).seconds>seconds||time(hi).seconds<seconds)throw Error('No solution in the bounded zero-revolution Lambert interval.');
 let z,y,iterations=0,residual=Infinity;
 for(;iterations<80;iterations++){
  z=(lo+hi)/2;const out=time(z);residual=out.seconds-seconds;y=out.y;
  if(Number.isFinite(residual)&&Math.abs(residual)<1e-5)break;
  if(out.seconds<seconds)lo=z;else hi=z;
 }
 if(!Number.isFinite(residual)||Math.abs(residual)>1e-3||!Number.isFinite(y)||y<=0)throw Error('Lambert time-of-flight convergence failed.');
 const f=1-y/a,g=A*Math.sqrt(y/mu),gdot=1-y/b;
 if(!Number.isFinite(g)||Math.abs(g)<1e-6)throw Error('Singular Lambert velocity solution.');
 const departureVelocity=r2.map((v,i)=>(v-f*r1[i])/g),arrivalVelocity=r2.map((v,i)=>(gdot*v-r1[i])/g),h=cross(r1,departureVelocity);
 if(![...departureVelocity,...arrivalVelocity].every(Number.isFinite))throw Error('Non-finite Lambert velocity.');
 const energy=dot(departureVelocity,departureVelocity)/2-mu/a,e=Math.sqrt(Math.max(0,1+2*energy*dot(h,h)/mu**2));
 return {departureVelocity,arrivalVelocity,longWay,prograde:h[2]>0,perihelionKm:dot(h,h)/mu/(1+e),timeResidualSeconds:residual,iterations:iterations+1};
}
