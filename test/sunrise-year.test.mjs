import {test} from 'node:test';import assert from 'node:assert/strict';
import {SUNRISE_YEAR,sunriseHourAngle,sunriseSpan,sunriseSampleAt,validateSunriseFrame,prepareSunriseYear,createSunrisePlayback} from '../core/stellarium-agent/sunrise-year.mjs';
import {stellariumAdapter} from '../core/stellarium-agent/adapter.mjs';import {scenarioId} from '../datasets/stellarium-agent/scenarios.mjs';import {createScenarioTools} from '../core/tools/scenario-tools.mjs';
const r=Math.PI/180,latitude=37.3382,longitude=-121.8863;
const reading=t=>{
  const dec=23.44*Math.sin(2*Math.PI*(t-2460755)/365.2422),h=(t+.5+longitude/360-Math.floor(t+.5+longitude/360)-.5)*360;
  const alt=Math.asin(Math.sin(latitude*r)*Math.sin(dec*r)+Math.cos(latitude*r)*Math.cos(dec*r)*Math.cos(h*r))/r;
  return {dec,ra:0,'appSidTm-dd':h,'altitude-geometric':alt,'azimuth-geometric':90};
 };
test('sunrise geometry handles equinox, solstices, both hemispheres and polar non-crossings',()=>{
 assert.ok(Math.abs(sunriseHourAngle(0,0)-90.833333)<1e-5);assert.ok(sunriseHourAngle(40,23.44)>sunriseHourAngle(40,-23.44));assert.ok(sunriseHourAngle(-40,23.44)<sunriseHourAngle(-40,-23.44));assert.equal(sunriseHourAngle(85,23.44),null);assert.equal(sunriseHourAngle(85,-23.44),null);assert.throws(()=>sunriseHourAngle(NaN,0));
});
test('sunrise calendar follows the captured date, handles leap years and stays bounded',()=>{
 assert.equal(sunriseSpan('2026-11-18T23:59:00Z',37).endDate,'2027-11-18');assert.equal(sunriseSpan('2027-06-01',0).days,366);assert.equal(sunriseSpan('2028-02-29',0).endDate,'2029-02-28');assert.throws(()=>sunriseSpan('2026-01-01',70),/higher latitudes/);assert.throws(()=>sunriseSpan('2100-06-01',0),/complete sunrise year/);
 assert.equal(scenarioId({prompt:'Animate where the sun rises over the next year'}),'sunrise-year');assert.equal(scenarioId({prompt:'Why does sunrise change over a year?'}),null);
 assert.throws(()=>createScenarioTools({scenario:'sunrise-year',mission:'night-sky',site:'custom',observer:{name:'Polar',latitude:80,longitude:0,altitude:0},utc:'2026-01-01T00:00:00Z',minAltitude:20}),/higher latitudes/);
});
test('weekly native preparation solves rising crossings and reports independent geometric consistency',async()=>{
 let j=2461362.5;
 const native={status:async()=>({time:{jday:j,timerate:0}}),scenarioTime:async t=>{j=t;},catalogInfo:async()=>reading(j)};
 const plan={original:{properties:{}},scenes:[],measurements:[],sources:[],explanations:[],limitations:[]};await prepareSunriseYear(plan,{utc:'2026-11-18T12:00:00Z',observer:{latitude,longitude}},native);
 assert.equal(plan.sunriseYear.samples.length,54);assert.equal(plan.sunriseYear.samples[0].date,'2026-11-18');assert.equal(plan.sunriseYear.samples.at(-1).date,'2027-11-18');assert.equal(plan.scenes.length,5);assert.ok(plan.sunriseYear.samples.every(s=>Math.abs(s.altitudeDeg-SUNRISE_YEAR.altitudeDeg)<.003));assert.equal(plan.scenes[0].settings['LandscapeMgr.landscapeDisplayed'],false);assert.equal(plan.scenes[0].settings['GridLinesMgr.horizonLineDisplayed'],true);
 await assert.rejects(prepareSunriseYear({...plan},{utc:'2026-11-18T12:00:00Z',observer:{latitude,longitude}},native,AbortSignal.abort()));
});
test('weekly preparation waits for fresh Sun positions rather than refining a stale native frame',async()=>{
 let j=2461362.5,stale;

 let writes=0,reads=0,minimized=true,wakes=0;
 const native={status:async()=>({time:{jday:j,timerate:0}}),ensureSunriseDrawable:async()=>{wakes++;minimized=false;},scenarioTime:async t=>{stale=reading(j);j=t;writes++;},catalogInfo:async()=>{reads++;if(minimized)return reading(2461362.5);const info=stale??reading(j);stale=null;return info;}};
 const plan={original:{properties:{}},scenes:[],measurements:[],sources:[],explanations:[],limitations:[]};
 await prepareSunriseYear(plan,{utc:'2026-11-19',observer:{latitude,longitude}},native,undefined,{waitForUpdate:async()=>{}});
 assert.equal(wakes,1);assert.ok(reads>writes);assert.equal(plan.sunriseYear.samples.length,54);
 assert.ok(plan.sunriseYear.samples.every(sample=>Math.abs(reading(sample.julianDay)['altitude-geometric']-SUNRISE_YEAR.altitudeDeg)<.003));
});

