import {createMarsPlot} from './mars-plot.js';
const $=id=>document.getElementById(id);
let task=null,generation=0,report=null,plotView=null;
function draw(result){plotView?.dispose();plotView=createMarsPlot($('mars-plot'),result);}
function row(root,label,value,detail){const div=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;if(detail){const small=document.createElement('small');small.textContent=detail;dd.append(small);}div.append(dt,dd);root.append(div);}
function render(r){
 draw(r);$('mars-readouts').replaceChildren();const date=value=>new Date(value).toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
 row($('mars-readouts'),'Departure · UTC date',date(r.departureUtc),'Approximate UTC presentation');row($('mars-readouts'),'Arrival · UTC date',date(r.arrivalUtc));row($('mars-readouts'),'Flight duration',r.days+' days');row($('mars-readouts'),'Prograde candidates',r.counts.solved.toLocaleString(),r.counts.attempted.toLocaleString()+' branch attempts');
 $('mars-boundary').hidden=!r.boundaryWinner;$('mars-boundary').textContent='The selected route touches a search boundary. Earlier departures or different flight durations could change the result. This is the best candidate among the options tested.';
 $('mars-explanation-text').textContent=`Earth, Mars and the spacecraft continue moving around the Sun. The computed curve leaves Earth and reaches Mars’s predicted position ${r.days} days later. The outlined Mars marker shows where Mars was at departure; the solid marker shows where we aim. The circular, coplanar Hohmann comparison takes about ${r.reference.days.toFixed(0)} days, while this dated search uses actual planetary states.`;
 $('mars-notice').textContent=r.notice;$('mars-validation').replaceChildren();
 for(const [label,value]of [['Departure excess speed',r.departureExcessKmS.toFixed(4)+' km/s'],['Arrival excess speed',r.arrivalExcessKmS.toFixed(4)+' km/s'],['Combined selection score',r.scoreKmS.toFixed(4)+' km/s'],['Departure C3',r.c3Km2S2.toFixed(4)+' km²/s²'],['Numerical endpoint miss',r.validation.endpointMissKm.toFixed(4)+' km'],['Step-halving difference',r.validation.stepHalvingDifferenceKm.toFixed(4)+' km'],['Maximum relative energy error',r.validation.relativeEnergyError.toExponential(3)],['Maximum relative angular-momentum error',r.validation.relativeAngularMomentumError.toExponential(3)],['Integration',r.validation.integrationSteps+' independent RK4 steps'],['Selected branch',r.branch],['Search elapsed',r.elapsedMs.toFixed(0)+' ms'],['Captured start',r.anchorUtc]])row($('mars-validation'),label,value);
 $('mars-coverage').textContent=`${r.selection} Departure bounds: ${r.bounds.firstDepartureUtc} to ${r.bounds.lastDepartureUtc}. Tested ${r.counts.dates} departure date(s), one per day; flight durations 150–330 days in one-day steps. ${r.counts.retrograde} retrograde branches excluded; ${r.counts.rejected} numerical or Sun-intersection candidates rejected. Excess speeds are not a complete burn or fuel budget.`;
 $('mars-reference').textContent=`${r.ephemeris.source} · ${r.ephemeris.frame} · dynamical time ${r.ephemeris.timeScale}. Faint contextual orbit traces cover ${r.orbitEpochs.earth.firstUtc} to ${r.orbitEpochs.earth.lastUtc} for Earth and ${r.orbitEpochs.mars.firstUtc} to ${r.orbitEpochs.mars.lastUtc} for Mars.`;
 $('mars-output').hidden=false;
}
function finish(){task=null;$('mars-calculate').disabled=false;$('mars-cancel').hidden=true;$('mars-output').removeAttribute('aria-busy');}
function cancel(message='Calculation cancelled. No new route was accepted.'){
 if(!task)return;generation++;task.abort();finish();$('mars-status').textContent=message;
}
$('mars-cancel').addEventListener('click',()=>cancel());window.addEventListener('pagehide',()=>cancel());
$('mars-calculate').addEventListener('click',async()=>{
 if(task)return;const current=++generation;task=new AbortController();report=null;$('mars-output').hidden=true;$('mars-output').setAttribute('aria-busy','true');$('mars-calculate').disabled=true;$('mars-cancel').hidden=false;$('mars-status').dataset.error='false';$('mars-status').textContent='Comparing routes and independently propagating the best candidate on this device…';
 try{const response=await fetch('/api/celestial/mars-transfer',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:task.signal});const result=await response.json();if(current!==generation)return;if(!response.ok)throw Error(result.error||'The local trajectory calculation failed.');if(!result.validation?.validated)throw Error('The trajectory was not validated.');report=result;render(result);$('mars-status').textContent='Validated numerical trajectory · local CPU · 0 model tokens';}
 catch(error){if(current===generation){$('mars-status').textContent=error.message;$('mars-status').dataset.error='true';}}
 finally{if(current===generation)finish();}
});
$('mars-export').addEventListener('click',()=>{if(!report)return;const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='mars-transfer-calculation.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
