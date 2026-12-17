import assert from 'node:assert/strict';
import test from 'node:test';
import * as nativeView from '../public/stellarium-agent-mars-native.js';

test('native Mars telemetry refreshes promptly while the flight is moving', () => {
  assert.equal(typeof nativeView.marsNativeStatusDelay, 'function');
  assert.equal(nativeView.marsNativeStatusDelay({ playing: true }, false), 120);
});

test('native Mars telemetry keeps the slower interval when paused or hidden', () => {
  assert.equal(typeof nativeView.marsNativeStatusDelay, 'function');
  for (const [state, hidden] of [[{ playing: false }, false], [{ playing: true }, true], [null, false]]) {
    assert.equal(nativeView.marsNativeStatusDelay(state, hidden), 400);
  }
});
