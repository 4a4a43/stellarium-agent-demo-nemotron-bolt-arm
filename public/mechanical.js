import {calculateHoist,HOIST_DEFAULTS} from './mechanical-model.js';
import {createLocalCost} from './local-cost.js';

const controls=[
 ['stallTorque','Motor stall torque','N·m',0.05,2,0.05,0.6],
 ['noLoadRpm','Motor no-load speed','rpm',30,600,10,240],
 ['ratio','Gear reduction','20-tooth driver',2,5,1,3],
 ['mass','Load mass','kg',0.5,8,0.5,2],
 ['drumRadius','Drum radius','cm',2,8,0.5,4],
 ['targetHeight','Target height','m',0.2,1.8,0.1,1.2],
 ['efficiency','Transmission efficiency','%',50,100,1,85]
];
function gearPath(teeth,radius){
 const points=[];
 for(let tooth=0;tooth<teeth;tooth++)for(const [phase,r]of [[-.5,radius-5],[-.26,radius+5],[.26,radius+5],[.5,radius-5]]){
  const a=(tooth+phase)*2*Math.PI/teeth;points.push([Math.cos(a)*r,Math.sin(a)*r]);
 }
 return points.map(([x,y],i)=>(i?'L':'M')+x.toFixed(3)+' '+y.toFixed(3)).join(' ')+'Z';
}
export function createMechanicalBench(){
 const $=id=>document.getElementById('mech-'+id),form=$('inputs');
 const cost=createLocalCost({prefix:'mechanical',scope:'agent run',resetLabel:'Reset motion',readyText:'Ask the local agent to compare lifting designs. Actual model tokens will appear here. Manual motion adds no tokens.'});
 let model=null,elapsed=0,playing=false,visible=false,frame=null,lastAt=0,agentBusy=false,report=null;
 for(const [id,title,unit,min,max,step,value]of controls){
  const label=document.createElement('label');label.htmlFor='mech-input-'+id;
  const name=document.createElement('span');name.textContent=title;
  const units=document.createElement('small');units.textContent=unit;
  let input;
  if(id==='ratio'){
   input=document.createElement('select');
   for(let ratio=2;ratio<=5;ratio++){const o=document.createElement('option');o.value=ratio;o.textContent=ratio+':1 · 20 / '+20*ratio+' teeth';input.append(o);}
  }else{input=document.createElement('input');input.type='number';input.min=min;input.max=max;input.step=step;input.required=true;}
  input.id='mech-input-'+id;input.value=value;input.addEventListener('input',configure);
  label.append(name,units,input);form.append(label);
 }
 $('drawing').innerHTML=`<svg viewBox="0 0 1100 610" role="img" aria-labelledby="mech-svg-title mech-svg-desc">
 <title id="mech-svg-title">Motor, two meshing gears and a winch lifting a load</title>
 <desc id="mech-svg-desc">Labeled drive-train schematic. A small motor gear drives a larger output gear. The coupled winch pulls a suspended load upward. A virtual height sensor stops the motor at the target. Component positions and sizes are illustrative.</desc>
 <defs>
  <linearGradient id="mech-metal" x2="0" y2="1"><stop stop-color="#737a7d"/><stop offset=".48" stop-color="#343b3e"/><stop offset="1" stop-color="#191f21"/></linearGradient>
  <linearGradient id="mech-motor-metal"><stop stop-color="#20282b"/><stop offset=".5" stop-color="#606a6d"/><stop offset="1" stop-color="#30383b"/></linearGradient>
  <pattern id="mech-grid" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" fill="none" stroke="#202526" stroke-width="1"/></pattern>
 </defs>
 <rect width="1100" height="610" fill="#101415"/><rect width="1100" height="610" fill="url(#mech-grid)"/>
 <path d="M40 550H1060" stroke="#596264" stroke-width="3"/><path d="M45 558H1055" stroke="#252d2e" stroke-width="10"/>
 <g fill="#aeb7ba" font-family="Arial,sans-serif" font-size="14">
  <text x="50" y="40" fill="#e4e9e9" font-size="18">MOTOR → GEAR REDUCTION → WINCH → LOAD</text>
  <text x="50" y="64">Drive-train schematic · components separated for clarity · geometry is not a manufacturing drawing</text>
 </g>
 <g id="mech-motor-housing">
  <path d="M86 337L74 365H203L191 337" fill="#495255" stroke="#7d898b"/>
  <rect x="76" y="240" width="128" height="98" rx="16" fill="url(#mech-motor-metal)" stroke="#98a2a4"/>
  <g stroke="#263033" stroke-width="6"><path d="M96 250V327M110 250V327M124 250V327M138 250V327M152 250V327"/></g>
  <rect x="194" y="273" width="47" height="34" fill="url(#mech-metal)" stroke="#bbc2c4"/>
  <rect x="109" y="218" width="57" height="23" fill="#384348" stroke="#778487"/>
  <path d="M137 218V177H85" fill="none" stroke="#76b900" stroke-width="3"/>
 </g>
 <g transform="translate(240 290)"><g id="mech-driver"><path id="mech-driver-outline" fill="url(#mech-metal)" stroke="#c7d0d2" stroke-width="1.5"/>
  <circle r="23" fill="#20292b" stroke="#929ea1"/><path d="M0-19V19M-19 0H19" stroke="#76b900" stroke-width="5"/>
  <circle r="8" fill="#bec6c8" stroke="#202728" stroke-width="3"/></g></g>
 <g id="mech-driven-position"><g id="mech-driven"><path id="mech-driven-outline" fill="url(#mech-metal)" stroke="#c7d0d2" stroke-width="1.5"/>
  <circle id="mech-driven-rim" fill="#1b2528" stroke="#667478" stroke-width="3"/>
  <g id="mech-driven-spokes" stroke="#687679" stroke-width="12"/>
  <circle r="25" fill="#38484d" stroke="#bbc6c8" stroke-width="3"/><circle r="11" fill="#76b900"/>
 </g></g>
 <path id="mech-coupling" fill="none" stroke="#8ca276" stroke-width="3" stroke-dasharray="8 6"/>
 <g transform="translate(850 200)">
  <rect x="-68" y="58" width="136" height="30" fill="#3e494c" stroke="#879497"/>
  <rect x="-51" y="-57" width="102" height="114" fill="url(#mech-motor-metal)" stroke="#839194"/>
  <g stroke="#253235" stroke-width="3"><path d="M-42-48V48M-29-48V48M-16-48V48M-3-48V48M10-48V48M23-48V48M36-48V48"/></g>
  <g id="mech-drum"><circle r="55" fill="#263437" stroke="#b1bdbf" stroke-width="4"/><circle r="39" fill="#182123" stroke="#75888c"/>
   <path d="M0-36V36M-36 0H36" stroke="#74888d" stroke-width="4"/><circle r="10" fill="#76b900"/>
  </g>
 </g>
 <path id="mech-rope" d="M905 200V500" stroke="#c5cecf" stroke-width="4"/>
 <g id="mech-load"><path d="M905 0V10M888 10H922" fill="none" stroke="#b3bec0" stroke-width="3"/>
  <rect x="873" y="12" width="64" height="45" rx="3" fill="#4c5b60" stroke="#bcc9cc" stroke-width="2"/>
  <path d="M882 22H928M882 46H928" stroke="#6d7d83" stroke-width="3"/><text id="mech-load-label" x="905" y="40" text-anchor="middle" fill="#fff" font-size="15" font-family="Arial,sans-serif"/>
 </g>
 <path d="M1032 325V530M1023 522H1041M1023 422H1041M1023 322H1041" stroke="#5e7479" stroke-width="2"/>
 <g fill="#9dadaf" font-size="13" font-family="Arial,sans-serif"><text x="1045" y="526">0 m</text><text x="1045" y="426">1 m</text><text x="1045" y="326">2 m</text></g>
 <g id="mech-target"><path d="M758 0H1032" stroke="#76b900" stroke-dasharray="7 6" stroke-width="2"/>
  <rect x="970" y="-16" width="44" height="32" rx="3" fill="#283b20" stroke="#9ac956"/>
  <circle id="mech-sensor-light" cx="982" cy="0" r="5" fill="#586b4d"/><path d="M969-5L944-15V15L969 5" fill="#76b900" opacity=".17"/>
 </g>
 <g font-family="Arial,sans-serif" font-size="15" fill="#e8eeee">
  <text x="76" y="401">01 · DC motor</text><text x="76" y="425" id="mech-motor-label" fill="#a7b7ba" font-size="14"/>
  <text x="220" y="132">02 · Driver gear</text><text x="220" y="155" fill="#a7b7ba" font-size="14">20 teeth · clockwise</text>
  <text x="600" y="95">03 · Output gear</text><text x="600" y="118" id="mech-gear-label" fill="#a7b7ba" font-size="14"/>
  <text x="774" y="80">04 · Winch drum</text><text x="774" y="103" id="mech-drum-label" fill="#a7b7ba" font-size="14"/>
  <text x="722" y="589">05 · Load</text><text x="891" y="589">06 · Height sensor</text>
  <text x="52" y="589" fill="#a7b7ba" font-size="14">07 · Controller: stop motor when target height is reached</text>
 </g></svg>`;
 const run=$('run'),pause=$('pause');
 function setInputs(values){
  for(const [id]of controls)$('input-'+id).value=id==='efficiency'?values[id]*100:id==='drumRadius'?Number((values[id]*100).toFixed(1)):values[id];configure();
 }
 function lockBench(value){
  agentBusy=value;$('design').disabled=value;$('agent-thinking').hidden=!value;$('agent-panel').setAttribute('aria-busy',String(value));
  for(const field of form.querySelectorAll('input,select'))field.disabled=value;
  for(const button of document.querySelectorAll('[data-mech-preset]'))button.disabled=value;
  $('reset').disabled=value;run.disabled=value||!model||model.stalled;pause.disabled=true;
 }
 function renderEvents(events){
  $('agent-events').replaceChildren(...events.map(event=>{const li=document.createElement('li');li.textContent=(event.status==='rejected'?'Correction: ':'')+event.detail;return li;}));
 }
 function renderReport(result){
  const root=$('agent-result');root.replaceChildren();root.hidden=false;
  for(const [tag,text]of [['h3',result.validation.goalMet?'Lifting goal achieved':'Design comparison complete'],['p',result.summary],['p',result.explanation]]){const el=document.createElement(tag);el.textContent=text;root.append(el);}
  const wrap=document.createElement('div');wrap.className='mechanical-design-table';
  const table=document.createElement('table');table.innerHTML='<caption>Measured virtual designs · 3 kg / 1.2 m / 85% transmission efficiency</caption><thead><tr><th scope="col">Design / motor</th><th scope="col">Gears</th><th scope="col">Drum radius</th><th scope="col">Lift time</th><th scope="col">Goal</th><th scope="col">Try it</th></tr></thead>';
  const tbody=document.createElement('tbody');
  for(const d of result.designs){
   const row=document.createElement('tr');row.dataset.recommended=String(d.id===result.recommendedId);
   for(const text of [d.id+' · '+d.motorName+(d.id===result.recommendedId?' · Recommended':''),d.parameters.ratio+':1',(d.parameters.drumRadius*100).toFixed(1)+' cm',d.stalled?'Stalled':d.liftSeconds.toFixed(2)+' s',d.passes?'Pass':'Miss']){const td=document.createElement('td');td.textContent=text;row.append(td);}
   const td=document.createElement('td'),button=document.createElement('button');button.type='button';button.textContent=d.stalled?'Inspect '+d.id:'Animate '+d.id;button.addEventListener('click',()=>{setInputs(d.parameters);$('agent-status').textContent=d.id+' loaded in the bench. '+(d.stalled?'The ideal brake holds this stalled load.':'Animation runs at simulated real time.');if(!d.stalled)run.click();$('drawing').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});});td.append(button);row.append(td);tbody.append(row);
  }
  table.append(tbody);wrap.append(table);root.append(wrap);
  const hint=document.createElement('p');hint.className='mechanical-table-hint';hint.textContent='Swipe the table to see lift times and animation controls.';root.append(hint);
  const context=document.createElement('p');context.id='mech-report-context';context.className='mechanical-bench-note';context.textContent='The recommended design is loaded in the bench. Animate any row to compare its motion.';root.append(context);
  const details=document.createElement('details'),summary=document.createElement('summary'),limits=document.createElement('p');summary.textContent='Scientific limits & recommendation rule';limits.textContent=result.limits+' '+result.validation.rule;details.append(summary,limits);root.append(details);
 }
 $('design').addEventListener('click',async()=>{
  if(agentBusy)return;stop();draw();report=null;$('agent-result').hidden=true;$('agent-error').textContent='';$('agent-panel').hidden=false;$('agent-log').open=true;renderEvents([]);cost.start();lockBench(true);
  $('agent-status').textContent='Comparing designs on this device…';
  const progressId=crypto.randomUUID();let done=false,eventCount=0,polling=false;
  async function poll(){
   if(done||polling)return;polling=true;
   try{const response=await fetch('/api/mechanical/progress?id='+progressId);if(!response.ok)return;const progress=await response.json();if(done)return;if(progress.events.length!==eventCount){const fresh=progress.events.slice(eventCount);eventCount=progress.events.length;renderEvents(progress.events);for(const event of fresh)if(event.status==='ok'&&event.output?.design)setInputs(event.output.design.parameters);lockBench(true);}}
   catch{/* The final response reports inference/transport failures. */}finally{polling=false;}
  }
  const timer=setInterval(poll,500);
  try{
   const response=await fetch('/api/mechanical/design',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({progressId})});
   const payload=await response.json();done=true;
   if(!response.ok){cost.fail(payload.localUsage);throw Error(payload.error||'The local design investigation failed.');}
   cost.show(payload);report=payload.result;renderEvents(payload.events.map((event,i)=>({status:event.status,detail:payload.trace[i]?.[1]||event.output?.error||event.tool})));renderReport(report);
   setInputs(report.designs.find(d=>d.id===report.recommendedId).parameters);
   $('agent-status').textContent=`${report.designs.length} designs tested · ${payload.metrics.turns} local model turns · ${(payload.elapsed/1000).toFixed(1)} s.`;$('agent-log').open=false;
  }catch(error){if(!done)cost.fail();$('agent-error').textContent=error.message;$('agent-status').textContent='Investigation incomplete. No new report accepted.';}
  finally{done=true;clearInterval(timer);lockBench(false);}
 });
 function stop(){playing=false;cancelAnimationFrame(frame);frame=null;pause.disabled=true;run.disabled=!model||model.stalled;run.textContent=elapsed>0?'Continue experiment':'Run experiment';}
 function inputs(){
  const values={};for(const [id]of controls){const field=$('input-'+id);if(!field.value||!field.validity.valid)throw Error('Check the highlighted input values before running.');values[id]=Number(field.value);}
  values.drumRadius/=100;values.efficiency/=100;return values;
 }
 function configure(){
  stop();elapsed=0;run.textContent='Run experiment';
  try{model=calculateHoist(inputs());$('error').textContent='';run.disabled=agentBusy||model.stalled;
   if(report&&$('report-context'))$('report-context').textContent='The comparison above records the tested designs. The bench shows the currently loaded inputs.';
   $('driver-outline').setAttribute('d',gearPath(20,40));const radius=40*model.ratio,cx=280+radius;
   $('driven-outline').setAttribute('d',gearPath(model.drivenTeeth,radius));$('driven-rim').setAttribute('r',radius-18);
   $('driven-spokes').innerHTML=[0,60,120].map(a=>`<path transform="rotate(${a})" d="M0 ${18-radius}V${radius-18}"/>`).join('');
   $('driven-position').setAttribute('transform',`translate(${cx} 290)`);
   $('coupling').setAttribute('d',`M${cx+radius+12} 290H734V200H785`);
   $('motor-label').textContent=model.noLoadRpm+' rpm no-load · '+model.stallTorque+' N·m stall';
   $('gear-label').textContent=model.drivenTeeth+' teeth · '+model.ratio+':1 reduction';
   $('drum-label').textContent='Radius '+(model.drumRadius*100).toFixed(1)+' cm · output shaft';
   $('load-label').textContent=model.mass+' kg';draw();
  }catch(error){model=null;run.disabled=true;$('error').textContent=error.message;$('status').textContent='Check inputs';for(const id of ['height','rpm','torque','time'])$(id).textContent='—';$('sensor-state').textContent='Enter valid inputs to configure the bench.';$('explanation').textContent='No motion is calculated until all inputs are valid.';}
 }
 function draw(){
  if(!model)return;
  const height=Math.min(model.targetHeight,elapsed*model.liftSpeed),reached=height>=model.targetHeight;
  const inputDegrees=elapsed*model.motorRpm*6,outputDegrees=-inputDegrees/model.ratio;
  $('driver').setAttribute('transform',`rotate(${inputDegrees%360})`);
  $('driven').setAttribute('transform',`rotate(${180+180/model.drivenTeeth+outputDegrees%360})`);
  const drumScale=model.drumRadius/0.04,ropeX=850+55*drumScale;
  $('drum').setAttribute('transform',`scale(${drumScale}) rotate(${outputDegrees%360})`);
  const loadY=488-height*100;
  $('load').setAttribute('transform',`translate(${ropeX-905} ${loadY})`);$('rope').setAttribute('d',`M${ropeX} 200V${loadY}`);
  $('target').setAttribute('transform',`translate(0 ${522-model.targetHeight*100})`);
  $('sensor-light').setAttribute('fill',reached?'#a4df52':'#586b4d');
  $('height').textContent=height.toFixed(2)+' m';$('rpm').textContent=(playing?model.outputRpm:0).toFixed(1)+' rpm';
  $('torque').textContent=model.loadTorque.toFixed(2)+' N·m';$('time').textContent=elapsed.toFixed(1)+' s';
  $('status').textContent=model.stalled?'Stalled':reached?'Target reached':playing?'Lifting':elapsed?'Paused':'Ready';
  $('sensor-state').textContent=reached?'Target detected · motor stopped':'Position sensor · '+height.toFixed(2)+' / '+model.targetHeight.toFixed(2)+' m';
  $('explanation').textContent=model.stalled
   ?`This load requires ${model.requiredMotorTorque.toFixed(2)} N·m at the motor, meeting or exceeding its ${model.stallTorque.toFixed(2)} N·m stall limit. The ideal brake holds the load. Try less mass, a smaller drum or more gear reduction.`
   :`At this load the motor turns at ${model.motorRpm.toFixed(1)} rpm. The ${model.ratio}:1 gears deliver ${model.outputRpm.toFixed(1)} rpm to the drum: ${model.liftSpeed.toFixed(3)} m/s upward, about ${model.liftSeconds.toFixed(1)} s to the target. Required lifting work: ${model.work.toFixed(1)} J. Mechanical output power while lifting: ${model.outputPower.toFixed(1)} W.`;
  if(reached)run.textContent='Run again';
 }
 function tick(at){
  if(!playing)return;elapsed=Math.min(model.liftSeconds,elapsed+Math.min(.1,(at-lastAt)/1000));lastAt=at;
  if(elapsed>=model.liftSeconds)stop();draw();if(playing)frame=requestAnimationFrame(tick);
 }
 run.addEventListener('click',()=>{if(agentBusy||!model||model.stalled||!visible)return;if(elapsed>=model.liftSeconds)elapsed=0;playing=true;pause.disabled=false;run.textContent='Running…';run.disabled=true;lastAt=performance.now();draw();frame=requestAnimationFrame(tick);});
 pause.addEventListener('click',()=>{stop();draw();});
 $('reset').addEventListener('click',()=>{cost.reset();report=null;$('agent-panel').hidden=true;$('agent-result').replaceChildren();$('agent-status').textContent='Ready to design. Everything runs on this device.';configure();});
 for(const button of document.querySelectorAll('[data-mech-preset]'))button.addEventListener('click',()=>{
  const values={...HOIST_DEFAULTS,...({balanced:{},overload:{mass:3.5,ratio:2},reduction:{mass:3.5,ratio:5}}[button.dataset.mechPreset])};
  setInputs(values);
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();draw();}});
 configure();return {visible(value){visible=value;if(!value){stop();draw();}}};
}
