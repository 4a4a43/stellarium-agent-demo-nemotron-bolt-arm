import assert from 'node:assert/strict';
import test from 'node:test';
import { hardware } from '../public/lensing-map.js';

const spark = 'ANGLE (NVIDIA, NVIDIA RTX Spark N1X (6144-core Blackwell RTX GPU) (0x00002E03) Direct3D11 vs_5_0 ps_5_0, D3D11)';

test('accepts the native RTX Spark N1X WebGL2 renderer', () => {
  assert.equal(hardware(spark), true);
  assert.equal(hardware('ANGLE (NVIDIA, NVIDIA GeForce RTX 5090, D3D11)'), true);
});

test('software-renderer rejection still takes precedence', () => {
  assert.equal(hardware(`${spark} SwiftShader`), false);
  assert.equal(hardware('ANGLE (Microsoft, Microsoft Basic Render Driver, D3D11)'), false);
});
