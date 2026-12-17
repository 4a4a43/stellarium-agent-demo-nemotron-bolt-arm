import {readFile,mkdir,mkdtemp,writeFile,unlink,rmdir,stat} from 'node:fs/promises';import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {execFile} from 'node:child_process';import {promisify} from 'node:util';
import {tmpdir} from 'node:os';import {join} from 'node:path';
import {inspectSpeechWav,MAX_SPEECH_SECONDS} from './wav.mjs';
const exec=promisify(execFile),root=new URL('../../.local/speech/',import.meta.url);
const artifacts=JSON.parse(await readFile(new URL('../../datasets/speech/artifacts.json',import.meta.url)));
const runtimeFiles=JSON.parse(await readFile(new URL('../../datasets/speech/runtime-files.json',import.meta.url)));
const binary=new URL('runtime/whisper-cli.exe',root),model=new URL(artifacts.model.file,root);
let verifiedSignature='';
export function speechStatus(){
 const available=process.platform==='win32'&&process.arch==='x64'&&existsSync(model)&&runtimeFiles.every(f=>existsSync(new URL('runtime/'+f.file,root)));
 return {available,engine:'whisper.cpp',version:artifacts.version,model:artifacts.model.name,quantization:artifacts.model.quantization,language:'en',execution:'local CPU',maxSeconds:MAX_SPEECH_SECONDS,
  ...(!available?{reason:'Local speech runtime/model is not staged for this platform. Typed questions still work. See docs/celestial-dictation.md.'}:{})};
}
async function verifySpeechArtifacts(){
 if(!speechStatus().available)throw Error(speechStatus().reason);
 const files=[{...artifacts.model,url:model},...runtimeFiles.map(f=>({...f,url:new URL('runtime/'+f.file,root)}))];
 const signature=(await Promise.all(files.map(async f=>{const s=await stat(f.url);if(s.size!==f.bytes)throw Error('Local speech artifact size mismatch. Restage the pinned speech artifacts.');return s.size+':'+s.mtimeMs;}))).join('|');
 if(signature===verifiedSignature)return;
 for(const f of files)if(createHash('sha256').update(await readFile(f.url)).digest('hex')!==f.sha256)throw Error('Local speech artifact integrity mismatch. Restage the pinned speech artifacts.');
 verifiedSignature=signature;
}
async function runWhisper(wav,signal){
 try{
  const {stdout}=await exec(fileURLToPath(binary),['-m',fileURLToPath(model),'-f',wav,'-l','en','-t','4','-bo','1','-bs','1','-nf','-ng','-nt','-np','--prompt','Astronomy terms: Stellarium, Mars, Saturn, Sirius, Phobos, galactic grid, ecliptic, constellations.'],{cwd:fileURLToPath(new URL('runtime/',root)),windowsHide:true,shell:false,timeout:45000,maxBuffer:65536,signal});
  return stdout;
 }catch(error){if(signal?.aborted)throw Error('Dictation cancelled.');throw Error('Local speech recognition failed or timed out. Try a shorter recording or type your question.');}
}
export function createSpeechTranscriber({verify=verifySpeechArtifacts,execute=runWhisper,temporaryRoot=tmpdir()}={}){
 let busy=false;
 return async function transcribe(bytes,{signal}={}){
  const audio=inspectSpeechWav(bytes);if(busy)throw Error('Another recording is being transcribed. Try again shortly.');
  signal?.throwIfAborted();busy=true;let directory,wav;
  try{
   await verify();signal?.throwIfAborted();
   if(audio.rms<0.001)return {text:'',noSpeech:true,seconds:audio.seconds,engine:speechStatus().engine,model:artifacts.model.name};
   await mkdir(temporaryRoot,{recursive:true});directory=await mkdtemp(join(temporaryRoot,'rtx-science-dictation-'));wav=join(directory,'input.wav');await writeFile(wav,bytes);signal?.throwIfAborted();
   const output=await execute(wav,signal);signal?.throwIfAborted();
   const text=output.replace(/\[BLANK_AUDIO\]|\(silence\)/gi,'').replace(/\s+/g,' ').trim();
   if(text.length>4000)throw Error('The transcript is too long. Record a shorter question.');
   return {text,noSpeech:!text,seconds:audio.seconds,engine:'whisper.cpp',model:artifacts.model.name};
  }finally{try{if(wav)await unlink(wav);}finally{try{if(directory)await rmdir(directory);}finally{busy=false;}}}
 };
}
