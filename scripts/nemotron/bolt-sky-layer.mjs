import {existsSync} from 'node:fs';
process.env.CELESTIAL_ISOLATED_PREVIEW='1';
const root=new URL('../../',import.meta.url);
const {stellariumAdapter}=await import(new URL('core/stellarium-agent/adapter.mjs',root));
const ids=Object.freeze({atmosphere:'LandscapeMgr.atmosphereDisplayed',ground:'LandscapeMgr.landscapeDisplayed',lines:'ConstellationMgr.linesDisplayed',boundaries:'ConstellationMgr.boundariesDisplayed',labels:'ConstellationMgr.namesDisplayed',artwork:'ConstellationMgr.artDisplayed',zodiac:'ConstellationMgr.zodiacDisplayed'});
const [layer,mode,...extra]=process.argv.slice(2);
if(extra.length||!Object.hasOwn(ids,layer)||!['status','on','off'].includes(mode))throw Error('Usage: bolt-sky-layer.mjs <atmosphere|ground|lines|boundaries|labels|artwork|zodiac> <status|on|off>');
const r=await fetch('http://127.0.0.1:3217/api/celestial/status',{signal:AbortSignal.timeout(5000)});
if(!r.ok)throw Error(`Backend status HTTP ${r.status}`);
const s=await r.json();
if(!s.connected||s.activeScenario!==null||s.clockMode!=='live'||s.native?.time?.isTimeNow!==true||s.native?.location?.planet!=='Earth'||existsSync(new URL('.local/stellarium/mars-in-place-recovery.ini',root))||existsSync(new URL('mars-cinematic-recovery.ini',import.meta.url)))throw Error('Expected idle live Earth and no recovery marker; no changes made.');
const a=stellariumAdapter(), id=ids[layer];
const before=(await a.properties())[id]?.value;
if(typeof before!=='boolean')throw Error('Native layer state unavailable; no changes made.');
if(mode==='status'){console.log(`${layer}: ${before?'on':'off'} (native readback; no changes made)`);}
else {
  const wanted=mode==='on';
  if(before!==wanted)await a.setProperty(id,wanted);
  const [p,n]=await Promise.all([a.properties(),a.status()]);
  if(p[id]?.value!==wanted||n.view?.fov!==s.native.fov)throw Error('Requested layer or unchanged FOV did not verify.');
  console.log(`${layer}: ${before?'on':'off'} → ${mode}; verified native readback, FOV unchanged.`);
}
