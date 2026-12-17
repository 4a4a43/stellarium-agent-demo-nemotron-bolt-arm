import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {resolve} from 'node:path';

// Opt-in: use an installed Chromium browser. No live model, native renderer, or GPU.
const exe=process.env.GRAVITY_TEST_BROWSER;
function fixtures(){
 window.gravityCalls=[];
 window.fetch=async(url,opts={})=>{
  if(String(url).startsWith('/api/experiments/gravity')){
   window.gravityCalls.push([url,opts]);
   if(opts.method==='POST')return Response.json({runId:'test-run'});
   const points=[0,1].map(t=>({body:'=test',variant:'baseline',xAU:t,yAU:-t,tDays:t}));
   const paths=[...points,...points.map(p=>({...p,variant:'variant',yAU:p.tDays}))];
   return Response.json({status:'completed',result:{simulation:{paths,diagnostics:{baseline:{conservation:[{tDays:0,energyRelativeDrift:0,lzRelativeDrift:0}]}},benchmark:{fixture:true}},reference:{status:'unsupported'},trace:['<img src=x onerror=alert(1)>']}});
  }
  if(url==='/api/run')throw Error('Wrong Ask route');
  return Response.json(url==='/api/status'?{mode:'Fixture'}:{available:false,connected:false});
 };
}
async function exercise(){
 const $=id=>document.getElementById(id),check=(ok,msg)=>{if(!ok)throw Error(msg);};
 try{
  await import('/app.js');const select=$('celestial-example'),options=[...select.options];
  if(location.pathname==='/'){check(!options.some(o=>o.value==='gravity_playground')&&!document.querySelector('.gravity-panel'),'root modified');}
  else{
   check(options.slice(1,5).map(o=>o.textContent).join('|')==='1 · Reveal the Universe Around Us|2 · The Sky in 190,000 Years|3 · Next Stop: Mars|4 · A Year of Sunrises','featured labels');
   check(options.length===11&&options[5].value==='star_cluster'&&options[5].textContent==='5 · Star Cluster Evolution'&&!options[5].disabled&&options[6].value==='gravitational_lensing'&&options[6].textContent==='6 · Gravitational Lensing Lab'&&!options[6].disabled&&options[7].disabled&&options[7].textContent==='7 · Gravitational Playground — on hold'&&options.slice(8).every(o=>o.disabled),'gates');
   select.value='star_cluster';select.dispatchEvent(new Event('change'));check($('prompt').value.includes('Hyades')&&!window.gravityCalls.length,'cluster draft');
   // Unblock only the fixture to retain coverage of the parked implementation.
   options[7].disabled=false;select.value='gravity_playground';select.dispatchEvent(new Event('change'));const panel=document.querySelector('.gravity-panel');
   check($('prompt').value==='What if Jupiter had twice its mass?'&&panel.querySelector('select').value==='small','defaults');
   $('prompt').value='Triple the mass of Jupiter';$('prompt').dispatchEvent(new Event('input'));
   check(!window.gravityCalls.length&&select.value==='gravity_playground','selection or edit submitted');
   panel.querySelector('select').value='medium';panel.querySelector('input').value='9';$('run').click();
   for(let i=0;i<50&&!panel.querySelector('canvas');i++)await new Promise(r=>setTimeout(r,10));
   check(JSON.stringify(JSON.parse(window.gravityCalls[0][1].body))===JSON.stringify({prompt:'Triple the mass of Jupiter',preset:'medium',seed:9}),'edited request');
   check(panel.querySelectorAll('canvas').length===2&&!panel.querySelector('img')&&panel.querySelectorAll('.gravity-exports button').length===4,'result, exports or unsafe markup');
   const blobs=new Map(),downloads=new Map();URL.createObjectURL=blob=>{const url='blob:fixture/'+blobs.size;blobs.set(url,blob);return url;};
   HTMLAnchorElement.prototype.click=function(){downloads.set(this.download,blobs.get(this.href));};
   for(const button of panel.querySelectorAll('.gravity-exports button'))button.click();
   for(let i=0;i<100&&downloads.size<4;i++)await new Promise(r=>setTimeout(r,10));
   check(JSON.parse(await downloads.get('gravity-run.json').text()).request.seed===9,'JSON record');
   check((await downloads.get('gravity-paths.csv').text()).includes(`"'=test"`),'CSV protection');
   for(const filename of ['gravity-paths.png','gravity-conservation.png'])check(downloads.get(filename)?.type==='image/png'&&downloads.get(filename).size>100,'PNG export');
   const box=panel.getBoundingClientRect(),sky=document.querySelector('.celestial-viewport').getBoundingClientRect();
   check(sky.width>0&&Math.abs(document.querySelector('.orbit-stage').getBoundingClientRect().width-sky.width)<4&&panel.closest('#mission-panel'),'layout');
   select.value='reveal';select.dispatchEvent(new Event('change'));check(panel.hidden&&!document.body.classList.contains('gravity-selected'),'companion remained');
  }
  document.body.dataset.testOutcome='pass';
 }catch(e){document.body.dataset.testOutcome=e.message;}
}
for(const [route,width] of [['/stellarium-agent',1280],['/stellarium-agent',420],['/',1280]])test(`gravity picker browser ${route} ${width}px`,{skip:!exe},async()=>{
 const {server:assets}=await import('../server.mjs');const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 const fixture=createServer((req,res)=>{
  if(req.url===route){res.setHeader('Content-Type','text/html');res.end(html.replace('</head>',`<script>(${fixtures})();</script></head>`).replace('</body>',`<script type="module">(${exercise})();</script></body>`));}
  else if(req.url.startsWith('/api/')){res.writeHead(403);res.end();}else assets.emit('request',req,res);
 });
 await new Promise(r=>fixture.listen(0,'127.0.0.1',r));const profile=await mkdtemp(resolve('.gravity-test-'));
 try{const {stdout}=await promisify(execFile)(exe,['--headless','--disable-extensions','--no-first-run','--disable-background-networking','--disable-gpu',`--user-data-dir=${profile}`,`--window-size=${width},850`,'--virtual-time-budget=4000','--dump-dom',`http://127.0.0.1:${fixture.address().port}${route}`],{timeout:40000,maxBuffer:4000000});
  assert.equal(stdout.match(/<body[^>]*data-test-outcome="([^"]*)"/)?.[1],'pass');
 }finally{fixture.closeAllConnections();await new Promise(r=>fixture.close(r));await rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:150});}
});
