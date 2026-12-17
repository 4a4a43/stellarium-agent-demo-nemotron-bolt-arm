import test from 'node:test';import assert from 'node:assert/strict';
test('existing selected object is never displaced for reference capture',async()=>{const {captureM31}=await import('../core/experiments/lens-reference.mjs');const r=await captureM31({selected:async()=>({selected:true})},undefined,()=>assert.fail());assert.equal(r.status,'unavailable');assert.match(r.reason,/selection/);});
