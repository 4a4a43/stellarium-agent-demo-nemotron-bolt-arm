import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {runtimePath,ownedSkyIdentity} from './runtime.mjs';
const helper=process.env.CELESTIAL_REQUIRE_OWNED==='1'?'session-picker.exe':'picker.exe';
const run=promisify(execFile),base=new URL('../../.local/stellarium/',import.meta.url);
export function validatePick(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['x','y','width','height','at'].includes(k)))throw Error('Invalid sky selection.');
  if(![value.x,value.y,value.width,value.height,value.at].every(Number.isFinite)||value.x<0||value.x>1||value.y<0||value.y>1||!Number.isInteger(value.width)||!Number.isInteger(value.height)||value.width<100||value.width>16384||value.height<100||value.height>16384||Date.now()-value.at>1500||value.at>Date.now()+100)throw Error('Click a fresh, visible sky frame.');
  return value;
}
// No mouse messages. The helper checks executable path and process birth time before restoring.
export async function ensureSunriseDrawable(signal){
  if(process.platform!=='win32')return;
  const id=ownedSkyIdentity();if(!id)throw Error('No sky owned by this session.');const {pid,startedAt}=id;
  await run(fileURLToPath(new URL(helper,base)),[String(pid),fileURLToPath(runtimePath),String(startedAt),'drawable'],{windowsHide:true,signal,timeout:4000});
}
export async function nativePick(value,{identity}={}){
  const p=validatePick(value);if(process.platform!=='win32')throw Error('Native screen selection is currently qualified only on Windows.');
  identity??=ownedSkyIdentity();if(!identity)throw Error('Restart the project planetarium to enable native selection.');
  if(!Number.isInteger(identity.pid)||identity.pid<=0||!Number.isFinite(identity.startedAt))throw Error('Invalid native renderer identity.');
  try{const result=await run(fileURLToPath(new URL(helper,base)),[String(identity.pid),fileURLToPath(runtimePath),String(identity.startedAt),String(p.x),String(p.y),String(p.width),String(p.height)],{windowsHide:true,timeout:4000,maxBuffer:16000});return JSON.parse(result.stdout);}
  catch(e){throw Error(e.code==='ENOENT'?'Build the project native picker before selecting objects.':e.stderr?.trim()||'Native object selection failed.');}
}
