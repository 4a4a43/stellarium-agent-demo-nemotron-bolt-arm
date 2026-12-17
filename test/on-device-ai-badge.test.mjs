import assert from 'node:assert/strict';
import test from 'node:test';
import { writeOnDeviceAiBadge } from '../public/device-info.js';

const tag = 'nvidia-bolt-e4b-gguf-exp:q4-k-m';
const newBadge = () => ({ textContent: '', title: '' });

test('both startup and completed runs name the exact NVIDIA model and retain the Ollama tag', () => {
  for (const mode of [`Local model · ${tag}`, `Local agent: ${tag}`]) {
    const badge = newBadge();
    writeOnDeviceAiBadge(badge, mode);
    assert.equal(badge.textContent, 'NVIDIA Nemotron 3.5 Bolt E4B');
    assert.equal(badge.title, `Ollama tag: ${tag}`);
  }
});

test('the pinned tag and fallback labels are not relabelled as the NVIDIA experiment', () => {
  const badge = newBadge();
  writeOnDeviceAiBadge(badge, `Local agent: ${tag}`);
  for (const mode of ['Local agent: nemotron-bolt:latest', 'Deterministic controller', `Local agent: ${tag}-other`]) {
    writeOnDeviceAiBadge(badge, mode);
    assert.equal(badge.textContent, mode);
    assert.equal(badge.title, '');
  }
});
