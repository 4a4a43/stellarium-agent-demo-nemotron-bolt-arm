import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
import {loadMarsEphemeris,AU_KM,DAY_SECONDS} from '../core/astronomy/mars-ephemeris.mjs';
import {solveLambert,norm,subtract} from '../core/astronomy/lambert.mjs';
import {hohmannReference,propagateCoast,searchMarsTransfer,validateMarsTransfer} from '../core/astronomy/mars-transfer.mjs';
const eph=loadMarsEphemeris(),mu=eph.manifest.solarMuKm3S2,speed=Math.sqrt(mu/AU_KM),period=2*Math.PI*Math.sqrt(AU_KM**3/mu);
test('bundled planetary vectors match all withheld subdaily Horizons samples',()=>{
 const bytes=readFileSync(new URL('../datasets/mars/reference.json',import.meta.url)),pinned=eph.manifest.validation;assert.equal(bytes.length,pinned.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),pinned.sha256);
 const references=JSON.parse(bytes);let count=0;
 for(const [name,rows]of Object.entries(references.bodies))for(const row of rows){const s=eph.state(name,row[0]);assert.ok(norm(subtract(s.r,row.slice(2,5)))<.1);assert.ok(norm(subtract(s.v,row.slice(5,8)))<.000003);assert.ok(Math.abs(s.deltaT-row[1])<.00001);count++;}
 assert.equal(count,128);assert.equal(eph.manifest.bodies.earth.id,399);assert.equal(eph.manifest.bodies.mars.id,499);
});
test('daily states, TDB/UTC conversion and local coverage are bounded without extrapolation',()=>{
 for(const utc of ['2026-01-02T00:00:00.000Z','2026-11-02T20:00:00.000Z','2035-12-30T22:15:32.000Z'])assert.ok(Math.abs(Date.parse(eph.tdbToUtc(eph.utcToTdb(utc)))-Date.parse(utc))<=1);
 for(const jd of [NaN,Infinity,eph.manifest.startJd-1,eph.manifest.endJd+1])assert.throws(()=>eph.state('earth',jd),/outside/);
 assert.throws(()=>eph.state('pluto',eph.manifest.startJd),/Only Earth and Mars/);assert.throws(()=>eph.utcToTdb('2026-11-02'),/valid UTC/);
 assert.throws(()=>eph.utcToTdb('2026-02-30T00:00:00Z'),/valid UTC/);
 const original=eph.state('earth',eph.manifest.startJd);original.r[0]=0;assert.notEqual(eph.state('earth',eph.manifest.startJd).r[0],0);
});
test('Lambert recovers exact circular solutions for short, long and inclined geometry',()=>{
 const quarter=solveLambert([AU_KM,0,0],[0,AU_KM,0],period/4,mu);assert.ok(norm(subtract(quarter.departureVelocity,[0,speed,0]))<1e-9);assert.ok(norm(subtract(quarter.arrivalVelocity,[-speed,0,0]))<1e-9);assert.equal(quarter.prograde,true);
 const long=solveLambert([AU_KM,0,0],[0,AU_KM,0],period*.75,mu,{longWay:true});assert.ok(norm(subtract(long.departureVelocity,[0,-speed,0]))<1e-9);assert.equal(long.prograde,false);
 const angle=.4,tilted=solveLambert([AU_KM,0,0],[0,AU_KM*Math.cos(angle),AU_KM*Math.sin(angle)],period/4,mu);assert.ok(norm(subtract(tilted.departureVelocity,[0,speed*Math.cos(angle),speed*Math.sin(angle)]))<1e-9);
});
test('Hohmann comparison and independent RK4 coast reproduce their analytical baselines',()=>{
 const baseline=hohmannReference(mu);assert.ok(Math.abs(baseline.days-258.91515)<.00001);assert.ok(Math.abs(baseline.phaseAngleDeg-44.36115)<.00001);
 const coast=propagateCoast([AU_KM,0,0],[0,speed,0],period/4,mu,1440);assert.ok(norm(subtract(coast.r,[0,AU_KM,0]))<.001);assert.ok(coast.relativeEnergyError<1e-10);assert.ok(coast.relativeAngularMomentumError<1e-10);
 const arrival=propagateCoast([AU_KM,0,0],[0,45,0],180*DAY_SECONDS,mu,2880),hyperbolic=solveLambert([AU_KM,0,0],arrival.r,180*DAY_SECONDS,mu);assert.ok(norm(subtract(hyperbolic.departureVelocity,[0,45,0]))<1e-6);
});
test('unsupported singular geometry and malformed coast inputs cannot publish a path',()=>{
 for(const r of [[AU_KM,0,0],[-AU_KM,0,0]])assert.throws(()=>solveLambert([AU_KM,0,0],r,period/2,mu),/Collinear/);
 assert.throws(()=>solveLambert([AU_KM,0,0],[0,AU_KM,0],-1,mu),/Invalid/);assert.throws(()=>solveLambert([NaN,0,0],[0,AU_KM,0],1,mu),/Invalid/);
 assert.throws(()=>propagateCoast([AU_KM,0,0],[0,speed,0],period,mu,10001),/bounded/);assert.throws(()=>propagateCoast([1,0,0],[0,speed,0],period,mu),/initial/);
});
test('dated Mars search is deterministic, future-only, scored by vector excess and numerically validated',async()=>{
 const anchor='2026-11-02T20:00:00.000Z',r=await searchMarsTransfer(anchor),again=await searchMarsTransfer(anchor);assert.equal(r.scoreKmS,again.scoreKmS);assert.equal(r.departureUtc,again.departureUtc);assert.deepEqual(r.counts,again.counts);
 assert.ok(Date.parse(r.departureUtc)>=Date.parse(anchor));assert.equal(r.days,308);assert.ok(r.boundaryWinner);assert.ok(r.validation.endpointMissKm<.01);assert.ok(r.validation.stepHalvingDifferenceKm<1);assert.ok(r.validation.validated);assert.equal(r.path.length,241);
 const first=r.path[0],last=r.path.at(-1);assert.deepEqual(first.spacecraftKm,first.earthKm);assert.ok(norm(subtract(last.spacecraftKm,last.marsKm))<10);assert.ok(norm(subtract(first.marsKm,last.marsKm))>1e8);
 assert.equal(r.counts.attempted,r.counts.solved+r.counts.rejected+r.counts.retrograde);assert.equal(r.counts.attempted,r.counts.dates*362);assert.ok(r.counts.attempted<20000);assert.ok(r.c3Km2S2>0);assert.ok(r.elapsedMs<15000);
 const departureJd=first.jd,arrivalJd=last.jd,earth=eph.state('earth',departureJd),mars=eph.state('mars',arrivalJd),solution=solveLambert(earth.r,mars.r,r.days*DAY_SECONDS,mu,{longWay:true});
 const c={...solution,departureJd,arrivalJd,scoreKmS:r.scoreKmS,c3Km2S2:r.c3Km2S2,departureExcessKmS:r.departureExcessKmS,arrivalExcessKmS:r.arrivalExcessKmS};assert.ok(validateMarsTransfer(c).validated);
 assert.throws(()=>validateMarsTransfer({...c,scoreKmS:c.scoreKmS+1}),/validation failed/);assert.throws(()=>validateMarsTransfer({...c,departureVelocity:c.departureVelocity.map((v,i)=>v+(i===0?.01:0))}),/validation failed/);
});
test('mission search cancellation, data limits and later windows retain honest outcomes',async()=>{
 const controller=new AbortController();controller.abort();await assert.rejects(searchMarsTransfer('2026-11-02T20:00:00.000Z',{signal:controller.signal}),/abort/i);
 const mid=new AbortController();await assert.rejects(searchMarsTransfer('2026-11-02T20:00:00.000Z',{signal:mid.signal,onProgress:()=>mid.abort()}),/abort/i);
 await assert.rejects(searchMarsTransfer('2035-01-01T00:00:00.000Z'),/complete three-year/);
 for(const anchor of ['2027-04-01T00:00:00.000Z','2031-12-01T00:00:00.000Z']){const r=await searchMarsTransfer(anchor);assert.ok(r.validation.validated);assert.ok(Date.parse(r.departureUtc)>=Date.parse(anchor));assert.ok(r.days>=150&&r.days<=330);}
});