test('sunrise interpolation and native adapter reject arbitrary dates and nonfinite inputs',async()=>{
 const samples=[{day:0,julianDay:2460000,azimuthDeg:60},{day:365,julianDay:2460365,azimuthDeg:120}];assert.equal(sunriseSampleAt(samples,.5).day,183);assert.equal(sunriseSampleAt(samples,1).julianDay,2460365);for(const fraction of [.12,.37,.62,.87]){const point=sunriseSampleAt(samples,fraction);assert.equal(point.day,Math.round(fraction*365));assert.ok(Math.abs((point.julianDay-samples[0].julianDay)-point.day)<1e-8);}assert.throws(()=>sunriseSampleAt(samples,NaN));
 for(const t of [NaN,2459999,2460366])assert.throws(()=>validateSunriseFrame(2460000,2460365,t));assert.throws(()=>validateSunriseFrame(2460000,2460400,2460000));
 const calls=[],native=stellariumAdapter({transport:async(url,options)=>{calls.push(new URL(url).searchParams.get('code'));return new Response('ok');}});await native.sunriseFrame(2460000,2460365,2460100);assert.match(calls[0],/setJDay/);assert.throws(()=>native.sunriseFrame(2460000,2460365,Infinity));assert.equal(calls.length,1);
});
test('sunrise playback drains in-flight frames on pause, resumes, stops on lease expiry and exposes failures',async()=>{
 const samples=[{day:0,julianDay:2460000,azimuthDeg:60},{day:365,julianDay:2460365,azimuthDeg:120}],plan={sunriseYear:{samples,startDay:2460000,startJd:2460000,endJd:2460365,days:365},scenes:[{julianDay:2460000},{julianDay:2460365}]};let ms=0;const frames=[],player=createSunrisePlayback(plan,{sunriseFrame:async(_a,_b,j)=>{frames.push(j);}},{now:()=>ms});
 player.play();ms=1000;await new Promise(r=>setTimeout(r,65));await player.pause();assert.ok(player.snapshot().fraction>0);const n=frames.length;await new Promise(r=>setTimeout(r,70));assert.equal(frames.length,n);player.play();ms+=16000;await new Promise(r=>setTimeout(r,65));await player.pause();assert.match(player.snapshot().error,/viewer/);await player.seek(1);assert.equal(player.snapshot().fraction,1);await player.dispose();
 const broken=createSunrisePlayback(plan,{sunriseFrame:async()=>{throw Error('Native failure');}});await broken.play();assert.match(broken.snapshot().error,/Native failure/);assert.equal(broken.snapshot().playing,false);
});
