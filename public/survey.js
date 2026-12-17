import {createSurveyCost} from './survey-cost.js';
export function createSurveyUI({lock,onDetail,onLog,isLocal}){
  const $=id=>document.getElementById(id),root=$('survey-workspace'),cards=$('survey-cards');
  let seed=0,report=null,working=false,active=false;const observers=[],cost=createSurveyCost();
  const clearCards=()=>{for(const o of observers)o.disconnect();observers.length=0;cards.replaceChildren();};
  const make=(tag,text,className)=>{const el=document.createElement(tag);if(text)el.textContent=text;if(className)el.className=className;return el;};
  function drawCurve(canvas,points){
    const w=canvas.clientWidth,h=180,dpr=devicePixelRatio||1;if(!w)return;canvas.width=w*dpr;canvas.height=h*dpr;const c=canvas.getContext('2d');c.scale(dpr,dpr);
    const lo=Math.min(...points.map(p=>p[1])),hi=Math.max(...points.map(p=>p[1])),pad=Math.max((hi-lo)*.12,.0001),first=points[0][0],span=points.at(-1)[0]-first;
    c.strokeStyle='#444444';c.strokeRect(40,12,w-52,h-46);c.fillStyle='#76b900';
    for(const [t,f] of points){c.beginPath();c.arc(40+(t-first)/span*(w-52),12+(hi+pad-f)/(hi-lo+2*pad)*(h-46),1,0,Math.PI*2);c.fill();}
    c.font='10px Arial';c.fillStyle='#aaaaaa';c.fillText(`${first.toFixed(1)} d`,40,h-18);c.fillText(`${points.at(-1)[0].toFixed(1)} d`,w-55,h-18);c.fillText('Normalized flux',40,h-3);c.fillText(hi.toFixed(3),0,20);c.fillText(lo.toFixed(3),0,h-35);
  }
  async function request(body){const r=await fetch('/api/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Error(data.error||'Investigation failed.');return data;}
  function watchProgress(id){
    const controller=new AbortController();let timer;
    $('survey-progress-area').hidden=false;$('survey-progress').value=0;$('survey-progress-label').textContent='0 / 15,000 stars screened · Waiting for the agent';
    async function poll(){
      try{const response=await fetch(`/api/survey/progress?id=${encodeURIComponent(id)}`,{signal:controller.signal,cache:'no-store'});if(response.ok){const p=await response.json();if(p&&!controller.signal.aborted){$('survey-progress').value=p.screened;const phase={waiting:'Waiting for the agent',screening:'Screening light curves',refining:'Refining follow-up leads',validating:'Validating evidence',complete:'Coverage validated',failed:'Investigation incomplete'}[p.phase]||'Working';$('survey-progress-label').textContent=`${p.screened.toLocaleString()} / ${p.total.toLocaleString()} stars screened · ${p.sampleCount.toLocaleString()} measurements · ${phase}`;}}}catch{}
      if(!controller.signal.aborted)timer=setTimeout(poll,400);
    }
    timer=setTimeout(poll,100);
    return ()=>{clearTimeout(timer);controller.abort();};
  }
  async function operation(button,action){
    if(working)return;working=true;lock(true);root.setAttribute('aria-busy','true');root.querySelectorAll('button').forEach(b=>b.disabled=true);
    $('status').textContent='RUNNING';$('trace').replaceChildren(make('li',isLocal()?'Local agent is selecting and running approved scientific tools…':'Deterministic diagnostic is running scientific tools…','analysis-activity'));$('trace').setAttribute('aria-busy','true');
    $('survey-error').textContent='';const started=performance.now(),original=button.textContent;button.classList.add('survey-running');
    const update=()=>{button.textContent=`${isLocal()?'Local agent working':'Diagnostic running'} · ${((performance.now()-started)/1000).toFixed(1)} s`;};update();const timer=setInterval(update,100);
    try{await action();}catch(e){$('survey-error').textContent=e.message;onLog(null,e.message);}finally{clearInterval(timer);button.classList.remove('survey-running');button.textContent=original;working=false;root.setAttribute('aria-busy','false');$('trace').setAttribute('aria-busy','false');root.querySelectorAll('button').forEach(b=>b.disabled=false);lock(false);}
  }
  function renderCards(){
    clearCards();
    for(const target of report.targets){
      const card=make('article',null,'survey-candidate'),badge=make('small',target.triage.bucket.toUpperCase()),title=make('h3',target.id),canvas=make('canvas'),evidence=make('p',target.triage.eventCount===0?`Faint brightness fluctuations · No grouped dips · ${target.summary.spanDays.toFixed(1)} days`:`${target.triage.eventCount} dip groups · ${(target.triage.depthFraction*100).toFixed(2)}% median dip · ${target.summary.spanDays.toFixed(1)} days`,'survey-evidence');
      canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`${target.id} raw synthetic light curve; elapsed days and normalized flux`);
      const status=make('p',target.triage.eventCount===0?'A subtle fluctuation, or simply measurement noise? Run the agent to examine the evidence.':'Run the local agent to test this lead. No detailed report has been published.','survey-report');status.setAttribute('aria-live','polite');
      const run=make('button',isLocal()?'Run agent on this target ↗':'Run diagnostic on this target ↗','analysis-prompt-button');run.type='button';run.dataset.target=target.index;
      const details=make('button','Explore full plots & animation ↗','analysis-prompt-button');details.type='button';details.hidden=true;let validated=null;
      run.addEventListener('click',()=>operation(run,async()=>{
        validated=null;details.hidden=true;status.textContent='Analyzing this curve with the full period search and scientific validators…';onDetail(null,target);
        try{const response=await request({demo:'astronomy',dataset:'survey',sample:0,seed,surveyTarget:target.index,prompt:$('prompt').value});
          if(response.result?.manifest?.sha256!==target.manifest.sha256)throw Error('Target identity mismatch. Shuffle and screen the survey again.');
          validated=response.result;const r=validated;status.replaceChildren(make('strong',r.outcome),make('p',r.detected?`Photometric period ${r.period.toFixed(4)} days · depth ${(r.depth/r.baseline*100).toFixed(3)}% · ${r.events} supported events.`:`${r.events} supported events. ${r.validation.flags.join('; ')||'No convincing periodic transit was found.'}`),make('p',r.binaryFlag?'A secondary eclipse or alternating depths favor an eclipsing-star explanation.':r.outcome==='transit candidate'?'Consistent with a transit. Follow-up is needed; this is not a confirmed planet.':r.outcome==='inconclusive'?'More observations or a better model are needed before interpreting this signal.':'No detection does not rule out planets.'));
          details.hidden=false;onLog(response);onDetail(r,target);
        }catch(e){status.textContent='Analysis incomplete. Retry this target; no previous result remains valid.';throw e;}
      }));
      details.addEventListener('click',()=>{if(validated){onDetail(validated,target);$('single-observation').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});}});
      card.append(badge,title,canvas,evidence,status,run,details);cards.append(card);const observer=new ResizeObserver(()=>drawCurve(canvas,target.points));observer.observe(canvas);observers.push(observer);drawCurve(canvas,target.points);
    }
  }
  $('screen-survey').addEventListener('click',()=>operation($('screen-survey'),async()=>{
    root.dataset.phase='screening';report=null;cost.reset();clearCards();onDetail(null);$('survey-summary').textContent='Screening all 15,000 curves, refining a bounded pool of leads, and validating coverage…';
    const progressId=crypto.randomUUID(),stopWatching=watchProgress(progressId);
    try{const response=await request({demo:'astronomy',dataset:'survey',sample:0,seed,progressId,prompt:'Screen all 15,000 synthetic stellar light curves, validate full survey coverage, and publish three contrasting follow-up leads.'});report=response.result;
      if(report.seed!==seed||report.screened!==15000||!report.validated)throw Error('Survey coverage or seed mismatch. Run the survey again.');
      $('survey-summary').textContent=`${report.screened.toLocaleString()} stars screened · ${report.sampleCount.toLocaleString()} flux measurements · ${report.refined} full searches · ${(report.elapsedMs/1000).toFixed(1)} s in scientific tools. Seed ${seed}.`;
      root.dataset.phase='complete';$('survey-notice').textContent=report.notice;renderCards();cost.show(response);onLog(response);
      $('survey-progress').value=report.screened;$('survey-progress-label').textContent=`${report.screened.toLocaleString()} / 15,000 stars screened · ${report.sampleCount.toLocaleString()} measurements · Coverage validated`;
    }catch(e){root.dataset.phase='error';$('survey-summary').textContent='Survey incomplete. Retry screening; no shortlist was accepted.';$('survey-progress-label').textContent+=' · Investigation incomplete';throw e;}
    finally{stopWatching();}
  }));
  return {get active(){return active;},setVisible(value){active=value;root.hidden=!value;if(!value)$('single-observation').hidden=false;},load(nextSeed){cost.reset();root.dataset.phase='ready';$('survey-progress-area').hidden=true;$('survey-progress').value=0;seed=nextSeed;report=null;active=true;root.hidden=false;clearCards();$('single-observation').hidden=true;$('survey-error').textContent='';$('survey-summary').textContent=`15,000 synthetic stars ready · Survey seed ${seed} · Not analyzed`;$('survey-notice').textContent='Screen the survey to reveal three contrasting follow-up leads. Then run an individual analysis on each one. Every curve is synthetic; the generator includes quiet stars, transits, eclipses and ambiguous signals.';$('screen-survey').textContent=isLocal()?'Ask local agent to screen 15,000 stars ↗':'Screen 15,000 stars · diagnostic ↗';}};
}
