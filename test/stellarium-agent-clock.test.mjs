import test from 'node:test';import assert from 'node:assert/strict';
import {computerClock,validateClockRequest,REAL_TIME_RATE} from '../core/stellarium-agent/clock.mjs';
import {stellariumAdapter} from '../core/stellarium-agent/adapter.mjs';
test('computer clock converts the current instant to Julian days and normal native rate',()=>{
 const reference=Date.UTC(2000,0,1,12);assert.equal(computerClock(reference).julianDay,2451545);assert.equal(computerClock(reference).utc,'2000-01-01T12:00:00Z');assert.equal(REAL_TIME_RATE*86400,1);
 for(const ms of [Date.UTC(2026,9,22,12,0,0,456),Date.UTC(2024,1,29),Date.UTC(2100,11,31)])assert.ok(Math.abs((computerClock(ms).julianDay-2440587.5)*86400000-ms)<1);
 for(const ms of [NaN,Infinity,Date.UTC(1999,11,31),Date.UTC(2101,0,1)])assert.throws(()=>computerClock(ms));
});
test('clock controls reject caller time/rate in live mode and invalid fixed dates',()=>{
 assert.deepEqual(validateClockRequest({mode:'live'}),{mode:'live'});assert.deepEqual(validateClockRequest({mode:'simulation',utc:'2024-02-29T12:00:00Z'}),{mode:'simulation',utc:'2024-02-29T12:00:00Z'});
 for(const body of [null,[],{mode:'script'},{mode:'live',utc:'2024-01-01T00:00:00Z'},{mode:'live',timerate:2},{mode:'simulation',utc:'2026-02-30T00:00:00Z'},{mode:'simulation',utc:'2026-01-01T00:00:00-07:00'},{mode:'simulation',utc:'1999-12-31T00:00:00Z'}])assert.throws(()=>validateClockRequest(body));
});
test('native live clock uses computer time, fixed loopback, normal speed and no redirects',async()=>{
 const calls=[],native=stellariumAdapter({transport:async(url,options)=>{calls.push({url:new URL(url),options});return new Response('ok');}}),before=Date.now();await native.computerTime();const after=Date.now(),c=calls[0];
 const ms=(Number(c.url.searchParams.get('time'))-2440587.5)*86400000;assert.ok(ms>=before-1&&ms<=after+1);assert.equal(Number(c.url.searchParams.get('timerate')),REAL_TIME_RATE);assert.equal(c.url.hostname,'127.0.0.1');assert.equal(c.options.method,'POST');assert.equal(c.options.redirect,'error');
});
