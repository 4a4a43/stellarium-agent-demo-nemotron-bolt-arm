export const MU = 398600.4418;
export const EARTH = 6378.137;
export { lightCurve } from './datasets/astronomy/synthetic.mjs';
export { detectTransit } from './core/astronomy/transits.mjs';

function acceleration(x, y) { const r = Math.hypot(x, y); return [-MU * x / r ** 3, -MU * y / r ** 3]; }
function derivative(s) { return [s[2], s[3], ...acceleration(s[0], s[1])]; }
function rk4(s, dt) {
  const a = derivative(s), b = derivative(s.map((v, i) => v + dt * a[i] / 2));
  const c = derivative(s.map((v, i) => v + dt * b[i] / 2)), d = derivative(s.map((v, i) => v + dt * c[i]));
  return s.map((v, i) => v + dt / 6 * (a[i] + 2 * b[i] + 2 * c[i] + d[i]));
}
export function planTransfer(initial, target) {
  if (![initial, target].every(v => Number.isFinite(v) && v >= 160 && v <= 50000)) throw new Error('Orbit altitudes must be between 160 and 50,000 km.');
  if (Math.abs(initial - target) < 1) throw new Error('Choose orbit altitudes at least 1 km apart.');
  const r1 = EARTH + initial, r2 = EARTH + target, a = (r1 + r2) / 2;
  const v1 = Math.sqrt(MU / r1), v2 = Math.sqrt(MU / r2);
  const vt1 = Math.sqrt(MU * (2 / r1 - 1 / a)), vt2 = Math.sqrt(MU * (2 / r2 - 1 / a));
  const burn1 = vt1 - v1, burn2 = v2 - vt2, seconds = Math.PI * Math.sqrt(a ** 3 / MU);
  return { initial, target, r1, r2, vt1, vt2, v2, burn1, burn2, seconds, deltaV: Math.abs(burn1) + Math.abs(burn2) };
}
export function simulateTransfer(plan, resolution = 1) {
  if (![1, 2, 4].includes(resolution)) throw new Error('Resolution must be 1, 2, or 4.');
  const { r1, r2, vt1, vt2, burn2, seconds } = plan;
  let state = [r1, 0, 0, vt1];
  const path = [state.slice(0, 2)];
  // Resolve the shortest dynamical timescale even on highly eccentric transfers.
  const steps = Math.max(720, Math.ceil(seconds / (Math.sqrt(Math.min(r1, r2) ** 3 / MU) / 150))) * resolution;
  const stride = Math.max(1, Math.floor(steps / 720));
  for (let i = 0; i < steps; i++) { state = rk4(state, seconds / steps); if (i % stride === 0 || i === steps - 1) path.push(state.slice(0, 2)); }
  const finalRadius = Math.hypot(state[0], state[1]);
  const arrivalSpeedError = Math.abs(Math.hypot(state[2], state[3]) - vt2);
  const radiusError = Math.abs(finalRadius - r2);
  const speed = Math.hypot(state[2], state[3]);
  const finalVx = state[2] * (1 + burn2 / speed), finalVy = state[3] * (1 + burn2 / speed);
  const energy = (finalVx ** 2 + finalVy ** 2) / 2 - MU / finalRadius;
  const finalSemiMajor = -MU / (2 * energy);
  const angularMomentum = state[0] * finalVy - state[1] * finalVx;
  const finalEccentricity = Math.sqrt(Math.max(0, 1 + 2 * energy * angularMomentum ** 2 / MU ** 2));
  return { ...plan, path, steps, resolution, radiusError, arrivalSpeedError, finalSemiMajor, finalEccentricity };
}
export function validateTransfer(result) {
  return { ...result, verified: result.radiusError < 0.00001 && result.arrivalSpeedError < 0.00000001 && Math.abs(result.finalSemiMajor - result.r2) < 0.0001 && result.finalEccentricity < 0.000001 };
}
export function transfer(initial, target) {
  return validateTransfer(simulateTransfer(planTransfer(initial, target)));
}
