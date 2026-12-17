import test from 'node:test';
import assert from 'node:assert/strict';
test('angular scale and opposite parity images',async()=>{
 const {geometry,hardware}=await import('../public/lensing-map.js');
 const {radius,images}=geometry(1,.4);assert.ok(Math.abs(radius-.638)<.002);assert.ok(images[0]<0&&images[1]>0);for(const x of images)assert.ok(Math.abs(x-radius**2/x-.4)<1e-10);
 assert.equal(hardware('ANGLE NVIDIA SwiftShader'),false);assert.equal(hardware('ANGLE (NVIDIA, NVIDIA GeForce RTX 5090 Direct3D11)'),true);
});
test('bounded typed plan rejects arbitrary arguments and digest drift',async()=>{
 const {planLens}=await import('../core/experiments/lens-plan.mjs');let calls=0;await assert.rejects(planLens({prompt:'ok',url:'oops'},undefined,()=>{calls++}));assert.equal(calls,0);await assert.rejects(planLens({prompt:'ok'},undefined,async()=>Response.json({models:[]})),/checkpoint/);
});
