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

test('remaining cinematic time is continuous across the tempo change', () => {
  assert.equal(typeof runtime.createMarsNativePacing, 'function');
  const pacing = runtime.createMarsNativePacing(261, 45);
  near(pacing.secondsLeft(1), 0);
  near(pacing.secondsLeft(pacing.closeupStart), 4 / 0.55);
  near(pacing.secondsLeft(pacing.slowStart), 6 / 0.55);
  near(pacing.secondsLeft(pacing.slowStart - 1 / 261), 6 / 0.55 + 1 / 5.8);
  assert.ok(pacing.secondsLeft(0) < 56);
});
