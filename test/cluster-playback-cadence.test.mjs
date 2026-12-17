import assert from 'node:assert/strict';
import test from 'node:test';
import * as runtime from '../core/stellarium-agent/future-sky.mjs';

test('Hyades render time counts toward the next frame budget', () => {
  assert.equal(typeof runtime.clusterFrameWaitMs, 'function');
  assert.equal(runtime.clusterFrameWaitMs(0), 33);
  assert.equal(runtime.clusterFrameWaitMs(18), 15);
  assert.equal(runtime.clusterFrameWaitMs(25), 8);
});

test('a slow Hyades renderer yields without accumulating a full extra wait', () => {
  assert.equal(typeof runtime.clusterFrameWaitMs, 'function');
  assert.equal(runtime.clusterFrameWaitMs(33), 4);
  assert.equal(runtime.clusterFrameWaitMs(90), 4);
  assert.equal(runtime.clusterFrameWaitMs(-5), 33);
});

test('pausing between Hyades frames is a normal hold, not a playback error', async () => {
  const rendered = Promise.withResolvers();
  const native = { clusterFrame: async () => { rendered.resolve(); } };
  const plan = {
    id: 'star_cluster',
    futureSky: { startJd: 2451545, durationMs: 25_000, years: 190_000, days: 69_397_500, direction: [1, 0, 0], fov: 16 },
  };
  const playback = runtime.createFuturePlayback(plan, native);
  void playback.play();
  await rendered.promise;
  await new Promise(setImmediate);
  await playback.pause();
  assert.equal(playback.snapshot().playing, false);
  assert.equal(playback.snapshot().error, null);
});

test('a transient native timeout retries the same Hyades epoch instead of ending the journey', async () => {
  const epochs = [];
  const rendered = Promise.withResolvers();
  const native = { clusterFrame: async (_start, day) => {
    epochs.push(day);
    if (epochs.length === 1) throw new DOMException('Native frame timed out', 'TimeoutError');
    rendered.resolve();
  } };
  const plan = { id: 'star_cluster', futureSky: { startJd: 2451545, durationMs: 25_000, years: 190_000, days: 69_397_500, direction: [1, 0, 0], fov: 16 } };
  const playback = runtime.createFuturePlayback(plan, native);
  try {
    await Promise.race([playback.play(), rendered.promise]);
    await new Promise(setImmediate);
    await playback.pause();
    assert.ok(Number.isFinite(epochs[0]));
    assert.deepEqual(epochs.slice(0, 2), [epochs[0], epochs[0]]);
    assert.equal(playback.snapshot().error, null);
    assert.ok(playback.snapshot().updates >= 1);
  } finally {
    await playback.pause();
  }
});
