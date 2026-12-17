import {ollamaClient} from '../inference/ollama.mjs';
import {objectSchema,validateArguments} from '../stellarium-agent/control-schema.mjs';
import {targetMeasurement} from '../stellarium-agent/science.mjs';

export const MODEL='nemotron-bolt:latest';
export const CHECKPOINT='a7c71809405a8d04083dbad04b585c6d72332ec416612be353557f24949f547a';
const schema=objectSchema({massMultiplier:{type:'number',minimum:0.25,maximum:4}});
const tool={type:'function',function:{name:'plan_gravity',description:'Set hypothetical Jupiter mass in multiples of its real mass.',parameters:schema}};

export async function planGravity(prompt,signal,fetchImpl=fetch){
  const tags=await fetchImpl('http://127.0.0.1:11434/api/tags',{redirect:'error',signal});
  const installed=tags.ok&&(await tags.json()).models?.find(m=>m.name===MODEL);
  if(installed?.digest!==CHECKPOINT)throw Error('Installed local model does not match the gravity checkpoint. No fallback is allowed.');
  const infer=ollamaClient(MODEL,fetchImpl);
  const {message,metrics}=await infer({signal,tools:[tool],messages:[
    {role:'system',content:'Extract the requested Jupiter mass multiplier, not its physical mass. Two times is 2; half is 0.5. Default to 2 only if unspecified. Do not clamp out-of-range requests. Use only the plan_gravity numeric tool; never generate code.'},
    {role:'user',content:prompt}
  ]});
  const call=message.tool_calls[0].function;
  validateArguments(call.arguments,schema);
  return {massMultiplier:call.arguments.massMultiplier,modelUsage:{model:MODEL,digest:CHECKPOINT,...metrics,
    metadataNotice:'Checkpoint metadata reports gemma4 / 7.5B / Q4_K_M, not verified NVIDIA Nemotron 4B identity or licensing.'}};
}

