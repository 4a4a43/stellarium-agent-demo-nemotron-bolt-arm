import {setTimeout as delay} from 'node:timers/promises';

export const REVEAL_TIMING=Object.freeze({fadeMs:1800,steps:24,atmosphereHoldMs:2300,settleMs:650});
export const REVEAL_ORANGE=Object.freeze([1,.55,.2]);

// Fixed visual transitions only. IDs, duration and easing are not model arguments.
async function ramp(write, signal, timing=REVEAL_TIMING) {
 const started=performance.now(),{fadeMs:duration,steps}=timing;
 for(let i=0;i<=steps;i++){
  signal?.throwIfAborted();const t=i/steps,eased=t*t*(3-2*t);
  await write(eased);
  const wait=started+(i+1)*duration/steps-performance.now();
  if(i<steps&&wait>0)await delay(wait,undefined,{signal});
 }
}
export const DEFAULT_REVEAL_PROMPT='Show the galactic grid, remove the atmosphere, and get rid of the ground.';
export const isDefaultReveal=prompt=>prompt.trim().replace(/[.!?]+$/,'').toLowerCase()===DEFAULT_REVEAL_PROMPT.slice(0,-1).toLowerCase();

// Shared atmosphere/terrain opening, without adding a coordinate grid.
export async function revealSkyAndGround(native,signal,write=(id,value)=>native.setProperty(id,value,signal),timing=REVEAL_TIMING){
 const p=await native.properties(signal);
 if(p['LandscapeMgr.atmosphereDisplayed'].value){
  await write('LandscapeMgr.atmosphereDisplayed',false);
  await delay(timing.atmosphereHoldMs,undefined,{signal});
 }
 if(p['LandscapeMgr.landscapeDisplayed'].value){
  const start=p['LandscapeMgr.flagLandscapeUseTransparency'].value?p['LandscapeMgr.landscapeTransparency'].value:0;
  await write('LandscapeMgr.landscapeTransparency',start);
  await write('LandscapeMgr.flagLandscapeUseTransparency',true);
  await ramp(t=>write('LandscapeMgr.landscapeTransparency',start+(1-start)*t),signal,timing);
  await write('LandscapeMgr.landscapeDisplayed',false);
 }
 await delay(timing.settleMs,undefined,{signal});
}

// Writes pass through the caller's ordinary validation and change journal.
// A partially completed reveal remains explicit if interrupted; restore the
// grid color even on cancellation so a later grid command cannot leave it black.
export async function dramaticReveal(native,signal,write,timing=REVEAL_TIMING){
 const p=await native.properties(signal),colorId='GridLinesMgr.galacticGridColor';
 const raw=p[colorId]?.value,color=typeof raw==='string'?JSON.parse(raw):raw;
 const ids=[colorId,'GridLinesMgr.gridlinesDisplayed','GridLinesMgr.galacticGridDisplayed','LandscapeMgr.atmosphereDisplayed','LandscapeMgr.landscapeDisplayed','LandscapeMgr.landscapeTransparency','LandscapeMgr.flagLandscapeUseTransparency'];
 if(ids.some(id=>!p[id]?.isWritable)||!Array.isArray(color)||color.length!==3||!color.every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error('The native display controls required for the smooth reveal are unavailable.');
 const final=new Map(),apply=async(id,value)=>{await write(id,value);final.set(id,value);};
 if(!p['GridLinesMgr.galacticGridDisplayed'].value||!p['GridLinesMgr.gridlinesDisplayed'].value){
  try{
   await apply(colorId,[0,0,0]);
   await apply('GridLinesMgr.gridlinesDisplayed',true);
   await apply('GridLinesMgr.galacticGridDisplayed',true);
   await ramp(t=>apply(colorId,color.map(v=>v*t)),signal,timing);
  }finally{await write(colorId,color,true);final.set(colorId,color);}
 }
 await delay(timing.settleMs,undefined,{signal});
 await revealSkyAndGround(native,signal,apply,timing);
 return [...final].map(([id,value])=>({id,value}));
}
export async function revealTransition(index,native,signal,{gridColor,timing=REVEAL_TIMING}={}){
 const p=await native.properties(signal);
 if(index===2&&p['LandscapeMgr.landscapeDisplayed']?.value){
  const start=p['LandscapeMgr.flagLandscapeUseTransparency']?.value?p['LandscapeMgr.landscapeTransparency'].value:0;
  await native.setProperty('LandscapeMgr.landscapeTransparency',start,signal);
  await native.setProperty('LandscapeMgr.flagLandscapeUseTransparency',true,signal);
  await ramp(t=>native.setProperty('LandscapeMgr.landscapeTransparency',start+(1-start)*t,signal),signal,timing);
 }
 if(index===1&&(!p['GridLinesMgr.galacticGridDisplayed']?.value||!p['GridLinesMgr.gridlinesDisplayed']?.value)){
  if(!p['GridLinesMgr.galacticGridColor']?.isWritable)throw Error('Native grid color is unavailable for the reveal.');
  const raw=gridColor??p['GridLinesMgr.galacticGridColor'].value,rgb=typeof raw==='string'?JSON.parse(raw):raw;
  if(!Array.isArray(rgb)||rgb.length!==3||!rgb.every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error('Native grid color is unavailable for the reveal.');
  await native.setProperty('GridLinesMgr.galacticGridColor',[0,0,0],signal);
  await native.setProperty('GridLinesMgr.gridlinesDisplayed',true,signal);
  await native.setProperty('GridLinesMgr.galacticGridDisplayed',true,signal);
  await ramp(t=>native.setProperty('GridLinesMgr.galacticGridColor',rgb.map(v=>v*t),signal),signal,timing);
 }
}
