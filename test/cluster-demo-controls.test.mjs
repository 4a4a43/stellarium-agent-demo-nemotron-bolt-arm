import assert from 'node:assert/strict';
import test from 'node:test';
import * as ui from '../public/stellarium-agent-future-sky.js';

test('Today and future compare endpoints without releasing the native scenario', () => {
  assert.equal(typeof ui.futureSkyComparison, 'function');
  assert.deepEqual(ui.futureSkyComparison(0), { index: 0 });
  assert.deepEqual(ui.futureSkyComparison(1), { index: 1 });
});

test('endpoint comparison unlocks after playback and stays locked during an investigation', () => {
  assert.equal(typeof ui.futureSkyComparisonDisabled, 'function');
  assert.equal(ui.futureSkyComparisonDisabled({ playing: false, investigating: false }), false);
  for (const flag of ['playing', 'investigating', 'returned', 'cancelled']) {
    assert.equal(ui.futureSkyComparisonDisabled({ [flag]: true }), true);
  }
});
