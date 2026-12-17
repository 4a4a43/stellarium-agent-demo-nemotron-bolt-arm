import {isolateStageGestures} from './stellarium-agent-controls.js';
import {basicCommands} from './basic-commands.js';
import {mountJournal} from './investigation-journal.js';
// An alternate shell around the existing controls and native viewer, not another agent/runtime.
import {installLens} from './lensing-lab.js';
export const isCelestialApplication=['/stellarium-agent','/celestial-app'].includes((globalThis.location?.pathname||'').replace(/\/$/,''));
const $=id=>document.getElementById(id);
const element=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text)node.textContent=text;return node;};
// Canonical registry for companion experiments. Implementation is not a device capability.
export const experimentRegistry = Object.freeze([
  [5,'star_cluster','Star Cluster Evolution','Show me how the stars of the Hyades cluster move relative to one another over time.',true],
  [6,'gravitational_lensing','Gravitational Lensing Lab','How does a massive object bend light?',true],
  [7,'gravity_playground','Gravitational Playground','What if Jupiter had twice its mass?',true,true],
  [8,'exoplanet_transits','Exoplanet Transit Lab','Could we detect an Earth-sized planet?',false],
  [9,'asteroid_deflection','Asteroid Deflection Lab','How early must we nudge an asteroid?',false],
  [10,'adaptive_optics','Adaptive Optics Lab','Why do stars twinkle and how can we correct them?',false]
].map(([number,key,title,prompt,implemented,onHold=false])=>Object.freeze({number,key,title,prompt,implemented,onHold})));

