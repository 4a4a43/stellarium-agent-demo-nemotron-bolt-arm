import test from 'node:test';
import assert from 'node:assert/strict';
import * as cluster from '../core/stellarium-agent/star-cluster.mjs';
test('cluster intro gates motion until arrival; cancellation drains a pending glide',async()=>{
 let release, started, motion=0;const reached=new Promise(r=>started=r);
 const playback={snapshot:()=>({playing:false}),pause:async()=>{},play:async()=>{motion++},seek:async()=>{}};
 const p=cluster.withClusterIntro(playback,async(signal,phase)=>{phase('glide');started();await new Promise(r=>release=r);signal.throwIfAborted();});
 const task=p.play();await reached;assert.equal(p.snapshot().phase,'glide');assert.equal(motion,0);const stopped=p.pause();release();await stopped;await task;assert.equal(motion,0);assert.equal(p.snapshot().playing,false);
});
