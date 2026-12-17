// Original three teaching datasets retain their exact Stage 2 samples.
// Parameters here generate observations; the detector receives only time/flux pairs.
export const GENERATOR_VERSION = 'synthetic-1';
export const DATASET_IDS = ['planet','binary','quiet','limited'];
export function lightCurve(kind = 'planet') {
  if (!DATASET_IDS.includes(kind)) throw new Error('Unknown bundled observation set.');
  let seed = 71;
  const random = () => { seed = (1664525 * seed + 1013904223) >>> 0; return (seed + 1) / 4294967297; };
  const count = kind==='limited' ? 240 : 1800;
  return Array.from({ length: count }, (_, i) => {
    const t = i / 60;
    const phase = ((t - 1.3) % 4.72 + 4.72) % 4.72;
    const noise = Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random()) * 0.0012;
    let dip = ['planet','limited'].includes(kind) && Math.min(phase, 4.72 - phase) < 0.09 ? 0.009 : 0;
    if (kind === 'binary' && Math.min(phase, 4.72 - phase) < 0.11) dip = 0.035;
    if (kind === 'binary' && Math.abs(phase - 2.36) < 0.11) dip = 0.018;
    return [t, 1 - dip + noise + 0.0003 * Math.sin(t * 2)];
  });
}
