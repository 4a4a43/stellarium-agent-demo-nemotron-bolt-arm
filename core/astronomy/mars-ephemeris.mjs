import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

export const DAY_SECONDS=86400,AU_KM=149597870.7;
const directory=new URL('../../datasets/mars/',import.meta.url);
let cached;
export function loadMarsEphemeris(){
 if(cached)return cached;
 const manifest=JSON.parse(readFileSync(new URL('manifest.json',directory),'utf8')),tables={};
 if(manifest.schemaVersion!==1||manifest.stepDays!==1||manifest.timeScale!=='TDB'||manifest.endJd<=manifest.startJd||!Number.isFinite(manifest.solarMuKm3S2))throw Error('Unsupported local Mars ephemeris manifest.');
 for(const name of ['earth','mars']){
  const entry=manifest.bodies[name];if(entry.file!==name+'.bin'||entry.records!==manifest.endJd-manifest.startJd+1||entry.bytes!==entry.records*56)throw Error('Invalid local planetary state layout.');
  const bytes=readFileSync(new URL(entry.file,directory));
  if(bytes.length!==entry.bytes||createHash('sha256').update(bytes).digest('hex')!==entry.sha256)throw Error('Local Mars ephemeris integrity check failed.');
  tables[name]=bytes;
 }
 function row(name,index){return Array.from({length:7},(_,i)=>tables[name].readDoubleLE(index*56+i*8));}
 function offset(jd){if(!Number.isFinite(jd)||jd<manifest.startJd||jd>manifest.endJd)throw Error('Date is outside the bundled 2026–2035 planetary data.');return jd-manifest.startJd;}
 function state(name,jd){
  if(!Object.hasOwn(tables,name))throw Error('Only Earth and Mars planetary states are bundled.');
  const index=offset(jd),i=Math.min(Math.floor(index),manifest.bodies[name].records-2),t=index-i,a=row(name,i),b=row(name,i+1),t2=t*t,t3=t2*t;
  const r=[],v=[];
  for(let k=0;k<3;k++){
   r.push((2*t3-3*t2+1)*a[k+1]+(t3-2*t2+t)*DAY_SECONDS*a[k+4]+(-2*t3+3*t2)*b[k+1]+(t3-t2)*DAY_SECONDS*b[k+4]);
   v.push(((6*t2-6*t)*a[k+1]+(3*t2-4*t+1)*DAY_SECONDS*a[k+4]+(-6*t2+6*t)*b[k+1]+(3*t2-2*t)*DAY_SECONDS*b[k+4])/DAY_SECONDS);
  }
  return {r,v,deltaT:a[0]+t*(b[0]-a[0])};
 }
 function utcToTdb(utc){
  if(typeof utc!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(utc)||!Number.isFinite(Date.parse(utc))||new Date(utc).toISOString()!==(utc.includes('.')?utc:utc.replace('Z','.000Z')))throw Error('A valid UTC clock snapshot is required.');
  const ut=Date.parse(utc)/86400000+2440587.5;let jd=ut;
  for(let i=0;i<3;i++)jd=ut+state('earth',jd).deltaT/DAY_SECONDS;
  return jd;
 }
 function tdbToUtc(jd){return new Date((jd-2440587.5-state('earth',jd).deltaT/DAY_SECONDS)*86400000).toISOString();}
 cached={manifest:structuredClone(manifest),state,utcToTdb,tdbToUtc};return cached;
}
