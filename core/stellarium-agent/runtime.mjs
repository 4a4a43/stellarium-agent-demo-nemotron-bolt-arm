import {existsSync,readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {createConnection} from 'node:net';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {minorCatalogWithDiscoveries} from './discovery-catalog.mjs';
const base=new URL('../../.local/stellarium/',import.meta.url);
export const framePath=new URL('profile/frames/celestial-live.jpg',base);
export const runtimePath=new URL('win64/app/stellarium.exe',base);
const profile=new URL('profile/',base),secret=new URL('password.txt',base);let owned, birth;
export const ownedSkyIdentity=()=>ownsSky()?{pid:owned.pid,startedAt:birth}:null;
export const isolatedPreview=process.env.CELESTIAL_ISOLATED_PREVIEW==='1';
export const skyPort=isolatedPreview?8295:8095;
export const ownsSky=()=>Boolean(owned?.pid&&owned.exitCode===null&&owned.signalCode===null);
export function nativePortOccupied(port){
  return new Promise((resolve,reject)=>{
    const socket=createConnection({host:'127.0.0.1',port});
    const finish=value=>{socket.destroy();resolve(value);};
    socket.once('connect',()=>finish(true));
    socket.once('error',error=>{socket.destroy();if(error.code==='ECONNREFUSED')resolve(false);else reject(error);});
    socket.setTimeout(700,()=>finish(true));
  });
}
export async function startIsolatedSky(){
  if(ownsSky())return {started:true,owned:true};
  const occupied=await nativePortOccupied(skyPort);
  if(occupied&&!ownsSky())throw Error(`The isolated Stellarium port ${skyPort} is occupied.`);
  return launchStellarium();
}
export const credential=()=>existsSync(secret)?readFileSync(secret,'utf8').trim():'';
export const runtimeAvailable=()=>existsSync(runtimePath);
export function launchStellarium(){
  if(ownsSky())return {started:true,owned:true};
  if(!runtimeAvailable())throw Error('Stellarium is not staged. See README.md for the required offline runtime.');
  mkdirSync(new URL('frames/',profile),{recursive:true});
  const minorPath=new URL('data/ssystem_minor.ini',profile);
  mkdirSync(new URL('data/',profile),{recursive:true});
  writeFileSync(minorPath,minorCatalogWithDiscoveries(readFileSync(existsSync(minorPath)?minorPath:new URL('win64/app/data/ssystem_minor.ini',base),'utf8')));
  if(!existsSync(secret))writeFileSync(secret,randomBytes(32).toString('hex'));
  const cfg=readFileSync(new URL('default_cfg.ini',base),'utf8').replace('@STELLARIUM_PUBLIC_VERSION@','26.3').replace(/(fullscreen\s*=\s*)true/,'$1false').replace(/(maximum_fps\s*=\s*)\d+/,(_,prefix)=>prefix+'30').replace(/(flag_search_online\s*=\s*)true/,'$1false').replace(/(selected_object_info\s*=\s*)all/,'$1short').replace(/(location\s*=\s*)auto/,'$1San Jose, United States');
  // Qualified scenario plugins use embedded catalogs only; updates are disabled before initialization.
  const start=cfg.indexOf('[plugins_load_at_startup]'),end=cfg.indexOf('\n[',start+1);
  const isolated=cfg.slice(0,start)+'[plugins_load_at_startup]\nRemoteControl = true\nOculars = true\nExoplanets = true\nSatellites = true\nSupernovae = true\n'+cfg.slice(end)+`\n[RemoteControl]\nautostart = true\nport = ${skyPort}\nuse_password = true\npassword = ${credential()}\nenable_cors = false\nmin_threads = 1\nmax_threads = 4\n`;
  const offline=isolated+'\n[Exoplanets]\nupdates_enabled=false\nenable_at_startup=false\n[Satellites]\nupdates_enabled=false\nlast_update=2026-06-24T11:02:20\nshow_satellite_hints=false\nshow_satellite_labels=false\norbit_line_flag=false\n[Supernovae]\nupdates_enabled=false\n';
  mkdirSync(new URL('modules/Oculars/',profile),{recursive:true});
  writeFileSync(new URL('modules/Oculars/ocular.ini',profile),readFileSync(new URL('../../datasets/stellarium-agent/scenario-optics.ini',import.meta.url)));
  writeFileSync(new URL('config.ini',profile),offline);
  // This interactive renderer must remain drawable; hidden/minimized rendering
  // is not qualified. The future desktop capture shell owns its presentation.
  const startedAt=birth=Date.now();owned=spawn(fileURLToPath(runtimePath),['--user-dir',fileURLToPath(profile),'--config-file',fileURLToPath(new URL('config.ini',profile)),'--screenshot-dir',fileURLToPath(new URL('frames/',profile)),'--full-screen','no','--latitude','37.3382','--longitude','-121.8863','--altitude','25','--fov','70'],{cwd:fileURLToPath(new URL('win64/app/',base)),windowsHide:false,stdio:'ignore'});
  if(owned.pid)writeFileSync(new URL('process.json',base),JSON.stringify({pid:owned.pid,startedAt}));
  owned.on('error',()=>{});return {started:true,owned:true};
}
export function stopOwnedStellarium(){if(owned&&owned.exitCode===null)owned.kill();owned=null;}
