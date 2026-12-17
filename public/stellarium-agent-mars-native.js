import {createSkyStream} from './stellarium-agent-stream.js';
// Browser controls carry identities and bounded presentation inputs only.
// Route states and native commands remain on the host. A generation prevents late results
// from resurrecting a closed or replaced mission.
export function marsNativeStatusDelay(state, hidden = false) {
  return !hidden && state?.playing === true ? 120 : 400;
}

export function createMarsNativeView({image,onState,onError,onInspectionError}){
  let lastState = null;
  const publishState = state => { lastState = state; onState?.(state); };
 let owner=null,ready=false,opening=null,generation=0,revision=0,poll=null,queue=Promise.resolve(),resizeTimer=null,commandBusy=false,pendingCamera=null,cameraSending=false,pendingGesture={dx:0,dy:0,zoom:0},gestureSending=false,gestureTimer=null;
 const query=()=>new URLSearchParams(owner).toString();
 const stream=createSkyStream({image,enabled:()=>ready&&!document.hidden,source:()=>'/api/celestial/mars-native/stream?'+query(),shown:frame=>{image.dataset.captureAt=String(frame.at);},error:message=>fail(message)});
 async function request(path,body,signal){const response=await fetch('/api/celestial/mars-native/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal,cache:'no-store',keepalive:path==='control'&&body.action==='close'}),data=await response.json();if(!response.ok)throw Error(data.error||'Native mission request failed.');return data;}
 function release(){
  generation++;opening?.abort();opening=null;ready=false;clearTimeout(poll);clearTimeout(resizeTimer);clearTimeout(gestureTimer);pendingGesture={dx:0,dy:0,zoom:0};pendingCamera=null;stream.dispose();const old=owner;owner=null;
  if(old)return async()=>{await queue;await request('control',{...old,action:'close'});};
 }
 function close(){release()?.().catch(()=>{});}
 function fail(message){close();onError(message);}
 async function refresh(token){
  if(token!==generation||!ready)return;
  try{const expected=revision,response=await fetch('/api/celestial/mars-native/status?'+query(),{cache:'no-store',signal:AbortSignal.timeout(5000)}),state=await response.json();if(!response.ok)throw Error(state.error||'Native mission stopped.');if(token!==generation)return;if(state.error)throw Error(state.error);if(expected===revision&&!commandBusy)publishState(state);if(!document.hidden)void stream.start();}
  catch(e){if(token===generation)fail(e.message);return;}
  if(token===generation)poll=setTimeout(()=>void refresh(token),marsNativeStatusDelay(ready ? lastState : null, document.hidden));
 }
 function command(action,extra={}){
  const token=generation,identity=owner;
  const task=queue.then(async()=>{if(!ready||token!==generation)return;revision++;commandBusy=true;try{const state=await request('control',{...identity,action,...extra},AbortSignal.timeout(8000));if(token===generation)publishState(state);}finally{commandBusy=false;}});queue=task.catch(e=>{if(token===generation){if(['pick','inspect'].includes(action))onInspectionError?.(e.message);else fail(e.message);}});return queue;
 }
 async function flushCamera(){if(cameraSending)return;cameraSending=true;const token=generation;try{while(pendingCamera&&ready&&token===generation){const pose=pendingCamera;pendingCamera=null;await command('camera',pose);}}finally{cameraSending=false;}}
 async function flushGesture(){gestureTimer=null;if(gestureSending)return;gestureSending=true;const token=generation;try{const value=pendingGesture;pendingGesture={dx:0,dy:0,zoom:0};if(ready&&Object.values(value).some(Boolean))await command('view',value);}finally{gestureSending=false;if(token===generation&&Object.values(pendingGesture).some(Boolean))gestureTimer=setTimeout(()=>void flushGesture(),16);}}
 return {release,close,command,get ready(){return ready;},
  get cameraBusy(){return cameraSending||pendingCamera!==null;},
  camera(pose){pendingCamera=pose;void flushCamera();},
  gesture(value){const bound=n=>Math.max(-.5,Math.min(.5,n));for(const k of ['dx','dy','zoom'])pendingGesture[k]=bound(pendingGesture[k]+(value[k]||0));if(!gestureSending&&!gestureTimer)gestureTimer=setTimeout(()=>void flushGesture(),16);},
  async open(missionId,size,{cinematic=false}={}){
   close();const token=generation;owner={missionId,requestId:crypto.randomUUID()};opening=new AbortController();
   const identity=owner,signal=AbortSignal.any([opening.signal,AbortSignal.timeout(40000)]);
   try{let state=await request('start',{...identity,...size},signal);if(token!==generation)return false;if(cinematic)state=await request('control',{...identity,action:'prepare'},signal);if(token!==generation)return false;opening=null;ready=true;publishState(state);void refresh(token);return true;}
   catch(e){if(token===generation)fail(e.name==='TimeoutError'?'Native mission startup timed out. Try opening it again.':e.message);return false;}
  },
  visible(){if(document.hidden){void command('pause');stream.stop();}else if(ready)void stream.start();},
  resize(size){clearTimeout(resizeTimer);if(ready)resizeTimer=setTimeout(()=>void command('resize',size),250);}
 };
}
