// A closed vocabulary shared by host and viewer. No model text or tool payloads.
const tools={
 read_state:'Read the starting sky so comparisons use a known observer and time.',
 run_scenario:'Prepare the native comparison and collect evidence for its scenes.',
 reveal_air:'Hide the atmosphere to separate scattered daylight from the sky behind it.',
 reveal_grid:'Add galactic coordinates above the ground to locate the plane of our galaxy.',
 reveal_ground:'Remove the ground to see the coordinate grid below the horizon.',
 validate_scenario:'Check the scene against native sky settings and the prepared evidence.',
 read_mars_brief:'Read the departure window to define which flights can be compared.',
 search_mars_routes:'Compare transfer paths that meet the moving planet at arrival.',
 validate_mars_route:'Recalculate the selected orbit to check the intercept.',
 create_report:'Publish the checked evidence for comparison.',
 inspect_object:'Inspect the native catalog entry for the selected object.',
 focus_object:'Center the target to compare its catalog properties with the view.',
 set_setting:'Change the requested display layer and check its native value.',
 run_stem_investigation:'Sample the native ephemeris to compare positions over time.',
 validate_planetarium:'Check the observer, pointing and requested changes against the native view.'
};
const purposes={'future-sky':'Compare the Big Dipper at two epochs to see proper motion change its outline.',star_cluster:'Measure how the spacing of Hyades stars changes at different epochs.', 'sunrise-year':'Sample sunrise bearings at a fixed site to isolate seasonal change.'};
export function toolStep(tool,status,kind){
 if(!Object.hasOwn(tools,tool)||!['started','ok','rejected'].includes(status))return null;
 const label=status==='started'?'Action':status==='rejected'?'Not confirmed':tool.startsWith('validate_')?'Verified':'Acknowledged';
 return label+' · '+(tool==='run_scenario'&&Object.hasOwn(purposes,kind)?purposes[kind]:tools[tool]);
}
export function outcome(key,n){
 if(!Number.isFinite(n))return null;
 const number=n.toLocaleString('en-US',{maximumFractionDigits:3});
 switch(key){
 case 'reveal':return `${number} scenes played.`;
 case 'future-sky':return `Advanced ${number} years.`;
 case 'star_cluster':return `Advanced ${number} years for the Hyades.`;
 case 'mars-transfer':return `Reached the modeled Mars intercept after ${number} days.`;
 case 'sunrise-year':return `The year ended with sunrise at about ${number}° from north.`;
 case 'gravitational_lensing':return `Compared the M 31 frame with and without a ${number}° illustrative lens.`;
 case 'lens-sweep':return `Completed the alignment sweep with an Einstein radius of ${number} arcsec.`;
 default:return null;
 }}