export function initCelestialApplication(){
 if(!isCelestialApplication)return;
 document.body.classList.add('celestial-app');document.title='Stellarium Agent';
 const panel=$('mission-panel'),heading=panel.querySelector('.panel-heading'),query=document.querySelector('.celestial-query-bar');
 panel.setAttribute('role','complementary');panel.setAttribute('aria-label','Stellarium Agent');
 $('investigation-title').textContent='Stellarium Agent';$('celestial-tools-close').setAttribute('aria-label','Close agent sidecar');
 heading.append($('celestial-agent-status'),$('celestial-tools-close'));
 const content=element('div','celestial-app-sidecar-content');panel.append(content);
 const group=(title,...nodes)=>{const details=element('details','celestial-app-section'),summary=element('summary',null,title);details.append(summary,...nodes);content.append(details);return details;};
 panel.insertBefore(query,content);
 const picker=element('div','celestial-app-scenario-picker'),select=$('celestial-example');
 const featured=['reveal','future-sky','mars-transfer','sunrise-year'];
 const options=new Map([...select.options].map(option=>[option.value,option]));
 select.replaceChildren(options.get(''),...featured.map((id,index)=>{
  const option=options.get(id);
  option.textContent=option.textContent.replace(/^\d+ · /,`${index+1} · `);
  return option;
 }));
 for(const entry of experimentRegistry){
  const option=element('option',null,`${entry.number} · ${entry.title}${entry.onHold?' — on hold':entry.implemented?'':' — not implemented'}`);
  option.value=entry.key;option.disabled=entry.onHold||!entry.implemented;select.append(option);
 }
 // Moving live option nodes can select Reveal even on a fresh page.
 select.value='';$('prompt').value='';
 select.setAttribute('aria-describedby','celestial-example-help');
 picker.append(select.labels[0],select,$('celestial-example-help'));
 query.querySelector('.celestial-query-row').before(picker);
 const command=element('select'), label=element('label',null,'Basic Stellarium commands');
 command.id='celestial-command';label.htmlFor=command.id;
 command.append(new Option('Choose a command to edit…',''),...basicCommands.map(text=>new Option(text,text)));
 const commands=element('div','celestial-app-scenario-picker');commands.append(label,command);picker.after(commands);
 const help=$('celestial-example-help'),defaultHelp=help.textContent;
 command.addEventListener('change',()=>{
  const text=command.value;if(!text)return;
  const previous=select.value;select.value='';select.dispatchEvent(new CustomEvent('command-draft',{detail:{previous}}));
  help.textContent=defaultHelp;$('prompt').value=text;$('prompt').dispatchEvent(new Event('input'));
 });
 select.addEventListener('change',e=>{if(!['command-draft','command-ask'].includes(e.detail))command.value='';});
 document.addEventListener('celestial-home',()=>{command.value='';});
 mountJournal(content);
 const scenarios=group('Investigations & observing context',$('celestial-controls'),$('celestial-question-help'));
 scenarios.id='celestial-app-investigations';
 const welcome=element('p','celestial-app-welcome','Ask a question or choose an investigation to begin.');content.append(welcome,$('celestial-results'),$('celestial-export'));
 const mission=group('Mars mission',$('mars-launch-options'),$('celestial-mars-controls-panel'),$('celestial-mars-details'));mission.id='celestial-app-mission';mission.open=true;
 const activity=group('Activity log',panel.querySelector('.workflow-title'),$('trace'));activity.id='celestial-app-activity';
 const usage=group('Local AI usage',$('celestial-cost-panel'));usage.id='celestial-app-usage';
 const diagnostics=group('Viewer details',...document.querySelectorAll('.celestial-runtime-details'),$('controller-note'));diagnostics.id='celestial-app-diagnostics';
 const runtime=document.querySelector('.nv-runtime');runtime.classList.add('celestial-app-agent-runtime');panel.append(runtime);
 const sync=()=>{const state=$('status').textContent.trim().toUpperCase();$('celestial-agent-status').dataset.state=state.toLowerCase();mission.hidden=[$('mars-launch-options'),$('celestial-mars-controls-panel'),$('celestial-mars-details')].every(n=>n.hidden);welcome.hidden=!$('celestial-results').hidden||!mission.hidden||state==='RUNNING';};
 const observer=new MutationObserver(sync);for(const id of ['mars-launch-options','celestial-mars-controls-panel','celestial-mars-details','celestial-results'])observer.observe($(id),{attributes:true,attributeFilter:['hidden']});observer.observe($('status'),{childList:true,subtree:true,characterData:true});sync();

 const footer=element('footer','celestial-app-footer');footer.id='celestial-app-footer';
 const toggle=$('celestial-tools-toggle');
 footer.append($('device-summary'),$('celestial-home'),$('celestial-expand'));panel.append(footer);
 document.body.append(toggle);
 const status=element('div','celestial-app-status');status.setAttribute('aria-label','Planetarium status');status.append($('celestial-connection'),$('celestial-mouse-help'),$('celestial-start'));$('celestial-workspace').append(status);
 $('celestial-question-slot').querySelector('label').textContent='Ask your local agent';
 $('prompt').rows=4;$('prompt').setAttribute('aria-label','Research question for the local astronomy agent');
 const gravity=installGravity(select),lens=installLens(select,experimentRegistry.find(entry=>entry.key==='gravitational_lensing'));return lock=>select.value==='gravitational_lensing'?lens(lock):gravity(lock);
}

