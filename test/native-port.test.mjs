import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {nativePortOccupied} from '../core/stellarium-agent/runtime.mjs';

test('native port guard refuses a listener and permits a released loopback port', async () => {
  const server = createServer(socket => socket.end());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const {port} = server.address();
  try {
    assert.equal(await nativePortOccupied(port), true);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
  assert.equal(await nativePortOccupied(port), false);
});
