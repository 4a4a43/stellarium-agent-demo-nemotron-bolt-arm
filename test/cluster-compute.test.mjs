import test from 'node:test';
import assert from 'node:assert/strict';
import {runCluster} from '../core/experiments/cluster-compute.mjs';

test('rejects unsupported counts and controls before launch', async () => {
  for (const input of [{particleCount:10001},{particleCount:1},{seed:-1},{virialRatio:Infinity},{steps:1}])
    await assert.rejects(runCluster(input), /cluster input/i);
});

test('pre-aborted jobs never start', async () => {
  await assert.rejects(runCluster({}, {signal:AbortSignal.abort()}), {name:'AbortError'});
});
const hardware = {skip:process.env.CLUSTER_HARDWARE_TEST !== '1'};
test('live cancellation releases the worker slot', hardware, async () => {
  const ac = new AbortController();
  const job = runCluster({particleCount:10000},{signal:ac.signal});
  await assert.rejects(runCluster(), /busy/);
  setTimeout(()=>ac.abort(),50);
  await assert.rejects(job,{name:'AbortError'});
  assert.equal((await runCluster({particleCount:2})).simulatedCount,2);
});

test('seed-matched ensembles change energy sign without changing initial positions', hardware, async () => {
  const p={particleCount:313, seed:83};
  const a=await runCluster(p), b=await runCluster({...p,virialRatio:1.5}), repeat=await runCluster(p);
  assert.deepEqual(a.frames,repeat.frames);
  assert.deepEqual(a.frames[0],b.frames[0]); assert.deepEqual(a.massMsun,b.massMsun);
  assert.deepEqual(a.particleIds,b.particleIds); assert.notDeepEqual(a.frames.at(-1),b.frames.at(-1));
  assert.ok(a.diagnostics.history[0].energy<0 && b.diagnostics.history[0].energy>0);
  const other=await runCluster({...p,seed:84}); assert.notDeepEqual(a.frames[0],other.frames[0]);
});

test('full 10k run returns bounded aligned samples and all-system diagnostics', hardware, async () => {
  const a=await runCluster({particleCount:10000});
  assert.equal(a.simulatedCount,10000); assert.equal(a.displayedCount,256);
  assert.equal(new Set(a.particleIds).size,256); assert.ok(a.particleIds.every(id=>id>=0&&id<10000));
  assert.equal(a.massMsun.length,256); assert.ok(a.massMsun.every(m=>m>=0.1&&m<=10));
  assert.equal(a.frames.length,17); assert.equal(a.frames[0].tMyr,0);
  assert.equal(a.frames.at(-1).tMyr,a.parameters.durationMyr);
  for (const [i,f] of a.frames.entries()) {
    assert.equal(f.xyzPc.length,768); assert.ok(f.xyzPc.every(Number.isFinite));
    if(i) assert.ok(f.tMyr>a.frames[i-1].tMyr);
  }
  assert.ok(Buffer.byteLength(JSON.stringify(a))<1024*1024);
  const d=a.diagnostics; assert.ok(Math.abs(d.history[0].virialRatio-0.5)<1e-12);
  assert.ok(d.maxSampledEnergyDriftOverAbsU<1e-4 && d.convergence.endpointMaxPc<1e-3);
  assert.ok(d.twoBody.cpuGpuMaxPc<1e-11 && Math.abs(d.twoBody.order-2)<0.02);
  assert.ok(a.benchmark.primaryGpuKernelMs>0); assert.equal(a.device.type,'CL_DEVICE_TYPE_GPU');
});