export const unavailable=reason=>({status:'unavailable',viewSupported:false,reason});
const rad=Math.PI/180, wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function direction(raw){const v=JSON.parse(raw);if(!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite)||Math.abs(Math.hypot(...v)-1)>.001)throw Error('Invalid native direction.');return v;}
function angle(a,b){return Math.acos(Math.max(-1,Math.min(1,a.reduce((s,x,k)=>s+x*b[k],0)/(Math.hypot(...a)*Math.hypot(...b)))))/rad;}
const atmosphere='LandscapeMgr.atmosphereDisplayed';
export async function jupiterReference(native,signal,capture){
 let pose,original,originalAtmosphere,originalTime,changedAtmosphere=false,mutated=false,result;
 try{
  const s=await native.status(signal),p=await native.properties(signal),v=direction((await native.horizontalView(signal)).altAz);
  const fov=s.view?.fov,altitudeDeg=Math.asin(v[2]/Math.hypot(...v))/rad;
  if(s.location?.planet!=='Earth'||(await native.selected(signal)).selected!==false||p['StelMovementMgr.tracking']?.value!==false||p['StelMovementMgr.equatorialMount']?.value!==false||!Number.isFinite(fov)||fov<.1||fov>120||Math.abs(altitudeDeg)>89)throw Error('Starting camera or selection cannot be restored safely.');
  pose={azimuthDeg:(540-Math.atan2(v[1],v[0])/rad)%360,altitudeDeg,fov};original=v;
  const ctx={julianDay:s.time.jday,observer:s.location};
  const measurement=targetMeasurement('Jupiter',await native.info('Jupiter',signal),ctx),sun=targetMeasurement('Sun',await native.info('Sun',signal),ctx);
  if(measurement.altitudeDeg<5||p['SolarSystem.planetsDisplayed']?.value!==true||p['Oculars.enableOcular']?.value!==false||p['Oculars.enableCCD']?.value!==false)throw Error('Jupiter is below the 5° clearance or the planet display is unavailable.');
  if(typeof p[atmosphere]?.value!=='boolean')throw Error('Unknown native atmosphere state.');
  originalAtmosphere=p[atmosphere].value;originalTime=s.time;mutated=true;
  if(sun.altitudeDeg>-6&&p[atmosphere].value){changedAtmosphere=true;await native.setProperty(atmosphere,false,signal);}
  const requestedFov=.12;await native.catalogFocus('Jupiter',requestedFov,signal);
  async function verify(){
   const selected=await native.selected(signal),now=await native.status(signal),info=selected.info;
   if(!selected.selected||info?.name!=='Jupiter'||![info.raJ2000,info.decJ2000].every(Number.isFinite))throw Error('Native selection did not verify as Jupiter.');
   const m=targetMeasurement('Jupiter',info,{julianDay:now.time.jday,observer:now.location});
   const ra=info.raJ2000*rad,d=info.decJ2000*rad;
   const angleDeg=angle(direction((await native.view(signal)).j2000),[Math.cos(ra)*Math.cos(d),Math.sin(ra)*Math.cos(d),Math.sin(d)]);
   if(!(angleDeg<requestedFov/10&&Math.abs(now.view.fov-requestedFov)<.0012&&m.altitudeDeg>=5&&info['above-horizon']===true))throw Error('Native Jupiter center, horizon or FOV did not verify.');
   return {selected:info.name,angleDeg,fovDeg:now.view.fov,measurement:m,utc:now.time.utc,observer:now.location};
  }
  const before=await verify(),frame=await capture(),after=await verify();
  result={status:'verified',viewSupported:true,label:'Jupiter · native Stellarium reference',before,after,capturedAtUtc:new Date(frame.at).toISOString(),jpeg:frame.bytes.toString('base64'),sunAltitudeDeg:sun.altitudeDeg,qualification:`Rendered planetarium view, not a telescope observation or the hypothetical simulation. Atmosphere ${changedAtmosphere?'temporarily hidden':p[atmosphere].value?'on':'off'}; geometric altitude does not guarantee local visibility.`};
 }catch(e){result=unavailable(e.message);}
 finally{
  if(mutated){const cleanup=AbortSignal.timeout(15000);try{
   try{await native.stopTracking(cleanup);}finally{if(changedAtmosphere)await native.setProperty(atmosphere,true,cleanup);}
   await native.scenarioCamera(pose,cleanup);
   const read=async()=>{
    const state=await native.status(cleanup),vector=direction((await native.horizontalView(cleanup)).altAz),props=await native.properties(cleanup);
    return {vector,errorDeg:angle(original,vector),fov:state.view.fov,selected:(await native.selected(cleanup)).selected,tracking:props['StelMovementMgr.tracking']?.value,atmosphere:props[atmosphere]?.value,time:state.time};
   };
   await wait(500);const first=await read();
   // Horizontal read/write altitude can differ slightly with native refraction.
   // Correct only a small measured vertical residual; verify the full vector again.
   if(first.errorDeg>=.03&&first.errorDeg<.5){
    const measured=Math.atan2(first.vector[2],Math.hypot(...first.vector.slice(0,2)))/rad;
    await native.scenarioCamera({...pose,altitudeDeg:2*pose.altitudeDeg-measured},cleanup);
   }
   await wait(500);const last=await read();
   if(!(last.errorDeg<.03&&Math.abs(last.fov-pose.fov)<.02&&last.selected===false&&last.tracking===false&&last.atmosphere===originalAtmosphere))throw Error(`direction error=${last.errorDeg}deg, fov=${last.fov}/${pose.fov}, selected=${last.selected}, tracking=${last.tracking}, atmosphere=${last.atmosphere}/${originalAtmosphere}`);
   result.restoration={verified:true,errorDeg:last.errorDeg,originalFovDeg:pose.fov,actualFovDeg:last.fov,original:{vector:original,pose,selected:false,tracking:false,atmosphere:originalAtmosphere,time:originalTime},first,last};
  }catch(e){throw Error('Jupiter reference restoration failed: '+e.message);}}
 }
 signal.throwIfAborted();return result;
}
