import {journalRun} from './investigation-journal.js';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
export function createSunriseUI(scenario){
 const journal=journalRun();
 const data=scenario.sunriseYear,root=el('section',undefined,'celestial-scenario'),overlay=el('div',undefined,'sunrise-overlay'),date=el('strong',data.startDate),bearing=el('span'),progress=el('progress'),status=el('p','Preparing the sunrise comparison…','scenario-scene-status');
 root.setAttribute('aria-label','A year of sunrises');status.setAttribute('role','status');progress.max=1;progress.value=0;progress.setAttribute('aria-label','One year of sunrise positions');
 overlay.append(el('small','A YEAR OF SUNRISES'),date,bearing,progress,el('small','Fixed horizon · weekly samples · interpolated playback'));
 document.querySelector('.celestial-viewport').append(overlay);
 const play=el('button','Play sunrise year'),pause=el('button','Pause'),reset=el('button','Return to starting sky'),controls=el('div',undefined,'scenario-controls'),samples=el('div',undefined,'scenario-scenes');
 const state={continuous:true,token:scenario.playbackId,playing:false,cancelled:false,investigating:false,pending:null,buttons:[play,pause,reset],play};let timer=null,working=false,ended=false,generation=0;
 async function request(body){const r=await fetch('/api/celestial/scenario',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:state.token,...body})}),value=await r.json();if(!r.ok)throw Error(value.error||'Sunrise playback unavailable.');return value;}
 function draw(value){if(state.cancelled||ended)return;journal?.playback(value.playing,value.error);if(value.fraction>=1&&!value.error)journal?.end(scenario.id,value.azimuthDeg);state.playing=value.playing;date.textContent=value.date;progress.value=value.fraction||0;bearing.textContent='Sunrise ≈ '+value.azimuthDeg.toFixed(1)+'° from north';play.textContent=value.fraction>=1?'Replay sunrise year':'Play sunrise year';play.disabled=state.playing||state.investigating;play.setAttribute('aria-pressed',String(state.playing));pause.disabled=!state.playing;status.textContent=value.error?value.error:value.playing?'Comparing sunrise positions across the year. The observer and horizon stay fixed.':value.fraction>=1?'One year complete. Replay or compare the dated samples.':'Paused · '+value.date+' · sunrise UTC '+(value.utc||'').slice(11,19);}
 async function action(body){if(state.cancelled||ended||state.investigating)return;generation++;clearTimeout(timer);
  if(working){if(body.action==='pause')await state.pending;else return;}
  if(state.cancelled||ended)return;working=true;
  state.pending=(async()=>{try{document.dispatchEvent(new Event('celestial-scenario-changing'));const value=await request(body);if(state.cancelled)return;
   if(body.action==='restore'){journal?.fail(true);ended=true;state.playing=false;overlay.remove();for(const b of state.buttons)b.disabled=true;status.textContent='Starting sky restored. Run the investigation again for a new sunrise year.';document.dispatchEvent(new CustomEvent('celestial-future-restored',{detail:value}));}
   else draw(body.index!==undefined?await request({action:'status'}):value);
  }catch(e){if(!state.cancelled)status.textContent=e.message;}finally{working=false;state.pending=null;clearTimeout(timer);if(!state.cancelled&&!ended)timer=setTimeout(poll,400);}})();await state.pending;
 }
 async function poll(){if(state.cancelled||ended)return;const version=generation;if(!working&&!state.investigating)try{const value=await request({action:'status'});if(version===generation&&!state.cancelled)draw(value);}catch(e){if(!state.cancelled&&version===generation)status.textContent=e.message;}if(!state.cancelled&&!ended&&version===generation)timer=setTimeout(poll,400);}
 state.pause=()=>void action({action:'pause'});
 state.detach=()=>{state.cancelled=true;state.playing=false;clearTimeout(timer);overlay.remove();};
 state.stop=restore=>{state.detach();void Promise.resolve(state.pending).catch(()=>{}).then(()=>request({action:restore?'restore':'pause'})).catch(()=>{});};
 play.addEventListener('click',()=>{if(!working&&!ended&&!state.cancelled)journal?.replay();void action({action:'play'});});pause.addEventListener('click',state.pause);reset.addEventListener('click',()=>void action({action:'restore'}));
 for(const frame of scenario.frames){const b=el('button',frame.label);b.addEventListener('click',()=>void action({index:frame.index}));samples.append(b);state.buttons.push(b);}for(const b of state.buttons)b.type='button';
 controls.append(play,pause,reset);root.append(el('h3',scenario.title),el('p','Selected Earth observer · '+data.referenceDateBasis,'scenario-context'),status,controls,samples,el('p','Today’s computer calendar date → the same calendar date next year. Azimuth 90° is east; smaller values are farther north. The animation compares different mornings, not one continuous sunrise.'));
 if(!journal)for(const text of scenario.explanations||[])if(text)root.append(el('p',text));
 const evidence=el('details',undefined,'scenario-measurement');evidence.append(el('summary','Sunrise definition, measurements & limitations'),el('pre',JSON.stringify({sources:scenario.sources,measurements:scenario.measurements,limitations:journal?undefined:scenario.limitations},null,2)));root.append(evidence);
 const initial={date:data.startDate,utc:data.samples[0].utc,azimuthDeg:data.samples[0].azimuthDeg,fraction:0,playing:false};
 draw(initial);queueMicrotask(()=>{if(!state.cancelled)draw(initial);});timer=setTimeout(poll,400);
 if(data.autoPlay&&!document.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches)setTimeout(()=>{if(!document.hidden&&!state.cancelled)void action({action:'play'});},250);
 return {root,state};
}
