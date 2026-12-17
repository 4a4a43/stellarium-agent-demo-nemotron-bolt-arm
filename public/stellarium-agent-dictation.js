import {encodeDictationWav,DICTATION_RATE,DICTATION_LIMIT} from './dictation-audio.js';

export function createCelestialDictation({isBlocked=()=>false}={}){
 const $=id=>document.getElementById(id),button=$('celestial-dictate'),cancelButton=$('celestial-dictation-cancel'),status=$('celestial-dictation-status'),prompt=$('prompt'),ask=$('run');
 const wave=$('celestial-dictation-wave'),waveLabel=$('celestial-dictation-level'),waveSvg=$('celestial-dictation-wave-svg'),reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
 const levels=new Float32Array(36),bars=Array.from(levels,(_,i)=>{const bar=document.createElementNS('http://www.w3.org/2000/svg','rect');bar.setAttribute('x',String(i*4+1));bar.setAttribute('width','2');bar.setAttribute('rx','1');waveSvg.append(bar);return bar;});
 let waveEnergy=0,waveSamples=0,lastWaveAt=0;
 let state='idle',visible=false,generation=0,stream=null,context=null,node=null,source=null,sink=null,timer=null,limitTimer=null,request=null,chunks=[],sampleCount=0,previousAskDisabled=false,initialText='';
 const supported=Boolean(navigator.mediaDevices?.getUserMedia&&window.AudioContext&&window.AudioWorkletNode&&window.isSecureContext);
 const message=(text,error=false)=>{status.textContent=text;status.dataset.error=String(error);};
 function render(){
  button.disabled=!supported||!visible||isBlocked()||['requesting','transcribing'].includes(state);
  button.dataset.recording=String(state==='listening');button.setAttribute('aria-pressed',String(state==='listening'));
  const label=state==='listening'?'Stop dictation':'Dictate question on this device';button.setAttribute('aria-label',label);button.title=label;
  cancelButton.hidden=state==='idle';prompt.readOnly=state!=='idle';prompt.setAttribute('aria-busy',String(state==='transcribing'));
  wave.hidden=state!=='listening';
  if(state!=='idle')ask.disabled=true;
 }
 function resetWave(){
  levels.fill(0);waveEnergy=0;waveSamples=0;lastWaveAt=0;wave.dataset.level='0';waveLabel.textContent='Mic input';wave.setAttribute('aria-label','Microphone input; waiting for audio.');
  for(const bar of bars){bar.setAttribute('y','15');bar.setAttribute('height','2');}
 }
 function sampleWave(samples){
  for(const value of samples)waveEnergy+=value*value;waveSamples+=samples.length;
  const now=performance.now();if(now-lastWaveAt<(reducedMotion.matches?200:50)||!waveSamples)return;
  const rms=Math.sqrt(waveEnergy/waveSamples);waveEnergy=0;waveSamples=0;lastWaveAt=now;
  levels.copyWithin(0,1);levels[levels.length-1]=rms;
  for(let i=0;i<bars.length;i++){
   // A nonlinear display gain makes quiet speech legible; this is activity, not a calibrated meter.
   const value=reducedMotion.matches?rms:levels[i],height=2+Math.min(1,Math.sqrt(value)*2.2)*26;
   bars[i].setAttribute('y',((32-height)/2).toFixed(2));bars[i].setAttribute('height',height.toFixed(2));
  }
  const detected=rms>=0.003;wave.dataset.level=rms.toFixed(4);waveLabel.textContent=detected?'Audio':'Quiet';wave.setAttribute('aria-label',detected?'Microphone input: audio detected. This is not transcription confidence.':'Microphone input: quiet.');
 }
 function release(){
  resetWave();
  clearInterval(timer);timer=null;clearTimeout(limitTimer);limitTimer=null;if(node){node.port.onmessage=null;node.disconnect();node=null;}source?.disconnect();source=null;sink?.disconnect();sink=null;
  stream?.getTracks().forEach(t=>t.stop());stream=null;if(context){void context.close().catch(()=>{});context=null;}
 }
 function idle(){release();chunks=[];sampleCount=0;state='idle';ask.disabled=previousAskDisabled||isBlocked();render();}
 function cancel(text='Dictation cancelled. Your question is unchanged.'){
  if(state==='idle')return;generation++;request?.abort();request=null;idle();message(text);
 }
 async function finish(){
  if(state!=='listening')return;state='transcribing';release();render();message('Transcribing on this device…');const current=generation;
  try{
   const wav=encodeDictationWav(chunks);chunks=[];request=new AbortController();
   const response=await fetch('/api/speech/transcribe',{method:'POST',headers:{'Content-Type':'audio/wav'},body:wav,signal:request.signal});
   const result=await response.json();if(current!==generation)return;
   if(!response.ok)throw Error(result.error||'Local transcription failed.');
   if(!result.text||result.noSpeech){message('No clear speech detected. Try again or type your question.');return;}
   if(prompt.value!==initialText){message('The question changed while dictating. Please dictate again; your edit was preserved.',true);return;}
   prompt.value=result.text;prompt.dispatchEvent(new Event('input',{bubbles:true}));message('Transcribed locally. Review your question, then select Ask local agent.');
  }catch(error){if(current===generation)message(error.name==='NotAllowedError'?'Microphone access was denied. Allow it in your browser or type your question.':error.message,true);}
  finally{if(current===generation){request=null;idle();prompt.focus();}}
 }
 async function start(){
  if(state!=='idle'||!visible||isBlocked()||!supported)return;const current=++generation;previousAskDisabled=ask.disabled;initialText=prompt.value;state='requesting';render();message('Preparing local dictation…');
  try{
   request=new AbortController();const response=await fetch('/api/speech/status',{signal:request.signal});const ready=await response.json();if(current!==generation)return;if(!response.ok||!ready.available)throw Error(ready.reason||'Local dictation is unavailable. You can still type.');request=null;
   message('Allow microphone access if your browser asks.');
   const acquired=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
   if(current!==generation){acquired.getTracks().forEach(t=>t.stop());return;}stream=acquired;
   stream.getAudioTracks()[0].addEventListener('ended',()=>cancel('Microphone disconnected. Your question is unchanged.'),{once:true});
   context=new AudioContext({sampleRate:DICTATION_RATE});if(context.sampleRate!==DICTATION_RATE||!context.audioWorklet)throw Error('This browser does not support local audio capture at 16 kHz. Type your question instead.');
   const audio=context;await audio.audioWorklet.addModule('/dictation-worklet.js');if(current!==generation)return;
   source=audio.createMediaStreamSource(stream);node=new AudioWorkletNode(audio,'dictation-recorder');sink=audio.createGain();sink.gain.value=0;source.connect(node);node.connect(sink);sink.connect(audio.destination);await audio.resume();if(current!==generation)return;
   chunks=[];sampleCount=0;state='listening';render();message('Listening · 0 s. Stop to transcribe; the result replaces the question.');
   node.port.onmessage=event=>{if(state!=='listening')return;const remaining=DICTATION_RATE*DICTATION_LIMIT-sampleCount,take=event.data.subarray(0,remaining);if(take.length){chunks.push(take);sampleCount+=take.length;sampleWave(take);}if(sampleCount>=DICTATION_RATE*DICTATION_LIMIT)void finish();};
   timer=setInterval(()=>message(`Listening · ${Math.floor(sampleCount/DICTATION_RATE)} / ${DICTATION_LIMIT} s. Select the microphone again to stop.`),1000);
   limitTimer=setTimeout(()=>void finish(),DICTATION_LIMIT*1000);
  }catch(error){if(current===generation){message(error.name==='NotAllowedError'?'Microphone access was denied. Allow it in your browser or type your question.':error.name==='NotFoundError'?'No microphone was found. Connect one or type your question.':error.message,true);request=null;idle();}}
 }
 button.addEventListener('click',()=>{if(state==='listening')void finish();else void start();});cancelButton.addEventListener('click',()=>cancel());
 $('celestial-home').addEventListener('click',()=>cancel());$('celestial-example').addEventListener('change',()=>cancel('Scenario changed. Dictation cancelled.'));
 document.addEventListener('celestial-scenario-changing',()=>cancel());document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel('Dictation stopped when you left this window.');});window.addEventListener('pagehide',()=>cancel());
 document.querySelector('.celestial-query-bar').addEventListener('keydown',event=>{if(event.key==='Escape'&&state!=='idle'){event.preventDefault();cancel();}});
 resetWave();message(supported?'Dictate in English on this device. Review the text before asking.':'Microphone capture is unavailable in this browser. Typed questions still work.');render();
 return {get busy(){return state!=='idle';},visible(value){visible=value;if(!value)cancel('Dictation stopped when you left Stellarium Agent.');render();},update(){if(isBlocked())cancel('Dictation stopped while the agent runs.');render();}};
}
