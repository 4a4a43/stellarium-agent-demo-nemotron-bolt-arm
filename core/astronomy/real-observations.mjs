import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {inspectObservations, median, observationHash} from './observations.mjs';

const root = new URL('../../datasets/astronomy/real/kepler69-q3/', import.meta.url);
export const REAL_OBSERVATION_ID = 'kepler69-q3';

export function loadRealObservations(id) {
  if (id !== REAL_OBSERVATION_ID) throw Error('Choose an installed real observation set.');
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8'));
  const bytes = readFileSync(new URL('observations.json', root));
  if (manifest.synthetic !== false ||
      createHash('sha256').update(bytes).digest('hex') !== manifest.dataSha256) {
    throw Error('Bundled real observation integrity check failed.');
  }
  const {rows} = JSON.parse(bytes);
  if (!Array.isArray(rows) || rows.length !== manifest.rowsRetained ||
      rows.some(r => r.length !== 5 || !r.every(Number.isFinite) ||
        r[4] !== 0 || r.slice(1, 4).some(x => x <= 0))) {
    throw Error('Invalid real photometry rows.');
  }
  const baseline = median(rows.map(r => r[1]));
  const sapBaseline = median(rows.map(r => r[3]));
  const origin = rows[0][0];
  const points = rows.map(r => [r[0] - origin, r[1] / baseline]);
  const errors = rows.map(r => r[2] / baseline);
  const sap = rows.map(r => [r[0] - origin, r[3] / sapBaseline]);
  const summary = inspectObservations(points);
  return {
    id, manifest, points, errors, sap,
    summary: {...summary, timeOriginBkjdTdb: origin, normalizationElectronsPerSecond: baseline},
    sha256: observationHash(points)
  };
}

// Revealed only after the independent period search and evidence validation.
export const REAL_COMPARISON = {
  host: 'Kepler-69',
  planet: 'Kepler-69 b',
  publishedPeriodDays: 13.72,
  precision: 'Rounded catalog reference, not a fitted uncertainty.',
  catalogStatus: 'Confirmed planet in the published catalog; this classroom analysis does not establish confirmation.',
  source: {
    title: 'NASA Exoplanet Archive · Kepler-69',
    url: 'https://exoplanetarchive.ipac.caltech.edu/overview/Kepler-69',
    reviewedOn: '2026-11-05'
  },
  context: 'Kepler-69 c has a published period of about 242.46 days, longer than this observing quarter. This single-signal investigation does not recover the whole planetary system.'
};