// Retain the verified report’s authored science, not playback instructions or planner text.
export function reportConclusion(report){
 if(!report?.validation?.valid)return '';
 const s=report.scenario;
 const paragraphs=s?[...(s.explanations||[]),...(s.limitations||[])]:report.mission==='mars-transfer'?[...(report.answer?.paragraphs||[]),report.route?.notice]:[];
 return [...new Set(paragraphs.filter(p=>typeof p==='string'&&p.trim()))].join(' ');
}
// Offline background facts; source mapping: docs/endpoint-science-facts.md.
const endpointFacts={
 'reveal':'The pale band of the Milky Way is the glow of stars seen together as we look along our galaxy’s disk.',
 'future-sky':'Five of the Big Dipper’s seven stars travel together around the Milky Way, but the star at the tip of the handle is not one of them.',
 'mars-transfer':'About every 26 months, Earth and Mars reach positions that let a spacecraft make the trip using less fuel.',
 'sunrise-year':'In Los Angeles, the year’s earliest sunrise comes before the June solstice, not on the longest day itself.',
 'star_cluster':'The Hyades has two tails made of stars: one stretches ahead of the cluster and the other trails behind.',
 'gravitational_lensing':'When a massive galaxy lines up between us and a more distant galaxy, the distant galaxy’s light can appear as an Einstein ring.'
};
// Authored teaching notes, not a transcript of the planner.
const lessons={
 reveal:['Change one display layer at a time. The galactic grid marks directions; hiding the ground reveals the part below your horizon.','Follow the grid as the ground disappears.'],
 'future-sky':['Hold the camera fixed and compare the angle between Dubhe and Alkaid at two dates. Panning moves both stars across the screen but cannot change the angle between them.','Watch the distance from the bowl to the tip of the handle.'],
 star_cluster:['Keep the same Hyades field and compare gaps between named stars. If some gaps grow while others shrink, the pattern itself is changing.','Follow neighboring members rather than the center of the cluster.'],
 'mars-transfer':['Compare flights to where Mars will be at arrival. Crossing its orbit is not enough: the spacecraft and planet must reach the same place at the same time.','Follow Mars and the spacecraft to their meeting point.'],
 'sunrise-year':['Keep the observing site and sunrise criterion fixed. Comparing bearings from north then isolates how the rising direction varies through the year.','Watch where the Sun crosses the same horizon on different dates.'],
 gravitational_lensing:['Compare the M 31 field with the illustrative lens on and off. Landmarks that shift only in the warped view show what the lens mapping changes.','Switch to Compare unwarped, then finish after seeing both views.']
};
const fallback=['Compare the requested change with the starting sky. A catalog property describes the object; a display setting changes how you see it.','Compare the returned evidence with the question.'];
const activities={read_state:'Reading the starting sky from Stellarium',run_scenario:'Preparing the native comparison',reveal_air:'Hiding the atmosphere in Stellarium',reveal_grid:'Adding the galactic grid in Stellarium',reveal_ground:'Removing the ground in Stellarium',validate_scenario:'Checking the prepared scenes',read_mars_brief:'Reading the departure window',search_mars_routes:'Calculating candidate transfer orbits',validate_mars_route:'Checking the Mars intercept',create_report:'Preparing the report',inspect_object:'Reading the Stellarium catalog entry',focus_object:'Centering the target in Stellarium',set_setting:'Updating the Stellarium display',run_stem_investigation:'Sampling native sky positions',validate_planetarium:'Checking native sky settings'};
const node=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
let active=null, root, phase, method, evidence, takeaway, details, summary, list;
// Each field owns its frame. The accessible copy changes once per event;
// painting a prefix never touches the live region's accessible text.
const lines=new Map();
let motion;
function finishLine(line){
 cancelAnimationFrame(line.frame);line.frame=0;
 line.visual.textContent=line.text;delete line.visual.dataset.rest;
}
function finishNarration(){for(const line of lines.values())if(line.frame)finishLine(line);}
function narrate(field,text,animate=true){
 const old=lines.get(field);if(old?.text===text)return;
 if(old)cancelAnimationFrame(old.frame);
 lines.delete(field);
 if(!text){field.replaceChildren();return;}
 const readable=node('span',text),visual=node('span');
 readable.className='journal-readable';visual.setAttribute('aria-hidden','true');
 const line={text,visual,frame:0};lines.set(field,line);
 const split=text.indexOf(' · '),start=split<0?1:split+3;
 const began=performance.now();let painted=0;
 function paint(now){
  if(lines.get(field)!==line)return;
  const count=Math.min(text.length,start+Math.max(0,Math.floor((now-began)/24)));
  if(count>=text.length){finishLine(line);return;}
  if(count!==painted){visual.textContent=text.slice(0,count);visual.dataset.rest=text.slice(count);painted=count;}
  line.frame=requestAnimationFrame(paint);
 }
 if(animate&&!motion.matches)paint(began);else finishLine(line);
 field.replaceChildren(readable,visual);
}
export function mountJournal(parent){
 motion=matchMedia('(prefers-reduced-motion: reduce)');
 motion.addEventListener('change',()=>{if(motion.matches)finishNarration();});
 root=node('section');root.id='investigation-journal';root.setAttribute('aria-labelledby','journal-title');
 const title=node('h3','Investigation journal');title.id='journal-title';phase=node('p');phase.setAttribute('role','status');method=node('p');evidence=node('p');takeaway=node('p');for(const field of [method,evidence,takeaway]){field.setAttribute('aria-live','polite');field.setAttribute('aria-atomic','true');}details=node('details');summary=node('summary');list=node('ol');list.tabIndex=0;details.append(summary,list);root.append(title,phase,method,evidence,details,takeaway);parent.prepend(root);clearJournal();
}
export function clearJournal(){active?.stop();active=null;if(!root)return;narrate(phase,'Choose Ask to start a journal.',false);phase.dataset.working='false';for(const field of [method,evidence,takeaway])narrate(field,'');details.open=true;details.hidden=true;list.replaceChildren();}
export const journalRun=()=>active;
export function beginJournal(key){
 if(!root)return null;clearJournal();const lesson=Object.hasOwn(lessons,key)?lessons[key]:fallback;
 const id=crypto.randomUUID(), rows=new Map();let timer,stopped=false,last=0,terminal=false,atEndpoint=false,confirmed=false,conclusion='',reportKey;
 const current=()=>active===run&&!terminal;
 const run=active={id,stop(){stopped=true;clearTimeout(timer);},
  phase(text,working=false){if(!current())return;narrate(phase,text,text.includes(' · ')&&!text.startsWith('Step not confirmed')); phase.dataset.working=String(working);},
  evidence(text){if(current()&&text)narrate(evidence,'Evidence · '+text);},
  playback(playing,error=false){run.phase(error?'Playback interrupted. No endpoint confirmed.':(playing?'Playing · ':'Paused · ')+lesson[1],playing&&!error);},
  prepare(kind,text){if(current()){reportKey=kind;conclusion=text;}},
  ready(){run.phase('Report ready · '+lesson[1]);run.stop();},
  end(kind,value){const text=outcome(kind,value);if(!current()||!confirmed||!conclusion||!text||(kind==='lens-sweep'?'gravitational_lensing':kind)!==reportKey)return;run.phase('Endpoint reached');narrate(takeaway,'Conclusion · '+text+' '+conclusion+' Science fact: '+endpointFacts[reportKey]);atEndpoint=true;terminal=true;run.stop();},
  replay(){if(active!==run||terminal&&!atEndpoint)return;const wasComplete=atEndpoint;finishNarration();if(atEndpoint){atEndpoint=terminal=false;narrate(takeaway,'');}run.phase('Playback requested');return wasComplete;},
  fail(cancel){if(active!==run||terminal&&!atEndpoint)return;atEndpoint=false;narrate(takeaway,'');finishNarration();narrate(phase,cancel?'Cancelled · No final outcome recorded.':'Incomplete · No final outcome confirmed.',false);phase.dataset.working='false';terminal=true;run.stop();},
  step(key,activity,status){if(!current())return;if(status==='ok')confirmed=true;let row=rows.get(key);if(!row){row=node('li');rows.set(key,row);list.append(row);details.hidden=false;summary.textContent=`Technical steps (${rows.size})`;}row.textContent=activity+' · '+({started:'Requested',ok:'Confirmed',rejected:'Not confirmed'})[status];},
  ingest(events){if(!current())return;for(const e of Array.isArray(events)?events:[]){if(!Number.isInteger(e?.seq)||e.seq<=last||!toolStep(e.tool,e.status,e.kind))continue;last=e.seq;
   const activity=e.tool==='run_scenario'&&e.kind==='future-sky'?'Comparing Big Dipper star positions in Stellarium':activities[e.tool];run.step(e.tool,activity,e.status);
   run.phase(e.status==='started'?'Local agent · '+activity:e.status==='ok'?'Step confirmed · Waiting for the run to continue.':'Step not confirmed · Waiting for the run to continue.',true);
  }},
  async poll(){if(stopped)return;try{const response=await fetch('/api/celestial/journal?id='+id,{cache:'no-store'});if(response.ok){const events=await response.json();if(!stopped)run.ingest(events);}}catch{}if(!stopped)timer=setTimeout(run.poll,350);}
 };narrate(method,'Teaching note · '+lesson[0]);run.phase('Local agent · Waiting for the investigation response.',true);return run;
}
export function preparedEvidence(result){
 const scenario=result?.scenario,values=scenario?.measurements?.map(m=>m.value)||[];
 if(scenario&&!result.validation?.valid)return null;
 if(scenario?.id==='future-sky'){const s=values.find(v=>v?.separations)?.separations,a=s?.[0]?.dubheAlkaidDeg,b=s?.at(-1)?.dubheAlkaidDeg;if(s?.length>1&&[a,b].every(Number.isFinite))return `Stellarium puts Dubhe and Alkaid ${a.toFixed(2)}° apart at the start and ${b.toFixed(2)}° apart at the projected endpoint. Watch the handle against the bowl during playback.`;}
 if(scenario?.id==='sunrise-year'){const v=values.find(v=>Number.isFinite(v?.minimumAzimuthDeg)&&Number.isFinite(v.maximumAzimuthDeg));if(v)return `Modeled sunrise spans ${v.minimumAzimuthDeg.toFixed(1)}° to ${v.maximumAzimuthDeg.toFixed(1)}° from north. Look for the turning points during playback.`;}
 if(scenario?.id==='star_cluster'){const changes=values.find(v=>v?.changes)?.changes;if(changes?.length&&changes.every(c=>Number.isFinite(c.deltaDeg)))return `Of ${changes.length} measured star pairs, ${changes.filter(c=>c.deltaDeg>0).length} widen and ${changes.filter(c=>c.deltaDeg<0).length} narrow. Compare those gaps during playback.`;}
 if(result?.mission==='mars-transfer'&&Number.isInteger(result.route?.counts?.solved))return `The route search solved ${result.route.counts.solved} candidate paths. Watch the selected path meet the moving planet.`;
 return null;
}
