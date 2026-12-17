import { createHash } from 'node:crypto';

export const OBSERVATION_VERSION = 1;
export const median = values => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a,b)=>a-b), m = Math.floor(sorted.length/2);
  return sorted.length%2 ? sorted[m] : (sorted[m-1]+sorted[m])/2;
};
export function inspectObservations(points) {
  if (!Array.isArray(points) || points.length < 3 || points.length > 10000) throw new Error('Observations require 3–10,000 time/flux pairs.');
  let previous = -Infinity;
  const intervals = [], flux = [];
  for (const point of points) {
    if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) throw new Error('Every observation must contain exactly two finite numbers: elapsed days and normalized flux.');
    if (point[0] <= previous) throw new Error('Observation times must be strictly increasing; duplicate and unsorted times are rejected.');
    if (point[1] <= 0) throw new Error('Normalized flux must be positive.');
    if (Number.isFinite(previous)) intervals.push(point[0]-previous);
    previous = point[0]; flux.push(point[1]);
  }
  const baseline = median(flux);
  if (baseline < .8 || baseline > 1.2) throw new Error('Normalize flux to a baseline near 1 before analysis (median must be 0.8–1.2).');
  const spanDays = points.at(-1)[0]-points[0][0], cadenceDays = median(intervals);
  if (spanDays > 120) throw new Error('This teaching search supports observation spans up to 120 days.');
  const differences = points.slice(1).map((p,i)=>p[1]-points[i][1]);
  const center = median(differences);
  const noiseSigma = median(differences.map(d=>Math.abs(d-center)))/(.67448975*Math.SQRT2);
  const warnings = [];
  if (points.length < 120) warnings.push('Too few samples for a reliable periodic investigation.');
  if (spanDays < 3) warnings.push('Observation span is too short to assess three events in the supported search range.');
  if (Math.max(...intervals) > cadenceDays*5) warnings.push('Gaps may hide transit events and introduce period aliases.');
  return {schemaVersion:OBSERVATION_VERSION,samples:points.length,timeUnit:'day',timeOrigin:'elapsed from supplied observation origin',fluxUnit:'normalized',spanDays,cadenceDays,noiseSigma,medianFlux:baseline,sufficient:points.length>=120&&spanDays>=3,warnings};
}
// Stable decimal representation, independent of whitespace or JSON object key order.
export function canonicalObservations(points) {
  inspectObservations(points);
  return JSON.stringify(points.map(([t,f])=>[t.toFixed(12),f.toFixed(12)]));
}
export function observationHash(points) {
  return createHash('sha256').update(canonicalObservations(points)).digest('hex');
}
export function validateObservationSet(set) {
  if (!set || set.schemaVersion!==1 || set.timeUnit!=='day' || set.fluxUnit!=='normalized') throw new Error('Observation contract requires schemaVersion 1, timeUnit day, and fluxUnit normalized.');
  return inspectObservations(set.points);
}
