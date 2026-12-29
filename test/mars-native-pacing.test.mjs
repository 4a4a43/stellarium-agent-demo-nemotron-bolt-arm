import assert from 'node:assert/strict';
import test from 'node:test';
import * as runtime from '../core/stellarium-agent/mars-native-runtime.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

test('Mars cruise keeps the prior pace and slows before its native close-up', () => {
  assert.equal(typeof runtime.createMarsNativePacing, 'function');
  const pacing = runtime.createMarsNativePacing(261, 45);
  near(pacing.rateAt(0.5), 5.8);
  near((1 - pacing.slowStart) * 261, 6);
  near((1 - pacing.closeupStart) * 261, 4);
  assert.ok(pacing.closeupStart > pacing.slowStart);
  near(pacing.rateAt(pacing.closeupStart), 0.55);
  near(pacing.rateAt(1), 0);
});

test('the same-window show tour targets 15 seconds without shortening the Mars zoom', async () => {
  async function tour(inPlace) {
    let now=0, tick, epoch=100, anchor=0, rate=0;
    const stages=[];
    const epochs=[];
    const current=()=>epoch+((now-anchor)/1000)*rate;
    const io={inPlace,jde:async()=>current(),rate:async v=>{epoch=current();anchor=now;rate=v;},
      epoch:async v=>{epochs.push([current(),v]);epoch=v;anchor=now;},cruiseEpoch:async v=>{epochs.push([current(),v]);epoch=v;anchor=now;},cinematic:async (target,seconds)=>{stages.push({target,seconds,rate});return {fov:5};},finishCinematic:async()=>{},stop:async()=>{}};
    const player=runtime.createNativeMarsPlayer(io,{days:258,path:[{jd:100},{jd:358}]},{now:()=>now,interval:cb=>{tick=cb;},clear:()=>{}});
    await player.command({action:'tour'});
    for(now=100;now<=90000;now+=100){
      tick();await new Promise(setImmediate);
      if(player.snapshot().cinematic.phase==='arrival')break;
    }
    assert.equal(player.snapshot().fraction,1);
    assert.equal(player.snapshot().playing,false);
    assert.equal(current(),358);
    await player.stop();
    return {arrived:now,stages,epochs};
  }
  const show=await tour(true), standard=await tour(false);
  const cruiseWrites=show.epochs.slice(0,-1);
  assert.ok(cruiseWrites.every(([before,after])=>after>=before),JSON.stringify(cruiseWrites));
  assert.ok(cruiseWrites.length>=3);
  // The clock-only budget leaves headroom for observed native API and camera settling.
  assert.ok(show.arrived>=10300 && show.arrived<=11100,`controller elapsed: ${show.arrived}ms`);
  assert.deepEqual(show.stages.map(s=>s.target),['Earth','overview','reframe','mars-center','Mars']);
  near(show.stages.at(-1).rate,0.55);
  assert.ok(Math.abs(show.stages.at(-1).seconds-standard.stages.at(-1).seconds)<=.11,
    `show zoom ${show.stages.at(-1).seconds}s vs standard ${standard.stages.at(-1).seconds}s`);
});

test('delayed approach handoff caps progress and ignores duplicate play without rewinding', async()=>{
  let now=0,tick,epoch=100,clock=0,anchor=0,release,started=false;
  const jde=()=>epoch+clock*(now-anchor)/1000;
  const set=v=>{epoch=v;anchor=now;};
  const io={inPlace:true,jde:async()=>jde(),rate:async v=>{
    set(jde());clock=v;
    if(v===.55&&!started){started=true;await new Promise(r=>{release=r;});}
  },epoch:async v=>{assert.ok(v>=jde(),`epoch moved backward: ${jde()} > ${v}`);set(v);},
    cruiseEpoch:async v=>set(v),cinematic:async()=>({fov:5}),finishCinematic:async()=>{},stop:async()=>{}};
  const player=runtime.createNativeMarsPlayer(io,{days:258,path:[{jd:100},{jd:358}]},{now:()=>now,interval:cb=>{tick=cb;},clear:()=>{}});
  await player.command({action:'tour'});
  for(now=100;now<=8000&&!started;now+=100){tick();await new Promise(setImmediate);}
  assert.ok(started);
  const repeated=player.command({action:'play'});
  now+=500;tick();
  const waiting=player.snapshot().fraction;
  release();await repeated;await new Promise(setImmediate);
  assert.ok(player.snapshot().fraction>=waiting,'progress rewound at handoff');
  now+=200;tick();await new Promise(setImmediate);
  assert.equal(player.snapshot().error,null);
  assert.equal(player.snapshot().playbackDaysPerSecond,.55);
  await player.stop();
});

