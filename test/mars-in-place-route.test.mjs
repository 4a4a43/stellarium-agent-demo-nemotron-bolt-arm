import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

test('same-window Mars endpoint is opt-in and fails closed without the owned sky',async t=>{
 const {server}=await import('../server.mjs'); await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 t.after(()=>new Promise(ok=>server.close(ok)));
 const base=`http://127.0.0.1:${server.address().port}`;
 const start=async()=>{
  const r=await fetch(base+'/api/celestial/mars-native/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({missionId:randomUUID(),requestId:randomUUID(),presentation:'in-place'})});
  return {status:r.status,error:(await r.json()).error};
 };
 delete process.env.CELESTIAL_MARS_IN_PLACE;
 assert.match((await start()).error,/in-place Mars playback is not enabled/i);
 process.env.CELESTIAL_MARS_IN_PLACE='1';
 try{const r=await start();assert.equal(r.status,400);assert.match(r.error,/idle owned native sky/i);}
 finally{delete process.env.CELESTIAL_MARS_IN_PLACE;}
});
