import test from 'node:test';import assert from 'node:assert/strict';import {setTimeout as delay} from 'node:timers/promises';
test('lens route refuses malformed and overlapping jobs; disconnect drains before re-admission',async t=>{
 const transport=globalThis.fetch;let entered,signal;const gate=new Promise(ok=>entered=ok);
 globalThis.fetch=async(url,opts)=>{assert.equal(url,'http://127.0.0.1:11434/api/tags');signal=opts.signal;entered();return new Promise((_,no)=>signal.addEventListener('abort',()=>no(signal.reason),{once:true}));};t.after(()=>globalThis.fetch=transport);
 const {server}=await import('../server.mjs');await new Promise(ok=>server.listen(0,'127.0.0.1',ok));t.after(()=>new Promise(ok=>server.close(ok)));const url=`http://127.0.0.1:${server.address().port}/api/experiments/lensing`;
 const post=(body,opts={})=>transport(url,{method:'POST',body:JSON.stringify(body),...opts});assert.equal((await post({prompt:'x',shell:'not allowed'})).status,400);assert.equal((await post({prompt:'x'},{headers:{Origin:'https://elsewhere.invalid'}})).status,403);
 const controller=new AbortController(),pending=post({prompt:'lens'},{signal:controller.signal});await gate;assert.equal((await post({prompt:'lens'})).status,409);controller.abort();await assert.rejects(pending,{name:'AbortError'});for(let i=0;i<100&&!signal.aborted;i++)await delay(10);assert.ok(signal.aborted);assert.equal((await post({prompt:''})).status,400);
});