test('Play received while arrival is settling does not replay the tour',async()=>{
  let now=0,tick,jde=100,finish,settling=false;
  const io={inPlace:true,rate:async()=>{},epoch:async v=>{jde=v;},jde:async()=>jde,cruiseEpoch:async v=>{jde=v;},cinematic:async()=>({fov:5}),stop:async()=>{},finishCinematic:async target=>{
    if(target==='Mars'){settling=true;await new Promise(r=>{finish=r;});}
  }};
  const player=runtime.createNativeMarsPlayer(io,{days:258,path:[{jd:100},{jd:358}]},{now:()=>now,interval:cb=>{tick=cb;},clear:()=>{}});
  await player.command({action:'tour'});
  for(now=100;now<20000&&!settling;now+=100){tick();await new Promise(setImmediate);}
  assert.ok(settling);
  const duplicate=player.command({action:'play'}); finish();await duplicate;await new Promise(setImmediate);
  assert.equal(player.snapshot().fraction,1);assert.equal(player.snapshot().playing,false);assert.equal(jde,358);
  await player.stop();
});

test('sampled cruise reports only applied progress when a slow write is followed by Pause',async()=>{
  let now=0,tick,jde=100,release,waiting=false;
  const io={inPlace:true,rate:async()=>{},epoch:async v=>{jde=v;},jde:async()=>jde,cruiseEpoch:async v=>{
    waiting=true;await new Promise(r=>{release=r;});jde=v;
  },cinematic:async()=>({fov:5}),finishCinematic:async()=>{},stop:async()=>{}};
  const player=runtime.createNativeMarsPlayer(io,{days:258,path:[{jd:100},{jd:358}]},{now:()=>now,interval:cb=>{tick=cb;},clear:()=>{}});
  await player.command({action:'tour'});
  for(now=100;now<8000&&!waiting;now+=100){tick();await new Promise(setImmediate);}
  assert.ok(waiting);
  now+=650;tick();const before=player.snapshot().fraction;
  const pause=player.command({action:'pause'});release();const held=await pause;
  assert.ok(held.fraction>=before,`progress rewound from ${before} to ${held.fraction}`);
  near(held.fraction,(jde-100)/258);
  await player.stop();
});

test('a queued Manual control cannot be followed by a stale cruise write',async()=>{
  let now=0,tick,jde=100,rate,release;
  const io={inPlace:true,rate:async v=>{rate=v;},epoch:async v=>{jde=v;},jde:async()=>jde,
    cruiseEpoch:async v=>{jde=v;rate=0;},cinematic:async()=>({fov:5}),finishCinematic:async()=>{},
    stars:async()=>{await new Promise(r=>{release=r;});},stop:async()=>{}};
  const player=runtime.createNativeMarsPlayer(io,{days:258,path:[{jd:100},{jd:358}]},{now:()=>now,interval:cb=>{tick=cb;},clear:()=>{}});
  await player.command({action:'tour'});
  for(now=100;now<8000&&player.snapshot().cinematic.phase!=='cruise';now+=100){tick();await new Promise(setImmediate);}
  assert.equal(player.snapshot().cinematic.phase,'cruise');
  const stars=player.command({action:'stars',enhanced:true});await new Promise(setImmediate);
  const manual=player.command({action:'manual'});tick();release();
  await Promise.all([stars,manual]);await new Promise(setImmediate);
  const s=player.snapshot();assert.equal(s.cinematic.phase,'manual');assert.ok(s.playing);near(rate,s.playbackDaysPerSecond);
  await player.stop();
});

test('remaining cinematic time is continuous across the tempo change', () => {
  assert.equal(typeof runtime.createMarsNativePacing, 'function');
  const pacing = runtime.createMarsNativePacing(261, 45);
  near(pacing.secondsLeft(1), 0);
  near(pacing.secondsLeft(pacing.closeupStart), 4 / 0.55);
  near(pacing.secondsLeft(pacing.slowStart), 6 / 0.55);
  near(pacing.secondsLeft(pacing.slowStart - 1 / 261), 6 / 0.55 + 1 / 5.8);
  assert.ok(pacing.secondsLeft(0) < 56);
});
