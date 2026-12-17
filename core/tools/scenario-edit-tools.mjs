import {stellariumAdapter} from '../stellarium-agent/adapter.mjs';
import {dramaticReveal,isDefaultReveal} from '../stellarium-agent/reveal-transition.mjs';
import {resolvedViewOnly,displayRequestsWithPrerequisites} from '../stellarium-agent/view-intent.mjs';
import {requestedSwitches} from './planetarium-tools.mjs';
import {objectSchema,validateArguments,controlEqual} from '../stellarium-agent/control-schema.mjs';
export function sceneEditRequests(prompt){
 if(!resolvedViewOnly(prompt))throw Error('This scenario is still active. For an in-scene follow-up, request display switches such as grid, ground, atmosphere or constellations. Choose another investigation from Mission controls to start a different mission.');
 const requests=requestedSwitches(prompt);if(!requests.length||requests.some(r=>!Object.hasOwn(r,'value')))throw Error('Specify which display switches to turn on or off. The scenario has been preserved.');return requests;
}
const protectedIds=['StelSkyCultureMgr.currentSkyCultureID','Oculars.enableOcular','Oculars.enableCCD','Oculars.selectedTelescopeIndex','Oculars.selectedOcularIndex','Oculars.selectedCCDIndex','Oculars.selectedLensIndex','Oculars.selectedCCDRotationAngle'];
export function createScenarioEditTools(request,{native=stellariumAdapter(),signal,sceneContext,onSceneChange=()=>{}}={}){
 let requests=sceneEditRequests(request.prompt);const state={complete:false,result:null,validated:false},changes=new Map();let phase=0,before,context,direction,protectedValues;
 const names=['read_scene','apply_scene_settings','validate_scene_edit','create_report'];
 const definitions=names.map(name=>({type:'function',function:{name,description:({read_scene:'Read the CURRENT scenario scene without moving, restoring or resetting it.',apply_scene_settings:'Apply every explicitly requested display switch to the current scene; preserve time, observer, viewpoint, culture and optics. No arguments.',validate_scene_edit:'Verify requested switches and unchanged scenario context before publication.',create_report:'Publish only verified display edits. Keep the current scenario and playback controls.'})[name],parameters:objectSchema({})}}));
 async function validate(){
  const s=await native.status(signal),v=JSON.parse((await native.view(signal)).j2000),p=await native.properties(signal);
  if(s.location.planet!==before.location.planet||['latitude','longitude','altitude'].some(k=>Math.abs(s.location[k]-before.location[k])>(k==='altitude'?1:.0001))||Math.abs(s.time.jday-before.time.jday)>1/86400||s.time.timerate!==before.time.timerate||Math.abs(s.view.fov-before.view.fov)>Math.max(1e-8,before.view.fov*.001))throw Error('The active scenario observer, time or zoom changed during the display edit.');
  if(!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite)||Math.hypot(...v)<.5||Math.acos(Math.max(-1,Math.min(1,v.reduce((sum,x,i)=>sum+x*direction[i],0)/(Math.hypot(...v)*Math.hypot(...direction)))))*180/Math.PI>.2)throw Error('The active scenario viewpoint changed during the display edit.');
  for(const [id,value] of protectedValues)if(!controlEqual(value,p[id]?.value))throw Error('The active scenario culture or optics changed: '+id);
  for(const {id,value} of requests)if(!controlEqual(value,p[id]?.value))throw Error('Requested scene setting did not match: '+id);
  return p;
 }
 async function execute(name,args={}){
  if(state.complete||name!==names[phase])throw Error('Follow the current scene-edit step: '+names[phase]);validateArguments(args,definitions[phase].function.parameters);signal?.throwIfAborted();let output,detail;
  if(name==='read_scene'){
   before=structuredClone(await native.status(signal));direction=JSON.parse((await native.view(signal)).j2000);const p=await native.properties(signal);
   if(!['Earth','Mars'].includes(before.location.planet)||['latitude','longitude','altitude'].some(k=>!Number.isFinite(before.location[k]))||!Number.isFinite(before.time.jday)||before.time.jday<2086302.5||before.time.jday>2488434.5||before.time.timerate!==0||!Number.isFinite(before.view.fov)||!Array.isArray(direction)||direction.length!==3||!direction.every(Number.isFinite)||Math.hypot(...direction)<.5)throw Error('The active scenario must have a valid paused native scene before editing.');
   requests=displayRequestsWithPrerequisites(requests,p);
   for(const r of requests)if(!p[r.id]?.isWritable)throw Error('This display control is unavailable: '+r.id);
   protectedValues=protectedIds.filter(id=>p[id]).map(id=>[id,p[id].value]);context={site:'scenario',mission:'night-sky',utc:new Date((before.time.jday-2440587.5)*86400000).toISOString().slice(0,19)+'Z',julianDay:before.time.jday,observer:{...before.location},minAltitude:request.minAltitude};output={scenario:sceneContext.id,context,requestedControls:requests,next:'apply_scene_settings'};detail='Read the current paused scenario without resetting its observer, date or camera.';
  }else if(name==='apply_scene_settings'){
   state.validated=false;
   const apply=async(id,value,cleanup)=>{const change=await native.setProperty(id,value,cleanup?AbortSignal.timeout(2000):signal);changes.set(id,{...change,before:changes.get(id)?.before??change.before});onSceneChange(change);};
   if(isDefaultReveal(request.prompt)){
    const final=await dramaticReveal(native,signal,apply);const merged=new Map(requests.map(r=>[r.id,r]));for(const r of final)merged.set(r.id,r);requests=[...merged.values()];
   }
   for(const r of requests)if(!changes.has(r.id)||!controlEqual(changes.get(r.id).value,r.value))await apply(r.id,r.value);
   output={changes:[...changes.values()],next:'validate_scene_edit'};detail='Applied the requested display switches within the current scene.';
  }else if(name==='validate_scene_edit'){await validate();state.validated=true;output={valid:true,next:'create_report'};detail='Verified display readbacks and preserved observer, time, camera, culture and optics.';
  }else{
   if(!state.validated)throw Error('Validate this scene edit before reporting.');const p=await validate();state.result={kind:'celestial',mission:'scenario-edit',context,targets:[],catalogRecords:[],changes:[...changes.values()],question:{question:request.prompt},scenarioContinuation:{id:sceneContext.id,title:sceneContext.title},renderState:{ground:p['LandscapeMgr.landscapeDisplayed']?.value,atmosphere:p['LandscapeMgr.atmosphereDisplayed']?.value,fog:p['LandscapeMgr.fogDisplayed']?.value},answer:{title:'Current scene updated',paragraphs:[...changes.values()].map(c=>c.id+': '+JSON.stringify(c.value)).concat('The current scene, observer, date, viewpoint, sky culture and optics were preserved. ' +(sceneContext.hasPlayback?'Scene buttons reapply their prepared presets; Reset returns to the starting sky.':'The original investigation evidence remains tied to its measured samples.')),sources:[]},validation:{valid:true,scope:'Display readback and preservation of the current scenario context; original scientific evidence belongs to the prepared scenes.'}};state.complete=true;output={complete:true};detail='Published verified scene edits while preserving the scenario controls.';
  }
  phase++;return {output,trace:[name.replaceAll('_',' '),detail]};
 }
 return {state,mode:'celestial-scene-edit',get effects(){return [...changes.values()];},get definitions(){return definitions.filter(d=>d.function.name===names[phase]);},execute};
}
