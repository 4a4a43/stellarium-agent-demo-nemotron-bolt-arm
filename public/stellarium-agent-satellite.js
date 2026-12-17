const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
export function createSatelliteUI(scenario){
 const root=el('section',undefined,'celestial-scenario'),status=el('p','Ready for a simulated ISS pass.','scenario-scene-status'),clock=el('strong'),progress=el('progress'),controls=el('div',undefined,'scenario-controls');
 root.setAttribute('aria-label','ISS real-time replay');status.setAttribute('role','status');
 const play=el('button','Play at 1×'),pause=el('button','Pause'),reset=el('button','Return to starting sky');
 const state={continuous:true,token:scenario.playbackId,playing:false,cancelled:false,investigating:false,pending:null,buttons:[play,pause,reset],play};let timer=null,working=false,ended=false,generation=0;
 progress.max=1;progress.value=0;progress.setAttribute('aria-label','ISS pass progress');
 const frames=el('details',undefined,'scenario-measurement'),samples=el('div',undefined,'scenario-scenes');frames.append(el('summary','Jump to a sampled pass instant'),samples);
 async function request(body){const r=await fetch('/api/celestial/scenario',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:state.token,...body})});const data=await r.json();if(!r.ok)throw Error(data.error||'ISS playback unavailable.');return data;}
 function draw(data){if(state.cancelled||ended)return;state.playing=data.playing;clock.textContent=(data.utc||scenario.view.utc)+' · 1× simulated time';progress.value=data.fraction||0;play.textContent=data.fraction>=1?'Replay at 1×':'Play at 1×';play.disabled=state.playing||state.investigating;pause.disabled=!state.playing;status.textContent=data.error?data.error:data.playing?'Watching the ISS cross the sky · camera held steady':data.fraction>=1?'Prepared pass complete. Replay or return to your starting sky.':'Paused · press Play to continue at one simulated second per actual second.';}
 async function action(body){if(state.cancelled||ended||state.investigating)return;generation++;clearTimeout(timer);
  // A queued pause must win over an in-flight Play (e.g. hiding the tab).
  if(working){if(body.action==='pause')await state.pending;else return;}
  if(state.cancelled||ended)return;clearTimeout(timer);
  working=true;state.pending=(async()=>{try{
   const data=await request(body);if(state.cancelled)return;
   if(body.action==='restore'){ended=true;state.playing=false;for(const b of state.buttons)b.disabled=true;status.textContent='Returned to the starting sky. Run the scenario again to replay.';document.dispatchEvent(new CustomEvent('celestial-future-restored',{detail:data}));}
   else draw(body.index!==undefined?await request({action:'status'}):data);
  }catch(e){if(!state.cancelled)status.textContent=e.message;}
  finally{working=false;state.pending=null;clearTimeout(timer);if(!state.cancelled&&!ended)timer=setTimeout(poll,1000);}})();await state.pending;
 }
 async function poll(){if(state.cancelled||ended)return;const version=generation;if(!working&&!state.investigating){try{const data=await request({action:'status'});if(version===generation)draw(data);}catch(e){if(!state.cancelled&&version===generation)status.textContent=e.message;}}if(!state.cancelled&&!ended&&version===generation)timer=setTimeout(poll,1000);}
 state.pause=()=>{void action({action:'pause'});};
 state.stop=restore=>{state.cancelled=true;state.playing=false;clearTimeout(timer);void Promise.resolve(state.pending).catch(()=>{}).then(()=>request({action:restore?'restore':'pause'})).catch(()=>{});};
 play.addEventListener('click',()=>void action({action:'play'}));pause.addEventListener('click',state.pause);reset.addEventListener('click',()=>void action({action:'restore'}));
 for(const f of scenario.frames){const b=el('button',f.label);b.addEventListener('click',()=>void action({index:f.index}));state.buttons.push(b);samples.append(b);}
 for(const b of state.buttons)b.type='button';
 const timeline=el('div',undefined,'scenario-controls');timeline.append(clock,progress);
 controls.append(play,pause,reset);root.append(el('h3','ISS · simulated live tracking'),el('p','Historical replay · June 2026 orbital snapshot · not today’s ISS position','scenario-context'),timeline,status,controls,frames);
 const evidence=el('details',undefined,'scenario-measurement');evidence.append(el('summary','Pass measurements and prediction limits'),el('pre',JSON.stringify({measurements:scenario.measurements,sources:scenario.sources,limitations:scenario.limitations},null,2)));root.append(evidence);
 draw({utc:scenario.view.utc,playing:false});timer=setTimeout(poll,1000);
 if(scenario.satellitePlayback.autoPlay&&!document.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches)setTimeout(()=>{if(!document.hidden&&!state.cancelled)void action({action:'play'});},300);
 return {root,state};
}
