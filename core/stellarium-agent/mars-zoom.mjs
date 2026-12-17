// Ease magnification, rather than linearly sweeping a many-orders-of-magnitude FOV.
export function cinematicFov(from,to,fraction){
 if(![from,to,fraction].every(Number.isFinite)||from<=0||to<=0)throw Error('Invalid cinematic zoom.');
 const t=Math.max(0,Math.min(1,fraction)),ease=t*t*t*(t*(t*6-15)+10);
 return Math.exp(Math.log(from)+(Math.log(to)-Math.log(from))*ease);
}
export function createCinematicZoom({write,now=()=>performance.now(),sleep=ms=>new Promise(r=>setTimeout(r,ms))}){
 let version=0,pending=Promise.resolve(),failure=null;
 async function stop(){version++;await pending;}
 return {stop,check(){if(failure)throw failure;},async start(from,to,seconds){
  await stop();failure=null;const token=version,start=now();
  pending=(async()=>{while(token===version){const t=Math.min(1,(now()-start)/(seconds*1000));await write(cinematicFov(from,to,t));if(t===1)break;await sleep(35);}})().catch(e=>{failure=e;});
 }};
}
