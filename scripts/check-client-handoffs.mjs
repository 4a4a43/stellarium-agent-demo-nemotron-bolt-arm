// Loopback static app only. No model, production API dispatch or native process.
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import {server as assets} from '../server.mjs';
import {searchMarsTransfer} from '../core/astronomy/mars-transfer.mjs';
const name=process.argv[2]||'matrix';if(!/^[a-z-]+$/.test(name))throw Error('Invalid evidence name');
const reset=name.startsWith('reset-'),journal=['journal','journal-reduced'].includes(name);
const dir=journal?'evaluations/investigation-journal':reset?'evaluations/reset-sky/client':'evaluations/experiment-handoffs/client';await mkdir(dir,{recursive:true});
const html=await readFile('public/index.html','utf8'),driver=await readFile('scripts/fixtures/client-handoffs.js','utf8');
const route=name==='shell'?null:await searchMarsTransfer('2026-11-23T00:00:00Z');
let finish;const result=new Promise(r=>finish=r);
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/stellarium-agent'){res.setHeader('Content-Type','text/html');res.end(html.replace('</head>','<script src="/fixture.js"></script></head>'));}
 else if(path==='/fixture.js'){res.setHeader('Content-Type','text/javascript');res.end('const fixtureRoute='+JSON.stringify(route)+';'+driver+(reset?await readFile('scripts/fixtures/reset-sky.js','utf8'):''));}
 else if(path==='/evidence'){let body='';for await(const chunk of req)body+=chunk;res.end('ok');finish(JSON.parse(body));}
 else if(path.startsWith('/api/')){res.writeHead(403);res.end('Unmocked API');}
 else assets.emit('request',req,res);
});await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
const profile=await mkdtemp(resolve(dir,'edge-'));const edge=spawn(process.env.BROWSER_EXE||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':'chromium'),['--headless',...(name==='journal-reduced'?['--force-prefers-reduced-motion']:[]),'--disable-background-networking','--no-first-run','--disable-extensions','--window-size=1500,900',`--user-data-dir=${profile}`,`http://127.0.0.1:${port}/stellarium-agent?mode=${name}`],{stdio:'ignore'});
let timer;try{const data=await Promise.race([result,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Browser fixture timed out')),240000);edge.once('error',reject);})]);data.port=port;data.at=new Date().toISOString();await writeFile(`${dir}/${name}.json`,JSON.stringify(data,null,2));console.log(name,data.rows.length,'rows',data.errors);if((name==='shell'&&data.rows.length!==1)||(journal&&data.rows.length!==8)||data.errors.length||data.rows.some(r=>!r.pass))process.exitCode=1;}
finally{clearTimeout(timer);if(edge.pid&&edge.exitCode===null&&edge.signalCode===null){const exited=new Promise(r=>edge.once('exit',r));edge.kill();await exited;}server.closeAllConnections();server.close();await rm(profile,{recursive:true,force:true,maxRetries:12,retryDelay:200});}
