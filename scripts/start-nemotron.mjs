import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const mode=process.env.CELESTIAL_WINDOWS_PRESENTATION || 'browser';
if(!['browser','visible'].includes(mode))throw Error('Choose browser or visible for CELESTIAL_WINDOWS_PRESENTATION.');
if(process.platform!=='win32')await import('./local-model-host.mjs');
else {
 process.env.CELESTIAL_REQUIRE_OWNED='1';
 process.env.CELESTIAL_ISOLATED_PREVIEW='1';
 if(mode==='visible')await import('./local-model-host.mjs');
 else {
  const child=spawn(fileURLToPath(new URL('../.local/stellarium/desktop-host.exe',import.meta.url)),[process.execPath,fileURLToPath(new URL('./local-model-host.mjs',import.meta.url))],{windowsHide:true,stdio:['pipe','inherit','inherit']});
  child.once('error',e=>{console.error('Cannot launch private desktop (run scripts/build-desktop-host.ps1): '+e.message);process.exitCode=1;});
  child.once('exit',code=>{process.exitCode=code??1;});
  for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>child.stdin.end());
 }
}
