// Runs inside installed Edge. Replace only the API boundary, never app modules.
const originalFetch=window.fetch.bind(window),q=s=>document.querySelector(s),picker=()=>q('#celestial-example'),delay=ms=>new Promise(r=>setTimeout(r,ms));
const keys=['reveal','future-sky','mars-transfer','sunrise-year','star_cluster','gravitational_lensing'];
const rows=[],errors=[],events=[],slots={},intervals=new Set(),frames=new Set();
for(const [add,remove,set,once] of [['setInterval','clearInterval',intervals,false],['requestAnimationFrame','cancelAnimationFrame',frames,true]]){
 const start=window[add].bind(window),stop=window[remove].bind(window);window[add]=(fn,...args)=>{const id=start((...v)=>{if(once)set.delete(id);fn(...v);},...args);set.add(id);return id;};window[remove]=id=>{set.delete(id);stop(id);};}
const consoleError=console.error;console.error=(...args)=>{errors.push(args.map(String).join(' '));consoleError.apply(console,args);};
window.addEventListener('error',e=>errors.push(e.message));window.addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
const check=(ok,msg)=>{if(!ok)throw Error(msg);};async function until(fn,msg){const t=performance.now();while(!fn()){if(performance.now()-t>4500)throw Error(msg+': '+q('#error')?.textContent+' '+q('.lens-stage [role=status]')?.textContent);await delay(10);}}
function hold(key){let release;const promise=new Promise(r=>release=r);slots[key]=promise;return ()=>{delete slots[key];release();};}
// A framed JPEG exercises the actual stream parser, image decoder and GPU upload.
const tile=document.createElement('canvas');tile.width=tile.height=16;tile.getContext('2d').fillRect(0,0,8,8);
const jpeg=Uint8Array.from(atob(tile.toDataURL('image/jpeg').split(',')[1]),c=>c.charCodeAt(0));
function packet(sequence){const bytes=new Uint8Array(16+jpeg.length),v=new DataView(bytes.buffer);v.setUint32(0,jpeg.length,true);v.setUint32(4,sequence,true);v.setFloat64(8,Date.now(),true);bytes.set(jpeg,16);return bytes;}
let conflict=false,serial=0,phase={},failNext=false,restoreFailure=false;const asks=()=>events.filter(e=>e.kind==='ask');
window.fetch=async(url,opts={})=>{if(!String(url).startsWith('/api/'))return originalFetch(url,opts);
 const body=JSON.parse(opts.body||'{}'),signal=opts.signal,reply=(data,status=200)=>Response.json(data,{status});
 if(url.startsWith('/api/celestial/journal?'))return reply([{seq:1,tool:'read_state',status:'started',detail:'SECRET'}]);
 if(url==='/api/run'||url==='/api/experiments/lensing'){
  const id=url.endsWith('lensing')?keys[5]:body.scenario||(/Mars/i.test(body.prompt)?keys[2]:'unknown'),token=id+'-'+(++serial);events.push({kind:'ask',id,token,prompt:body.prompt,scenarioToken:body.scenarioToken});signal?.addEventListener('abort',()=>events.push({kind:'abort',token}),{once:true});
  if(slots.ask){const gate=slots.ask;delete slots.ask;await gate;/* deliberately deliver late success even after abort */}else signal?.throwIfAborted();if(failNext){failNext=false;return reply({error:'injected run failure'},503);}
  if(id===keys[5])return reply({inputs:{mass:1,alignment:.4,resolution:256},seed:2,trace:[],context:{},liveKey:token});
  const utc='2026-11-23T00:00:00Z',frames=[0,1].map(index=>({label:'Scene '+index,caption:'Fixture scene '+index,index}));
  const scenario={...(id==='reveal'?{activeIndex:1}:{}),id,playbackId:token,title:token,frames,view:{utc},explanations:[`Teaching for ${id}.`],limitations:[`Limits for ${id}.`],measurements:[]};if([keys[1],keys[4]].includes(id))scenario.futureSky={years:190000,startJd:2460000};if(id===keys[3])scenario.sunriseYear={startDate:utc.slice(0,10),samples:[{utc,azimuthDeg:90}]};
  return reply({journal:[{seq:2,tool:'create_report',status:'ok'}],result:id===keys[2]?{validation:{valid:true},mission:id,route:fixtureRoute,nativeMissionId:token,answer:{paragraphs:[`Teaching for ${id}.`],sources:[]}}:{validation:{valid:true},scenario,answer:{paragraphs:[...scenario.explanations,...scenario.limitations],sources:[]},context:{observer:{name:'Fixture'},utc},displayClock:{mode:'live'},targets:[]},trace:[[token,'Fixture']],elapsed:1,planner:{source:'Fixture planner'},metrics:{calls:1}});
 }
 if(url.includes('/mars-native/stream')||url.endsWith('/lensing/live')){const token=opts.headers?.['X-Lens-Run']||new URL(url,location.origin).searchParams.get('missionId');events.push({kind:'stream',token});return new Response(new ReadableStream({start(c){let seq=1;c.enqueue(packet(seq++));const interval=setInterval(()=>c.enqueue(packet(seq++)),90);signal.addEventListener('abort',()=>{clearInterval(interval);events.push({kind:'stream-end',token});c.close();},{once:true});}}));}
 if(url.includes('/mars-native/')||url.endsWith('/scenario')){const token=body.token||body.missionId||new URL(url,location.origin).searchParams.get('missionId'),action=body.action|| (body.index!==undefined?'index':'status');events.push({kind:action,token});if(['restore','close'].includes(action)){if(slots.restore)await slots.restore;if(restoreFailure){restoreFailure=false;return reply({error:'injected restore failure'},503);}events.push({kind:'released',token});}
 const state=phase[token]??={playing:false,fraction:0};if(['play','tour','pause','index','seek'].includes(action)){state.playing=['play','tour'].includes(action);state.fraction=body.fraction??body.index??.3;}
 return reply({...state,elapsedYears:state.fraction*190000,azimuthDeg:90,date:'2026-11-23',utc:'2026-11-23T00:00:00Z',restored:action==='restore'});}
 if(window.resetApi){const response=await window.resetApi(url,opts);if(response)return response;}
 if(url==='/api/celestial/home')throw Error('Unexpected Home during handoff');
 if(url==='/api/celestial/handoff'){check(Object.keys(body).length===0,'invalid release request');events.push({kind:'handoff',previous:asks().at(-1)?.token});if(slots.fence)await slots.fence;if(conflict){conflict=false;events.push({kind:'conflict'});return reply({error:'fixture still releasing'},409);}events.push({kind:'retired'});return reply({released:true});}
 if(url==='/api/status')return reply({mode:'Fixture'});return reply({available:false,connected:false});};
