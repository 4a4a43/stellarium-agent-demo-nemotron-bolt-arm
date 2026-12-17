import {readFile} from 'node:fs/promises';
// Exercise the actual HTTP handler, without touching native or model services.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {server} from '../server.mjs';
server.listen(0,'127.0.0.1');
try {
  await once(server,'listening');
  const base=`http://127.0.0.1:${server.address().port}`;
  async function get(path){const res=await fetch(base+path);assert.equal(res.status,200,path);return res;}
  for(const path of ['/','/stellarium-agent','/mars-transfer']) assert.match(await (await get(path)).text(),/<html/i);
  const agentHtml=await (await get('/stellarium-agent')).text();
  for(const path of ['/stellarium-agent/','/celestial-app','/celestial-app/']) assert.equal(await (await get(path)).text(),agentHtml,path);
  for(const path of ['/app.js','/kaizen-foundations.css','/nvidia-logo.svg','/mars-scenario.js']) await get(path);
  for(const name of ['basic-commands.js','investigation-journal.js','stellarium-agent-app-shell.js','stellarium-agent-app.css']) {
    const res=await get('/'+name);assert.match(res.headers.get('content-type'),name.endsWith('.js')?/javascript/:/css/);
    assert.deepEqual(Buffer.from(await res.arrayBuffer()),await readFile(new URL('../public/'+name,import.meta.url)));
  }
  assert.deepEqual(await (await get('/api/celestial/journal?id=unknown')).json(),[]);
  const status=await (await get('/api/status')).json();
  assert.equal(status.local,true);
  assert.equal(status.nativeStellariumGui,process.env.CELESTIAL_NATIVE_GUI==='1');
  assert.ok((await (await get('/api/observations?dataset=planet')).json()).points.length>0);
  assert.ok((await (await get('/api/real-observations?id=kepler69-q3')).json()).points.length>0);
  const release=await fetch(base+'/api/celestial/handoff',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  assert.equal(release.status,200);assert.deepEqual(await release.json(),{released:true});
  console.log('PASS: HTML routes and compatibility aliases, canvas assets, local status, synthetic and Kepler measurements');
} finally {server.close();server.closeAllConnections();}
