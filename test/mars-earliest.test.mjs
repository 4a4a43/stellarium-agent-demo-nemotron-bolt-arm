import test from 'node:test';
import assert from 'node:assert/strict';
import {loadMarsEphemeris,DAY_SECONDS} from '../core/astronomy/mars-ephemeris.mjs';
import {solveLambert,norm,subtract} from '../core/astronomy/lambert.mjs';
import {mkdtemp,copyFile,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {searchMarsTransfer, verifyMarsMission} from '../core/astronomy/mars-transfer.mjs';
for (const [ask, earliestDate, expected] of [
 ['2026-12-31T23:59:59.999Z',undefined,'2027-01-01'],
 ['2028-02-28T00:00:00.000Z',undefined,'2028-02-29'],
 ['2026-12-02T18:00:00.000Z','2029-05-01','2029-05-01'],
]) test(`daily TDB samples respect UTC calendar floor: ${expected}`,async()=>{
 const r=await searchMarsTransfer(ask,{earliestDate});assert.equal(r.bounds.firstDepartureUtc.slice(0,10),expected);
 const leap=expected==='2028-02-29';assert.equal(r.departureUtc.slice(0,10),leap?'2028-03-10':expected);
 assert.equal(r.waitSeconds,(Date.parse(r.departureUtc)-Date.parse(ask))/1000);assert.ok(r.waitSeconds>0);
 assert.equal(r.counts.dates,leap?11:1);assert.equal(r.counts.attempted,r.counts.dates*362);assert.ok(verifyMarsMission(r).validated);
 assert.throws(()=>verifyMarsMission({...r,anchorUtc:r.departureUtc,waitSeconds:0}));
 assert.throws(()=>verifyMarsMission({...r,waitSeconds:NaN}));
});
test('selected score equals the independent lower bound on the first day (favorable alignment)',async()=>{
 const r=await searchMarsTransfer('2026-12-02T22:00:00.000Z'),e=loadMarsEphemeris(),jd=r.path[0].jd,earth=e.state('earth',jd);let min=Infinity;
 for(let d=150;d<=330;d++){const mars=e.state('mars',jd+d);for(const longWay of [false,true]){
  const s=solveLambert(earth.r,mars.r,d*DAY_SECONDS,e.manifest.solarMuKm3S2,{longWay});
  if(s.prograde&&s.perihelionKm>=695700)min=Math.min(min,norm(subtract(s.departureVelocity,earth.v))+norm(subtract(s.arrivalVelocity,mars.v)));
 }}assert.equal(r.scoreKmS,min);assert.ok(verifyMarsMission(r).validated);
});
test('cold loader refuses a damaged pinned table before a search can run',async()=>{
 const root=await mkdtemp(join(tmpdir(),'mars-pin-'));try{
  const code=join(root,'core/astronomy'),data=join(root,'datasets/mars');await mkdir(code,{recursive:true});await mkdir(data,{recursive:true});
  const module=join(code,'mars-ephemeris.mjs');await copyFile(new URL('../core/astronomy/mars-ephemeris.mjs',import.meta.url),module);
  for(const f of ['manifest.json','earth.bin','mars.bin'])await copyFile(new URL('../datasets/mars/'+f,import.meta.url),join(data,f));
  const bytes=await readFile(join(data,'mars.bin'));bytes[0]^=1;await writeFile(join(data,'mars.bin'),bytes);
  const cold=await import(pathToFileURL(module));assert.throws(()=>cold.loadMarsEphemeris(),/integrity check failed/);
 }finally{await rm(root,{recursive:true,force:true});}
});
