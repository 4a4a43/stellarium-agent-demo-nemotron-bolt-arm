import test from 'node:test';
import assert from 'node:assert/strict';
import {startMarsCatalogLease} from '../core/stellarium-agent/mars-in-place-session.mjs';
import {createNativeMarsPlayer} from '../core/stellarium-agent/mars-native-runtime.mjs';

test('startup waits for native catalog load and close waits for verified rollback',async()=>{
 const order=[];
 const transaction=async use=>{order.push('loaded');try{await use();}finally{order.push('reloaded original');}};
 const l=await startMarsCatalogLease(transaction,{beforeUnload:async()=>order.push('left temporary observer'),afterUnload:async()=>order.push('restored view')});
 assert.deepEqual(order,['loaded']); await Promise.all([l.close(),l.close()]);
 assert.deepEqual(order,['loaded','left temporary observer','reloaded original','restored view']);
});
test('startup failure reaches caller after catalog transaction settles',async()=>{
 const order=[];
 await assert.rejects(startMarsCatalogLease(async()=>{order.push('rollback');throw Error('attach rejected');}),/attach rejected/);
 assert.deepEqual(order,['rollback']);
});
test('a failed observer handoff still attempts catalog rollback and view restoration',async()=>{
 const order=[];
 const l=await startMarsCatalogLease(async use=>{try{await use();}finally{order.push('rollback');}},{beforeUnload:async()=>{throw Error('observer failed');},afterUnload:async()=>order.push('restore')});
 await assert.rejects(l.close(),/observer failed/); assert.deepEqual(order,['rollback','restore']);
});

test('in-place cruise seek holds the requested epoch and resumes the cinematic',async()=>{
 let now=0,tick,jde=100;const io={inPlace:true,rate:async()=>{},epoch:async v=>{jde=v;},jde:async()=>jde,cinematic:async()=>({fov:5}),finishCinematic:async()=>{},stop:async()=>{}};
 const player=createNativeMarsPlayer(io,{days:200,path:[{jd:100},{jd:300}]},{now:()=>now,interval:cb=>{tick=cb;},clear:()=>{}});
 await player.command({action:'tour'});
 for(const span of [2600,12100,2600]){now+=span;tick();await new Promise(setImmediate);}
 assert.equal(player.snapshot().cinematic.phase,'cruise');
 const s=await player.command({action:'seek',fraction:.5});
 assert.equal(s.cinematic.phase,'cruise');assert.equal(s.playing,false);assert.equal(s.fraction,.5);assert.equal(jde,200);
 const resumed=await player.command({action:'play'});assert(resumed.playing);assert.equal(resumed.cinematic.phase,'cruise');await player.stop();
});
