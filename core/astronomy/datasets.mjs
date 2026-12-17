import { readFileSync } from 'node:fs';
import { lightCurve,DATASET_IDS } from '../../datasets/astronomy/synthetic.mjs';
import { validateObservationSet, observationHash } from './observations.mjs';
import {assertSampleIndex,generateTeachingSample} from '../../datasets/astronomy/sample-bank.mjs';
import {generateSurprise,SURPRISE_GENERATOR_VERSION} from '../../datasets/astronomy/surprise.mjs';
export const OBSERVATION_IDS=[...DATASET_IDS,'surprise'];

export function loadObservations(id,sample=0,seed) {
  assertSampleIndex(sample);
  if(id==='surprise'){
    if(sample!==0)throw Error('Random observations use a seed rather than a bank sample index.');
    const points=generateSurprise(seed),summary=validateObservationSet({schemaVersion:1,timeUnit:'day',fluxUnit:'normalized',points});
    return {points,summary,manifest:{id:'surprise',sampleId:`surprise-${seed}`,seed,synthetic:true,schemaVersion:1,generatorVersion:SURPRISE_GENERATOR_VERSION,source:'Project-authored randomized synthetic photometry',timeUnit:'day',fluxUnit:'normalized',timeOrigin:'elapsed days from synthetic observation start',normalization:'unit baseline; no analysis-time detrending',samples:points.length,spanDays:summary.spanDays,cadenceDays:summary.cadenceDays,sha256:observationHash(points)}};
  }
  const manifest = JSON.parse(readFileSync(new URL(sample===0?'../../datasets/astronomy/manifest.json':'../../datasets/astronomy/sample-bank-manifest.json',import.meta.url),'utf8'));
  const entry = manifest.datasets.find(d=>d.id===id&&(sample===0||d.sample===sample));
  if (!entry) throw new Error('Unknown bundled observation manifest entry.');
  const points = sample===0?lightCurve(id):generateTeachingSample(id,sample), summary = validateObservationSet({schemaVersion:manifest.schemaVersion,timeUnit:entry.timeUnit,fluxUnit:entry.fluxUnit,points});
  if (observationHash(points)!==entry.sha256 || points.length!==entry.samples || Math.abs(summary.spanDays-entry.spanDays)>1e-10 || entry.synthetic!==true) throw new Error('Bundled observation integrity check failed.');
  return {points,summary,manifest:{...entry,schemaVersion:manifest.schemaVersion,generatorVersion:manifest.generatorVersion}};
}
