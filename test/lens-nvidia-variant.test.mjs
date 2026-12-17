import assert from 'node:assert/strict';
import test from 'node:test';
import { planLens } from '../core/experiments/lens-plan.mjs';

const tag = 'nvidia-bolt-e4b-gguf-exp:q4-k-m';
const digest = 'ad05ee19aa07e4401f4be6d2e95f0366aad1414cfccabbb2587df6c0895173e3';
const optIn = { CELESTIAL_LENS_NVIDIA_VARIANT: '1', LOCAL_MODEL: tag };
const request = { prompt: 'How does a massive object bend light?' };
const mockOllama = (models, options = { mass: 1, alignment: 0, resolution: 256 }) => {
  const calls = [];
  return { calls, fetch: async (url, init) => {
    const path = new URL(url).pathname;
    const body = init?.body && JSON.parse(init.body);
    calls.push({ path, body });
    if (path === '/api/tags') return Response.json({ models });
    if (path === '/api/chat') return Response.json({ done: true, model: body.model, message: { role: 'assistant', content: JSON.stringify({ tool: 'plan_lens', arguments: options }) } });
    throw Error('Unexpected endpoint');
  } };
};

test('explicit lensing variant verifies and uses the exact NVIDIA checkpoint', async () => {
  const server = mockOllama([{name:tag,digest}]);
  const plan = await planLens(request, undefined, server.fetch, optIn);
  assert.equal(server.calls[1].body.model, tag);
  assert.equal(plan.model, tag);
  assert.equal(plan.digest, digest);
});

test('default lensing and mismatched variant digests still refuse inference', async () => {
  for (const [env, models] of [[{}, [{name:tag,digest}]], [optIn, [{name:tag,digest:'0'.repeat(64)}]]]) {
    const server = mockOllama(models);
    await assert.rejects(planLens(request, undefined, server.fetch, env), /checkpoint mismatch/);
    assert.deepEqual(server.calls.map(c=>c.path), ['/api/tags']);
  }
});

test('the variant does not accept out-of-schema AI output', async () => {
  const server = mockOllama([{name:tag,digest}], {mass:9,alignment:0,resolution:256});
  await assert.rejects(planLens(request, undefined, server.fetch, optIn), /outside the control limits/);
  assert.equal(server.calls[1].body.model, tag);
});
