// Source-only handoff: compare published pins, never regenerate manifests or fetch inputs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {DATASET_IDS, GENERATOR_VERSION, lightCurve} from '../datasets/astronomy/synthetic.mjs';
import {SAMPLE_COUNT, SAMPLE_GENERATOR_VERSION, generateTeachingSample} from '../datasets/astronomy/sample-bank.mjs';
import {inspectObservations, observationHash} from '../core/astronomy/observations.mjs';
import {loadMarsEphemeris} from '../core/astronomy/mars-ephemeris.mjs';
const bytes=p=>readFileSync(new URL('../'+p,import.meta.url));
const json=p=>JSON.parse(bytes(p));
function check(path,hash,size){const b=bytes(path);if(size!==undefined)assert.equal(b.length,size,path);assert.equal(createHash('sha256').update(b).digest('hex'),hash,path);}
const k='datasets/astronomy/real/kepler69-q3/',kp=json(k+'manifest.json');check(k+'observations.json',kp.dataSha256,kp.dataBytes);
const mp=json('datasets/mars/manifest.json').validation;check('datasets/mars/reference.json',mp.sha256,mp.bytes);
loadMarsEphemeris();
const css=json('public/vendor/kaizen/upstream.json').bundled;check('public/vendor/kaizen/'+css.file,css.sha256,css.bytes);
for(const [file,hash] of Object.entries(json('vendor/jpeg-js/upstream.json').files))check('vendor/jpeg-js/'+file,hash);
let count=0;
for(const [file,version,start,end] of [['manifest',GENERATOR_VERSION,0,1],['sample-bank-manifest',SAMPLE_GENERATOR_VERSION,1,SAMPLE_COUNT]]){
 const m=json(`datasets/astronomy/${file}.json`);assert.equal(m.generatorVersion,version);
 const pins=new Map(m.datasets.map(p=>[`${p.id}:${p.sample??0}`,p]));assert.equal(pins.size,m.datasets.length);
 for(const id of DATASET_IDS)for(let i=start;i<end;i++){
  const key=`${id}:${i}`,p=pins.get(key),points=i?generateTeachingSample(id,i):lightCurve(id);assert.ok(p,key);
  const summary=inspectObservations(points);for(const field of ['samples','spanDays','cadenceDays','timeUnit','fluxUnit'])assert.equal(summary[field],p[field],key);
  assert.equal(observationHash(points),p.sha256,key);pins.delete(key);count++;
 }
 assert.equal(pins.size,0,'unrecognized data pin');
}
console.log(`PASS: ${count} generated observation sets; prepared Kepler observations, Mars references and ephemerides, Kaizen CSS and pinned jpeg-js files`);