// Only same-origin, allowlisted run operations; never follow a URL from a job.
export function gravityClient(request=fetch, wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 const base='/api/experiments/gravity'; let active=null;
 async function api(url,method,body){
  const response=await request(url,{method,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),
   ...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data)throw Error(data?.error||`Local gravity backend unavailable (HTTP ${response.status}).`);
  return data;
 }
 function stop(job){return job.stop??=api(job.url,'DELETE').catch(error=>{job.stop=null;throw error;});}
 return {
  async cancel(){if(active){active.cancel=true;if(active.url)await stop(active);}},
  async run(input,progress){
   if(active)throw Error('Gravity run already active.');
   const job=active={cancel:false};
   try{
    const {runId}=await api(base,'POST',input);
    if(typeof runId!=='string'||!/^[-\w]{1,128}$/.test(runId))throw Error('Invalid local gravity run ID.');
    job.url=`${base}/${runId}`;
    for(let i=0;i<300;i++){
     if(job.cancel)await stop(job);
     const state=await api(job.url,'GET');
     if(state.status==='completed')return {runId,result:state.result};
     if(state.status==='cancelled')throw new DOMException('Gravity run cancelled.','AbortError');
     if(!['queued','running'].includes(state.status)){job.url=null;throw Error(state.error||'Unexpected gravity run status.');}
     progress(state.progress);await wait(500);
    }
    throw Error('Local gravity run timed out.');
   }catch(error){if(job.url&&!job.stop&&error.name!=='AbortError')await stop(job).catch(()=>{});throw error;}
   finally{active=null;}
  }
 };
}
const validPoint=p=>p&&typeof p.body==='string'&&typeof p.variant==='string'&&[p.xAU,p.yAU,p.tDays].every(Number.isFinite);
export function gravityCSV(paths){
 const label=s=>'"'+(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
 return ['body,variant,xAU,yAU,tDays',...paths.map(p=>{
  if(!validPoint(p))throw Error('Invalid trajectory sample.');
  return [label(p.body),label(p.variant),p.xAU,p.yAU,p.tDays].join(',');
 })].join('\r\n');
}


// Render numeric samples only. Canvas output has no markup or external resources.
function gravityPlot(parent,title,xLabel,yLabel,series,equalScale=false){
 const figure=element('figure'),chart=element('canvas'),caption=element('figcaption',null,title);
 chart.width=600;chart.height=365+Math.ceil(series.length/2)*20;chart.setAttribute('role','img');chart.setAttribute('aria-label',`${title}: ${yLabel} against ${xLabel}`);
 const ctx=chart.getContext('2d'),colors=['#78dcff','#ffc979','#cda9ff','#8bdf97','#ff9cab','#e7e67d'];
 let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
 for(const {points} of series)for(const [x,y] of points){xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);}
 if(!Number.isFinite(xmin)){parent.append(element('p',null,`${title}: no samples returned.`));return;}
 const w=480,h=260,left=92,top=43;
 let dx=xmax-xmin||1,dy=ymax-ymin||(equalScale?1:1e-12);
 if(equalScale){const scale=Math.max(dx/w,dy/h);dx=w*scale;dy=h*scale;}
 const x0=(xmin+xmax-dx)/2,y0=(ymin+ymax-dy)/2;
 ctx.fillStyle='#151b21';ctx.fillRect(0,0,chart.width,chart.height);ctx.fillStyle='#eef3f6';ctx.font='17px sans-serif';ctx.fillText(title,12,23);
 ctx.strokeStyle='#89969d';ctx.strokeRect(left,top,w,h);ctx.font='14px sans-serif';
 const num=n=>Number(n.toPrecision(3)).toString();
 ctx.fillText(num(x0),left,top+h+22);ctx.textAlign='right';ctx.fillText(num(x0+dx),left+w,top+h+22);ctx.textAlign='left';
 ctx.fillText(num(y0+dy),4,top+10);ctx.fillText(num(y0),4,top+h);ctx.fillText(yLabel,4,top+h/2);ctx.fillText(xLabel,left+w/2-24,top+h+34);
 const legend=element('ul','gravity-legend');
 for(const [i,{label,points,dashed,colorIndex}] of series.entries()){
  const color=colors[(colorIndex??i)%colors.length];ctx.strokeStyle=color;ctx.lineWidth=2.5;ctx.setLineDash(dashed?[7,4]:[]);ctx.beginPath();
  for(const [j,[x,y]] of points.entries()){const px=left+(x-x0)*w/dx,py=top+h-(y-y0)*h/dy;if(!j)ctx.moveTo(px,py);else ctx.lineTo(px,py);}ctx.stroke();
  const key=`${dashed?'┄':'━'} ${label}`;ctx.fillStyle=color;ctx.fillText(key,12+(i%2)*293,355+Math.floor(i/2)*20,282);
  const item=element('li',null,key);item.style.color=color;legend.append(item);
 }
 figure.append(caption,chart,legend);parent.append(figure);return chart;
}
function download(blob,name){
 if(!blob)return;const a=element('a'),url=URL.createObjectURL(blob);a.download=name;a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function detail(parent,title,data){const d=element('details');d.append(element('summary',null,title),element('pre',null,JSON.stringify(data??'Not reported',null,2)));parent.append(d);}
function showGravityResult(parent,request,{runId,result}){
 const sim=result?.simulation;
 if(!Array.isArray(sim?.paths)||!sim.paths.length||!sim.paths.every(validPoint))throw Error('The backend returned no valid computed trajectories.');
 const groups=new Map(),bodies=new Map();
 for(const p of sim.paths){const id=JSON.stringify([p.body,p.variant]);if(!bodies.has(p.body))bodies.set(p.body,bodies.size);
  if(!groups.has(id))groups.set(id,{label:`${p.body} · ${p.variant}`,dashed:p.variant!=='baseline',colorIndex:bodies.get(p.body),points:[]});groups.get(id).points.push([p.xAU,p.yAU]);}
 const orbit=gravityPlot(parent,'Computed orbital paths','x (AU)','y (AU)',[...groups.values()],true);
 const drift=[];
 for(const [variant,d] of Object.entries(sim.diagnostics??{}))for(const [index,[key,label]] of [['energyRelativeDrift','Energy'],['lzRelativeDrift','Angular momentum']].entries()){
  const points=(d?.conservation??[]).filter(p=>Number.isFinite(p?.tDays)&&Number.isFinite(p[key])).map(p=>[p.tDays,p[key]]);
  if(points.length)drift.push({label:`${label} · ${variant}`,points,dashed:variant!=='baseline',colorIndex:index});
 }
 const cons=gravityPlot(parent,'Conservation of the massive pair','Time (days)','Δ / |initial|',drift);
 const interpretation=`Solid paths show baseline masses; dashed paths show the hypothetical case. `+
  (drift.length?`The largest sampled absolute fractional drift across the displayed series is ${drift.reduce((m,s)=>s.points.reduce((n,p)=>Math.max(n,Math.abs(p[1])),m),0).toExponential(2)}. `:'No conservation series was reported. ')+
  'Drift measures numerical consistency, not agreement with the real Solar System. These trajectories are not a forecast.';
 parent.append(element('h4',null,'Local interpretation'),element('p',null,interpretation));
 const {jpeg,...reference}=result.reference??{};
 if(reference.viewSupported&&reference.status==='verified'&&jpeg){const fig=element('figure'),img=element('img');img.src='data:image/jpeg;base64,'+jpeg;img.alt='Jupiter in the verified native Stellarium view';img.style.maxWidth='100%';fig.append(img,element('figcaption',null,reference.label+' — '+reference.qualification));parent.append(fig);}
 else parent.append(element('p',null,'Jupiter reference unavailable: '+(reference.reason??'No verified native image.')));
 detail(parent,'Observed/reference context · local Stellarium',reference);detail(parent,'Local tool trace',result.trace);
 detail(parent,'Measured benchmark',sim.benchmark);detail(parent,'Model, units and diagnostics',{method:sim.method,epoch:sim.epoch,frame:sim.frame,units:sim.units,device:sim.device,inputs:sim.inputs,diagnostics:sim.diagnostics});
 const exports=element('div','gravity-exports');parent.append(exports);
 const action=(title,fn)=>{const b=element('button',null,title);b.type='button';b.onclick=fn;exports.append(b);};
 action('Export JSON',()=>download(new Blob([JSON.stringify({runId,request,result,interpretation},null,2)],{type:'application/json'}),'gravity-run.json'));
 action('Export trajectories CSV',()=>download(new Blob([gravityCSV(sim.paths)],{type:'text/csv;charset=utf-8'}),'gravity-paths.csv'));
 for(const [name,canvas] of [['paths',orbit],['conservation',cons]])if(canvas)action(`Export ${name} PNG`,()=>canvas.toBlob(blob=>download(blob,`gravity-${name}.png`),'image/png'));
}
// Interpolate within adjacent returned samples only; never extrapolate an orbit.
export function orbitSample(points, day){
 const i=points.findIndex(p=>p.tDays>=day), b=points[i<0?points.length-1:i], a=points[Math.max(0,i-1)];
 const f=i<=0||a===b?1:Math.max(0,(day-a.tDays)/(b.tDays-a.tDays));
 return {xAU:a.xAU+(b.xAU-a.xAU)*f,yAU:a.yAU+(b.yAU-a.yAU)*f};
}
function orbitPlayback(stage,sim){
 const svg=(tag,attrs,parent)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);parent.append(n);return n;};
 const title=element('h2',null,'Jupiter’s gravity playground'), legend=element('p',null,'Baseline: solid trail + ring   ·   Modified: dashed trail + dot');
 const chart=document.createElementNS('http://www.w3.org/2000/svg','svg');chart.setAttribute('aria-label','Computed planar orbital paths in AU');chart.setAttribute('role','img');
 const controls=element('div','orbit-controls'),toggle=element('button'),replay=element('button',null,'Replay'),range=element('input'),clock=element('output');
 toggle.type=replay.type='button';range.type='range';range.setAttribute('aria-label','Simulation day');range.step='any';controls.append(toggle,replay,range,clock);
 stage.replaceChildren(element('strong',null,'COMPUTED SIMULATION  /  07'),title,legend,chart,controls,element('p',null,`Only the returned interval is drawn: slow bodies trace partial arcs. The Earth analogue and numbered tracers represent the ${sim.tracerCount??'simulated'} massless tracers. Positions interpolate between samples; overlapping cases are not separated artificially.`));
 const colors=['#ffcf64','#ff9973','#79cbff','#97e2ac','#ce9fff','#f1a6ca'];const groups=new Map(),bodies=new Map();
 for(const pt of sim.paths){const key=JSON.stringify([pt.body,pt.variant]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(pt);if(!bodies.has(pt.body))bodies.set(pt.body,colors[bodies.size%colors.length]);}
 const tracks=[...groups.values()].map(points=>{points.sort((a,b)=>a.tDays-b.tDays);const {body,variant}=points[0],color=bodies.get(body),base=variant==='baseline';
  const path=svg('polyline',{fill:'none',stroke:color,'stroke-width':base?3:1.4,'stroke-opacity':base?.48:1,'stroke-dasharray':base?'none':'5 4'},chart);
  return {points,body,variant,color,base,path};});
 for(const t of tracks){t.dot=svg('circle',{'data-body':t.body,'data-variant':t.variant,r:t.base?6:3,fill:t.base?'none':t.color,stroke:t.color,'stroke-width':1.8},chart);}
 for(const t of tracks.filter(t=>t.base)){t.label=svg('text',{fill:t.color,'paint-order':'stroke',stroke:'#0a101c','stroke-width':3},chart);t.label.textContent=t.body;}
 const start=Math.max(...tracks.map(t=>t.points[0].tDays)),end=Math.min(...tracks.map(t=>t.points.at(-1).tDays));if(!(end>start))throw Error('No shared playback interval.');
 range.min=start;range.max=end;const radius=sim.paths.reduce((m,p)=>Math.max(m,Math.abs(p.xAU),Math.abs(p.yAU)),0)||1;
 let day=start,frame=0,last=0,playing=false;
 function draw(){const w=chart.clientWidth,h=chart.clientHeight;if(w<1||h<1)return;chart.setAttribute('viewBox',`0 0 ${w} ${h}`);const scale=Math.max(1,Math.min(w-52,h-46)/2)/radius;
  const x=p=>w/2+p.xAU*scale,y=p=>h/2-p.yAU*scale;
  for(const t of tracks){const now=orbitSample(t.points,day),trail=t.points.filter(p=>p.tDays<day);t.path.setAttribute('points',[...trail,now].map(p=>`${x(p)},${y(p)}`).join(' '));t.dot.setAttribute('cx',x(now));t.dot.setAttribute('cy',y(now));
   if(t.label){const right=x(now)>w*.65;t.label.setAttribute('text-anchor',right?'end':'start');t.label.setAttribute('x',x(now)+(right?-9:9));t.label.setAttribute('y',y(now)-7);}}
  range.value=day;clock.textContent=`Day ${day.toFixed(1)} / ${end}`;toggle.textContent=playing?'Pause':'Play';}
 function stop(){playing=false;cancelAnimationFrame(frame);draw();}
 function tick(ms){if(!playing)return;if(last)day=Math.min(end,day+(ms-last)*(end-start)/24000);last=ms;if(day>=end){stop();return;}draw();frame=requestAnimationFrame(tick);}
 function play(){stop();if(day>=end)day=start;last=0;playing=true;draw();frame=requestAnimationFrame(tick);}
 toggle.onclick=()=>playing?stop():play();replay.onclick=()=>{day=start;play();};range.oninput=()=>{day=range.valueAsNumber;stop();};
 const observer=new ResizeObserver(draw);observer.observe(chart);draw();if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play();
 return ()=>{cancelAnimationFrame(frame);playing=false;observer.disconnect();};
}
function installGravity(select){
 const panel=element('section','gravity-panel'),heading=element('h3',null,'Hypothetical/computed simulation'),output=element('div');
 const stage=element('section','orbit-stage');stage.setAttribute('aria-label','Computed simulation viewport');
 const viewport=document.querySelector('.celestial-viewport');viewport.append(stage);document.querySelector('.celestial-app-sidecar-content').prepend(panel);panel.hidden=stage.hidden=true;
 let dispose=null;function resetStage(text){dispose?.();dispose=null;stage.replaceChildren(element('strong',null,'COMPUTED SIMULATION  /  07'),element('h2',null,'Jupiter’s gravity playground'),element('p',null,text));}
 isolateStageGestures(stage);
 const controls=element('div','gravity-inputs'),preset=element('select'),seed=element('input');
 for(const value of ['small','medium'])preset.append(new Option(value,value));seed.type='number';seed.min='0';seed.max='2147483647';seed.step='1';seed.value='1';seed.required=true;
 for(const [text,input] of [['Workload',preset],['Reproducibility seed',seed]]){const label=element('label',null,text);label.append(input);controls.append(label);}
 const message=element('p'),meter=element('progress'),cancel=element('button',null,'Cancel gravity run');message.setAttribute('role','status');meter.max=1;meter.setAttribute('aria-label','Gravity run progress');cancel.type='button';
 panel.append(heading,element('p',null,'Run settings, native Jupiter reference and numerical diagnostics.'),controls,message,meter,cancel,output);cancel.hidden=meter.hidden=true;
 const ready='Requires a supported local compute backend and model. Availability is checked when you ask.';
 const help=$('celestial-example-help'),originalHelp=help.textContent,client=gravityClient();let visible=false;
 function sync(){const active=select.value==='gravity_playground';if(!active&&!visible)return;visible=active;
  resetStage('Choose Ask local agent to compute the orbital paths.');panel.hidden=stage.hidden=!active;document.body.classList.toggle('gravity-selected',active);output.replaceChildren();message.textContent=ready;
  if(active){$('prompt').value=experimentRegistry.find(entry=>entry.key==='gravity_playground').prompt;help.textContent='Edit the Jupiter mass question, then choose Ask local agent.';}
  else if(!select.value)help.textContent=originalHelp;
 }
 select.addEventListener('change',sync);document.addEventListener('celestial-home',sync);
 cancel.onclick=async()=>{cancel.disabled=true;message.textContent='Cancelling…';try{await client.cancel();}catch(e){message.textContent=`Cancellation not confirmed: ${e.message}`;}};
 window.addEventListener('pagehide',()=>{void client.cancel().catch(()=>{});});
 return async function ask(lock){
  const input={prompt:$('prompt').value.trim(),preset:preset.value,seed:seed.valueAsNumber};
  output.replaceChildren();if(!seed.reportValidity()||!input.prompt||input.prompt.length>2000){message.textContent='Enter a question (1–2000 characters) and a whole-number seed within range.';return;}
  resetStage('Computing the baseline and modified paths…');lock(true);cancel.hidden=meter.hidden=false;cancel.disabled=false;meter.value=0;message.textContent='Checking local model and compute capability…';
  try{const report=await client.run(input,n=>{if(Number.isFinite(n)&&!cancel.disabled){meter.value=Math.min(1,Math.max(0,n));message.textContent=`Running · ${Math.round(meter.value*100)}%`;}});
   if(!visible)return;showGravityResult(output,input,report);dispose=orbitPlayback(stage,report.result.simulation);if(innerWidth<=900&&document.body.classList.contains('celestial-tools-open'))$('celestial-tools-close').click();message.textContent='Gravity simulation complete.';
  }catch(e){resetStage(e.name==='AbortError'?'Run cancelled.':'No computed paths available.');output.replaceChildren();message.textContent=e.name==='AbortError'?e.message:`Gravity run unavailable or failed: ${e.message}`;}
  finally{cancel.hidden=meter.hidden=true;lock(false);}
 };
}
