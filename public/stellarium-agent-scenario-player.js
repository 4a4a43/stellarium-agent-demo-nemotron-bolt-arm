import {journalRun} from './investigation-journal.js';
import {createRealObservationUI} from './real-observations.js';
import {createSatelliteUI} from './stellarium-agent-satellite.js';
import {createFutureSkyUI} from './stellarium-agent-future-sky.js';
import {createSunriseUI} from './stellarium-agent-sunrise.js';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
let active=null;
export const scenarioContinuation=()=>active?{scenarioToken:active.token}:{};
export const hasActiveScenario=()=>Boolean(active);
export function dismissScenarioForHome(){if(active?.dismissForHome){active.dismissForHome();active=null;}}
export function pauseScenario(){if(active?.continuous||active?.future){active.pause();return;}if(active){active.epoch++;active.playing=false;active.play.textContent='Play scenes';active.play.setAttribute('aria-pressed','false');}}
export function scenarioInvestigating(value){if(!active)return;if(value)pauseScenario();active.investigating=value;for(const button of active.buttons||[])button.disabled=value||Boolean(active.pending);}
export const scenarioBusy=()=>Boolean(active&&(active.playing||active.pending));
// Detach synchronously; the caller owns awaiting (and retrying) this token's restore.
export function releaseScenario({home=false}={}){
 const old=active;if(!old)return;active=null;
 old.playing=false;old.cancelled=true;old.detach?.();
 return async()=>{await Promise.resolve(old.pending).catch(()=>{});
  if(home)return; // Home pauses/restores the current host session, not a stale token.
  const r=await fetch('/api/celestial/scenario',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:old.token,action:'restore'})});
  const data=await r.json();if(!r.ok)throw Error(data.error||'Starting sky could not be restored.');return data;};
}
export function stopScenario(restore=false){
 const old=active;if(!old)return;if(old.future||old.continuous){active=null;old.stop(restore);return;}old.playing=false;old.cancelled=true;active=null;
 if(restore)void Promise.resolve(old.pending).catch(()=>{}).then(()=>fetch('/api/celestial/scenario',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:old.token,action:'restore'})})).catch(()=>{});
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseScenario();});
export function renderScenario(scenario){
 stopScenario();if(scenario.id==='sunrise-year'){const ui=createSunriseUI(scenario);active=ui.state;return ui.root;}if(scenario.satellitePlayback){const ui=createSatelliteUI(scenario);active=ui.state;return ui.root;}if(scenario.futureSky){const ui=createFutureSkyUI(scenario);active=ui.state;return ui.root;}const root=el('section',undefined,'celestial-scenario');root.setAttribute('aria-label','Prepared STEM scenario');
 const title=el('h3',scenario.title),intro=el('p','Actual native scenes · simulated time · no model call per playback step','scenario-context'),status=el('p',undefined,'scenario-scene-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const caption=el('p',scenario.frames[scenario.activeIndex??0].caption),controls=el('div',undefined,'scenario-controls'),play=el('button','Play scenes'),pause=el('button','Pause'),reset=el('button','Reset to starting sky'),buttons=el('div',undefined,'scenario-scenes');play.type=pause.type=reset.type='button';play.setAttribute('aria-pressed','false');
 const journal=scenario.id==='reveal'?journalRun():null;let replayValidated=false;
 const state={token:scenario.playbackId,index:scenario.activeIndex??0,playing:false,cancelled:false,epoch:0,pending:null,play};active=state;
 const text=view=>{status.textContent=view.restored?'Returned to starting sky · '+view.utc:(scenario.frames[state.index].label+' · '+(view.location?.planet||'Earth')+' · '+(view.utc||''));};text(scenario.view);
 const all=[];for(const frame of scenario.frames){const b=el('button',frame.label);b.type='button';b.setAttribute('aria-pressed',String(frame.index===state.index));b.addEventListener('click',()=>{state.epoch++;state.playing=false;void step(frame.index);});buttons.append(b);all.push(b);}
 const updateButtons=()=>{for(const [i,b]of all.entries())b.setAttribute('aria-pressed',String(i===state.index));play.textContent=state.playing?'Playing…':'Play scenes';play.setAttribute('aria-pressed',String(state.playing));};
 state.buttons=[...all,reset,play,pause];
 async function request(body){
  if(state.investigating)throw Error('Wait for the current scene adjustment to finish.');
  document.dispatchEvent(new Event('celestial-scenario-changing'));
  for(const b of [...all,reset,play])b.disabled=true;root.setAttribute('aria-busy','true');state.pending=fetch('/api/celestial/scenario',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:state.token,...body})});
  try{const r=await state.pending,data=await r.json();if(!r.ok)throw Error(data.error||'Scene could not be applied.');return data;}
  finally{for(const b of [...all,reset,play])b.disabled=Boolean(state.investigating);root.removeAttribute('aria-busy');state.pending=null;}
 }
 async function step(index){if(state.cancelled)return false;try{const view=await request({index});if(state.cancelled)return false;state.index=index;caption.textContent=scenario.frames[index].caption;text(view);updateButtons();return true;}catch(e){state.playing=false;status.textContent=e.message;updateButtons();return false;}}
 play.addEventListener('click',async()=>{if(state.investigating||state.playing||state.cancelled)return;state.playing=true;if(journal){replayValidated=journal.replay()||replayValidated;journal.playback(true);}const epoch=++state.epoch;updateButtons();let next=state.index>=scenario.frames.length-1?0:state.index+1;while(epoch===state.epoch&&state.playing&&!state.cancelled&&next<scenario.frames.length){if(!await step(next++))break;if(replayValidated&&epoch===state.epoch&&next===scenario.frames.length)journal.end('reveal',next);await new Promise(r=>setTimeout(r,scenario.id==='satellite'?600:2200));}if(epoch===state.epoch){state.playing=false;updateButtons();}});
 pause.addEventListener('click',()=>{journal?.playback(false);state.epoch++;state.playing=false;updateButtons();});
 reset.addEventListener('click',async()=>{state.epoch++;state.playing=false;try{const view=await request({action:'restore'});journal?.fail(true);state.index=-1;caption.textContent='Starting Earth observer, UTC, display settings and viewpoint restored. Select a scene to explore again.';text(view);updateButtons();}catch(e){status.textContent=e.message;}});
 controls.append(play,pause,reset);root.append(title,intro,status,caption,controls,buttons);
 if(scenario.id==='exoplanets'){const evidence=createRealObservationUI({token:state.token,onLocate:()=>{state.epoch++;state.playing=false;return step(2);}});root.append(evidence);}
 for(const m of scenario.measurements){const d=el('details',undefined,'scenario-measurement');d.append(el('summary',m.name),el('pre',typeof m.value==='string'?m.value:JSON.stringify(m.value,null,2)));root.append(d);}
 const evidence=el('details',undefined,'scenario-measurement');evidence.append(el('summary','Offline catalogs, preset hashes and plugin versions'),el('pre',JSON.stringify({sources:scenario.sources,plugins:scenario.plugins},null,2)));root.append(evidence);return root;
}