const select=id=>{check(!picker().disabled,'picker disabled');picker().value=id;picker().dispatchEvent(new Event('change',{bubbles:true}));};
const click=()=>{check(!q('#run').disabled,'Ask disabled');q('#run').click();};
const fresh=id=>id===keys[5]?!!q('.lens-dock'):id===keys[2]?!q('#celestial-mars-view').hidden&&q('#mars-flight-clock').dateTime:!!q('#celestial-results .celestial-scenario')&&q('#celestial-results h3').textContent.startsWith(id+'-');
async function result(id,n){await until(()=>asks().length===n&&!q('#run').disabled&&fresh(id),'destination not rendered '+id);check(asks().at(-1).id===id&&!asks().at(-1).scenarioToken,'wrong request');if(id===keys[5]||id===keys[2])await until(()=>Number(q(id===keys[5]?'.lens-live':'#celestial-mars-native-frame')?.dataset.captureAt)>0,'decoded fixture frame');}
function clean(id){check(!q('.future-sky-overlay,.sunrise-overlay,.lens-dock,#celestial-results .celestial-scenario')&&q('#celestial-mars-view').hidden&&q('#celestial-results').hidden,'old result/overlay');check(q('.lens-stage').hidden===(id!==keys[5]),'wrong lens draft');check(!q('#trace').textContent.trim()&&!q('#error').textContent,'stale activity/error');}
async function playback(id,state,token){
 const complete=state==='completed',paused=state==='paused',buttons=()=>[...document.querySelectorAll('#celestial-results button')],button=rx=>buttons().find(b=>rx.test(b.textContent));
 if(id===keys[5]){const mode=q('.lens-controls select'),align=q('input[aria-label="Alignment (arcsec)"]');mode.value='lensed';mode.dispatchEvent(new Event('input'));if(complete){align.value=.995;align.dispatchEvent(new Event('input'));}const play=[...q('.lens-actions').children][0];play.click();await until(()=>complete?play.textContent==='Play sweep':play.textContent==='Pause','lens playback');if(paused)play.click();check(complete?+align.value===1:paused?play.textContent==='Play sweep':play.textContent==='Pause','lens state');}
 else if(id===keys[2]){await until(()=>events.some(e=>e.token===token&&e.kind==='tour'),'Mars tour');if(complete){const t=q('#celestial-mars-timeline');t.value=t.max;t.dispatchEvent(new Event('input'));await until(()=>!q('#celestial-mars-arrival').hidden,'Mars arrival');}else if(paused){q('#celestial-mars-pause').click();await until(()=>q('#mars-flight-status').textContent==='PAUSED','Mars pause');}else await until(()=>q('#mars-flight-dashboard').dataset.moving==='true','Mars moving');}
 else if(id===keys[0]){const play=button(/^Play scenes/);play.click();await until(()=>button(/^Scene 1$/).getAttribute('aria-pressed')==='true','reveal scene applied');if(paused)button(/^Pause$/).click();await until(()=>play.getAttribute('aria-pressed')===String(!paused&&!complete),'reveal playback');}
 else {const play=buttons()[0];play.click();await until(()=>events.some(e=>e.token===token&&e.kind==='play'),'play issued');await until(()=>!button(/^Pause$/).disabled&&/Watch the|Comparing sunrise/.test(q('#celestial-results').textContent),'play acknowledged');if(complete){button(id===keys[3]?/^Scene 1$/:/^\+/).click();await until(()=>id===keys[3]?q('.sunrise-overlay progress').value===1:q('.future-sky-completion').textContent==='Simulation complete!','endpoint');}else if(paused){button(/^Pause$/).click();await until(()=>events.some(e=>e.token===token&&e.kind==='pause')&&!phase[token].playing,'pause issued');}else await until(()=>phase[token].playing&&play.disabled,'playing');}
}
async function exercise(){await import('/app.js');const mode=new URLSearchParams(location.search).get('mode'),opts=[...picker().options];check(opts.slice(1,7).every((o,i)=>o.value===keys[i]&&!o.disabled)&&opts.slice(7).length===4&&opts.slice(7).every(o=>o.disabled)&&opts[7].text.includes('on hold'),'picker gates');
 if(mode==='shell'){
  const cmd=q('#celestial-command'),prompt=q('#prompt'),foot=q('#celestial-app-footer');
  check(cmd.options.length===19,'expected placeholder and 18 command drafts');
  for(const o of [...cmd.options].slice(1)){cmd.value=o.value;cmd.dispatchEvent(new Event('change'));check(prompt.value===o.value&&!prompt.disabled,'editable command');}
  check(!asks().length,'unexpected Ask');check(foot.contains(q('#celestial-home'))&&foot.contains(q('#celestial-expand'))&&foot.contains(q('#device-summary'))&&!q('#celestial-app-bar'),'footer/header');
  const j=await import('/investigation-journal.js'),line=q('#investigation-journal p:last-child');
  for(const key of keys){const r=j.beginJournal(key);r.prepare(key,'Fixture explanation.');r.step('fixture','Fixture evidence','ok');r.ready();r.playback(false);check(!line.textContent,'early conclusion');r.end(key,key==='gravitational_lensing'?.24:3);check(line.textContent.includes('Science fact:'),'missing endpoint fact '+key);r.replay();check(!line.textContent,'replay retained conclusion');}
  rows.push({id:'18 drafts and six journal endpoints',pass:true});return;
 }
 if(mode==='command-handoffs'){
  const cmd=q('#celestial-command'), text=cmd.options[1].value;
  for(const id of keys)for(const pending of [false,true]){
   const n=asks().length;select(id);const release=pending?hold('ask'):null;click();await until(()=>asks().length===n+1,'source Ask');if(!pending)await result(id,n+1);
   const start=events.length;cmd.selectedIndex=1;cmd.dispatchEvent(new Event('change'));await delay(50);if(pending)clean('command');else check(fresh(id),'published view removed on draft');check(q('#prompt').value===text&&!picker().value,'incorrect command draft');
   check(!events.slice(start).some(e=>['ask','restore','home','handoff','close'].includes(e.kind)),'native operation on command pick');
   if(release){release();await delay(40);clean('command');check(q('#prompt').value===text,'late response replaced command');}
   click();await until(()=>asks().length===n+2&&!q('#run').disabled,'command Ask');check(asks().at(-1).prompt===text&&!asks().at(-1).scenarioToken,'experiment leaked into command');const beforeAsk=events.slice(start,events.lastIndexOf(asks().at(-1)));check(beforeAsk.some(e=>e.kind===(pending||id===keys[5]?'retired':'released')),'missing release acknowledgement before command');rows.push({id,pending,pass:true,events:events.slice(start)});
  }return;
 }
 if(mode==='journal'||mode==='journal-reduced'){
  const reduced=mode==='journal-reduced';check(matchMedia('(prefers-reduced-motion: reduce)').matches===reduced,'motion preference');
  const group=q('#investigation-journal details'),line=group.nextElementSibling;
  const log=()=>q('#investigation-journal').innerText;
  const sample=()=>({time:performance.now(),full:line.querySelector('.journal-readable')?.textContent,visible:line.querySelector('[aria-hidden=true]')?.textContent});
  for(const id of keys){
   select(id);check(!q('#investigation-journal li'),'draft created an entry');const n=asks().length,release=hold('ask');click();
   await until(()=>q('#investigation-journal li'),'missing live technical work');check(group.open&&!group.hidden&&!line.textContent,'initial disclosure/early conclusion');group.querySelector('summary').click();release();await result(id,n+1);
   const science=id===keys[5]?'Live: illustrative flat-plane inverse mapping':`Teaching for ${id}.`;
   const outside=q('#mission-panel').cloneNode(true);outside.querySelector('#investigation-journal').remove();check(!outside.textContent.includes(science),'authored answer elsewhere '+id);
   check(!group.open,'poll/result undid manual collapse');
   if(id!=='reveal'){
    check(!line.textContent,'prepared report ended '+id);
    if(id===keys[5]){const b=[...q('.lens-actions').children].find(x=>x.textContent==='Finish M 31 comparison');check(b.disabled,'comparison not required');[...q('.lens-actions').children].find(x=>x.textContent==='Compare unwarped').click();await until(()=>!b.disabled,'both views not registered');check(!line.textContent,'missing explicit Finish');b.click();}
    else if(id===keys[2]&&reduced){const t=q('#celestial-mars-timeline');t.value=t.max;t.dispatchEvent(new Event('input'));}
    else await playback(id,'completed',asks().at(-1).token);
   }
   await until(()=>sample().full,'missing conclusion '+id);const first=sample();check(first.full.includes(science),'lost authored explanation '+id);
   const marker='Science fact: ',parts=first.full.split(marker);
   const topic={reveal:'disk','future-sky':'tip of the handle','mars-transfer':'26 months','sunrise-year':'June solstice',star_cluster:'tails',gravitational_lensing:'Einstein ring'}[id];
   check(parts.length===2&&parts[1].includes(topic)&&/^[^.!?]+\.$/.test(parts[1]),'missing or repeated endpoint fact '+id);
   check(!outside.textContent.includes(marker)&&!group.textContent.includes(marker)&&!group.previousElementSibling.textContent.includes(marker),'fact mixed with steps or evidence');
   if(id!==keys[2]&&id!==keys[5])check(first.full.includes(`Limits for ${id}.`),'lost caveat');
   check(line.parentNode===group.parentNode&&line.getAttribute('aria-live')==='polite'&&line.getAttribute('aria-atomic')==='true'&&line.querySelectorAll('.journal-readable').length===1,'order/accessibility');
   if(reduced)check(first.visible===first.full,'reduced motion typed');
   else {await delay(340);const mid=sample(),advance=mid.visible.length-first.visible.length;check(mid.visible.length<mid.full.length&&mid.full.startsWith(mid.visible)&&advance>0,'no progressive prefix');check(Math.abs(advance-(mid.time-first.time)/24)<5,'cadence '+id);}
   rows.push({id,pass:true,first,after:sample()});
   if(id==='reveal'){[...q('#celestial-results').querySelectorAll('button')].find(b=>b.textContent==='Play scenes').click();check(!line.textContent,'replay retained conclusion');}
  }
  select(keys[0]);failNext=true;click();await until(()=>log().includes('Incomplete'),'failed run');check(!line.textContent,'failed conclusion');rows.push({id:'failed',pass:true});
  select(keys[2]);const release=hold('ask');click();await until(()=>q('#investigation-journal li'),'pending action');check(!log().includes('SECRET'),'raw event');select(keys[3]);release();await delay(550);check(!q('#investigation-journal li')&&!line.textContent,'cancelled run leaked');rows.push({id:'cancelled-late',pass:true});return;
 }
 const drafts={};for(const id of keys){select(id);drafts[id]=q('#prompt').value;}check(new Set(Object.values(drafts)).size===6,'distinct drafts');const baseline=intervals.size;
 for(const from of (mode==='live-red'?[]:keys))for(const to of keys.filter(k=>k!==from))for(const state of ['published','pending','animating','paused','completed']){
  const pending=state==='pending',row={from,to,state},start=events.length;let release,unlock;
  try{select(from);let n=asks().length;if(pending)release=hold('ask');click();await until(()=>asks().length===n+1,'source not submitted');if(!pending)await result(from,n+1);
   const old=asks().at(-1).token;if(!pending&&state!=='published')await playback(from,state,old);if(!pending&&from!==keys[5])unlock=hold('restore');const outgoingFrames=[...frames];select(to);check(q('#prompt').value===drafts[to],'stale draft');clean(to);check(asks().length===n+1,'auto-submit');
   if(pending){check(intervals.size===baseline,'pending activity interval not detached');check(events.some(e=>e.kind==='abort'&&e.token===old),'pending request not aborted');await delay(20);}if(unlock){await until(()=>events.some(e=>['close','restore'].includes(e.kind)&&e.token===old),'missing restore');}
   if(q('#run').disabled){if(unlock){unlock();unlock=null;}await until(()=>!q('#run').disabled,'did not unlock');}click();if(unlock){await delay(35);check(asks().length===n+1,'incoming Ask overtook restore');unlock();unlock=null;}
   await result(to,n+2);if(pending){release();await delay(20);check(fresh(to)&&!q('#run').disabled&&!q('#error').textContent,'late result overwrote destination');}await until(()=>outgoingFrames.every(id=>!frames.has(id)),'orphan animation frame '+outgoingFrames.join(','));check(!document.querySelector('#celestial-mars-native-frame[src]')||to===keys[2],'orphan Mars image');check(asks().at(-1).prompt===drafts[to],'wrong submitted prompt');check(!events.some((e,i)=>i>events.findLastIndex(a=>a.kind==='ask')&&e.token===old),'outgoing request after incoming Ask');check(intervals.size===baseline+Number([keys[2],keys[5]].includes(to)),'orphan interval');check(!document.querySelector('.future-sky-overlay')||[keys[1],keys[4]].includes(to),'orphan stellar overlay');row.pass=true;
  }catch(e){row.pass=false;row.error=e.message;}finally{release?.();unlock?.();row.events=events.slice(start);rows.push(row);}if(!row.pass)return;
 }
 for(const name of (mode==='live-red'?['live-release']:['rapid-return','restore-failure','ask-failure','live-release'])){const start=events.length,row={case:name};try{
  select(keys[0]);let n=asks().length;click();await result(keys[0],++n);
  if(name==='rapid-return'){const unlock=hold('restore');select(keys[1]);click();select(keys[3]);select(keys[0]);check(q('#prompt').value===drafts[keys[0]],'return draft');unlock();await delay(30);check(asks().length===n,'superseded Ask ran');click();await result(keys[0],++n);}
  if(name==='restore-failure'){restoreFailure=true;select(keys[3]);await until(()=>q('#error').textContent.includes('injected restore failure'),'restore error visible');check(asks().length===n,'failed release submitted');click();await result(keys[3],++n);}
  if(name==='ask-failure'){select(keys[3]);failNext=true;click();await until(()=>q('#error').textContent.includes('injected run failure'),'Ask error visible');n++;click();await result(keys[3],++n);}
  if(name==='live-release'){select(keys[5]);click();await result(keys[5],++n);const old=asks().at(-1).token;await until(()=>events.some(e=>e.kind==='stream'&&e.token===old),'live stream started');conflict=true;const gate=hold('fence');select(keys[0]);click();await until(()=>events.some(e=>e.kind==='handoff'&&e.previous===old),'missing live release fence');check(asks().length===n,'Ask before live release');gate();await result(keys[0],++n);check(events.slice(start).some(e=>e.kind==='conflict')&&events.at(-2)?.kind==='retired','missing retry acknowledgement');}
  row.pass=true;}catch(e){row.error=e.message;row.pass=false;}rows.push({...row,events:events.slice(start)});if(!row.pass)return;}

}
addEventListener('load',async()=>{try{if(window.resetMatrix)await window.resetMatrix();else await exercise();}catch(e){errors.push(String(e.stack));}await originalFetch('/evidence',{method:'POST',body:JSON.stringify({browser:navigator.userAgent,rows,errors})});});
