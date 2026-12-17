import {journalRun} from './investigation-journal.js';
import {clusterLab} from './cluster-lab.js';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
export const futureSkyComparison = index => ({ index });
export const futureSkyComparisonDisabled = state => !!(state.playing || state.investigating || state.returned || state.cancelled);

export function createFutureSkyUI(scenario){
 const journal=journalRun();
 const cluster=scenario.id==='star_cluster';
 const years=scenario.futureSky.years,yearsText=years.toLocaleString('en-US');
 const root=el('section',undefined,'celestial-scenario future-sky-panel'),overlay=el('div',undefined,'future-sky-overlay'),counter=el('strong','Today'),year=el('span'),progress=el('progress'),status=el('p','Preparing your journey…');
 const completion=el('div',undefined,'future-sky-completion');completion.setAttribute('role','status');
 progress.max=years;progress.value=0;progress.setAttribute('aria-label','Years advanced');
 if(cluster)overlay.classList.add('hyades-hud');
 overlay.append(el('small',cluster?'HYADES · CATALOG MOTION':'THE SKY IN '+yearsText+' YEARS'),completion,counter,year,progress,el('small','Projected stellar positions · idealized view'));
 document.querySelector('.celestial-viewport').append(overlay);
 const play=el('button','Travel '+yearsText+' years'),pause=el('button','Pause'),today=el('button','Today'),future=el('button','+'+yearsText+' years'),reset=el('button','Return to starting sky'),controls=el('div',undefined,'scenario-controls');
 const state={future:true,token:scenario.playbackId,playing:false,cancelled:false,investigating:false,buttons:[play,pause,today,future,reset],play};let timer=null,working=false;
 for(const b of state.buttons)b.type='button';
 async function request(body){const r=await fetch('/api/celestial/scenario',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:state.token,...body})});const data=await r.json();if(!r.ok)throw Error(data.error||'The stellar journey could not continue.');return data;}
 function draw(data){if(state.cancelled||state.returned)return;overlay.dataset.phase=data.phase||'motion';overlay.querySelector('small').textContent=cluster?(data.phase==='arrival'?'HYADES · ARRIVED AT TODAY':data.phase?'FINDING THE HYADES':'HYADES · CATALOG MOTION'): 'THE SKY IN '+yearsText+' YEARS';state.playing=data.playing;const complete=!data.error && data.elapsedYears>=years;if(data.phase&&data.playing)journal?.phase('Stellarium · Framing the Hyades.',true);else journal?.playback(data.playing,data.error);if(complete)journal?.end(scenario.id,data.elapsedYears);const message=complete?'Simulation complete!':'';if(completion.textContent!==message)completion.textContent=message;const elapsed=Math.floor(data.elapsedYears||0);progress.value=elapsed;counter.textContent=elapsed?'+ '+elapsed.toLocaleString()+' years':'Today';year.textContent='Model year '+new Date(((data.julianDay??scenario.futureSky.startJd)-2440587.5)*86400000).getUTCFullYear().toLocaleString('en-US');play.textContent=elapsed>=years?'Replay journey':elapsed?'Continue journey':'Travel '+yearsText+' years';play.disabled=state.playing||state.investigating; for (const button of [today, future, reset]) button.disabled = futureSkyComparisonDisabled(state);pause.disabled=!state.playing;status.textContent=data.error?'Journey paused: '+data.error:state.playing?(cluster?'Watch the spacing between Hyades stars change.':'Watch the stars and constellation lines change.'):elapsed>=years?'Arrived. Compare Today and +'+yearsText+' years, or replay.':'Paused · '+elapsed.toLocaleString()+' years from the starting instant.';}
 async function poll(){if(state.cancelled||state.returned)return;try{draw(await request({action:'status'}));}catch(e){status.textContent=e.message;state.playing=false;if(!state.cancelled&&!state.returned&&e.message==='Run a scenario before using its scene controls.')journal?.fail(false);}if(!state.cancelled)timer=setTimeout(poll,250);}
 async function action(body){if(working||state.cancelled)return;working=true;try{
  document.dispatchEvent(new Event('celestial-scenario-changing'));const data=await (state.pending=request(body));if(state.cancelled)return;
  if(body.action==='restore'){journal?.fail(true);state.returned=true;state.playing=false;clearTimeout(timer);overlay.remove();for(const b of state.buttons)b.disabled=true;status.textContent='Returned to the starting sky and saved settings. Run the scenario again for another journey.';document.dispatchEvent(new CustomEvent('celestial-future-restored',{detail:data}));}
  else if(body.index!==undefined)draw(await request({action:'status'}));else draw(data);
 }catch(e){status.textContent=e.message;}finally{state.pending=null;working=false;}}
 state.pause=()=>{if(!state.cancelled)void action({action:'pause'});};
 const detach=()=>{state.cancelled=true;state.playing=false;clearTimeout(timer);overlay.remove();};
 state.detach=detach;
 state.stop=restore=>{detach();if(restore)void request({action:'restore'}).catch(()=>{});else void request({action:'pause'}).catch(()=>{});};
 play.addEventListener('click',()=>{if(!working&&!state.cancelled)journal?.replay();void action({action:'play'});});pause.addEventListener('click',state.pause);today.addEventListener('click',()=>void action(futureSkyComparison(0)));future.addEventListener('click',()=>void action(futureSkyComparison(1)));reset.addEventListener('click',()=>void action({action:'restore'}));
 controls.append(play,pause,today,future,reset);root.append(el('h3',scenario.title),status,controls,el('p',(cluster?'Five resolved Hyades stars':'Seven bright Big Dipper stars')+' · native catalog motion · '+yearsText+' Julian years (365.25 days each).','scenario-context'));
 if(!journal)for(const text of scenario.explanations)if(text)root.append(el('p',text));
 const evidence=el('details',undefined,'scenario-measurement');evidence.append(el('summary','Stellar measurements and projection limits'),el('pre',JSON.stringify({measurements:scenario.measurements,sources:scenario.sources,limitations:journal?undefined:scenario.limitations},null,2)));root.append(evidence);
 if(cluster){
  const lab=clusterLab(root,scenario.playbackId,()=>action({action:'pause'})),stop=state.stop;
  const leave=()=>{void fetch('/api/celestial/scenario',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({token:state.token,action:'restore'})}).catch(()=>{});};
  window.addEventListener('pagehide',leave);state.continuous=true;
  const cleanup=()=>{window.removeEventListener('pagehide',leave);lab();};
  state.detach=()=>{cleanup();detach();};
  state.stop=restore=>{cleanup();stop(restore||!state.returned);};
  // Home owns the native pause, restore and default camera; only detach this client.
  state.dismissForHome=()=>{cleanup();detach();root.remove();};
 }
 draw({julianDay:scenario.futureSky.startJd,elapsedYears:0,playing:false});timer=setTimeout(poll,250);
 if(cluster&&scenario.futureSky.autoPlay&&!matchMedia('(prefers-reduced-motion: reduce)').matches)void action({action:'play'});
 else if(!cluster&&scenario.futureSky.autoPlay&&!matchMedia('(prefers-reduced-motion: reduce)').matches)setTimeout(()=>void action({action:'play'}),200);
 return {root,state};
}
