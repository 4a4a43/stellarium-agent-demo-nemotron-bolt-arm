import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const worker = fileURLToPath(new URL('./compute/cluster_worker.py', import.meta.url));
const defaults = {particleCount:1024, seed:7, virialRatio:0.5, massSlope:2.35};
export const clusterPresets = Object.freeze({bound:0.5, unbound:1.5}); // K/|U|
let active = false;

export async function runCluster(input = {}, {signal} = {}) {
  if (!input || Object.getPrototypeOf(input) !== Object.prototype ||
      Object.keys(input).some(k => !Object.hasOwn(defaults,k))) throw new TypeError('Invalid cluster input');
  const p = {...defaults, ...input};
  if (!Number.isInteger(p.particleCount) || p.particleCount < 2 || p.particleCount > 10000 ||
      !Number.isInteger(p.seed) || p.seed < 0 || p.seed > 2147483647 ||
      !Number.isFinite(p.virialRatio) || p.virialRatio < 0 || p.virialRatio > 2 ||
      !Number.isFinite(p.massSlope) || p.massSlope < 1.1 || p.massSlope > 3)
    throw new RangeError('Invalid cluster input: see docs/experiment-7-cluster.md');
  signal?.throwIfAborted();
  if (process.platform !== 'win32') throw new Error('Cluster requires Windows NVIDIA FP64 OpenCL');
  if (active) throw new Error('Cluster worker busy');
  const python = process.env.CELESTIAL_PYTHON || 'python.exe';
  const start = performance.now();
  active = true;
  try {
    return await new Promise((resolve,reject) => {
      execFile(python, ['-E','-B','-u',worker,JSON.stringify(p)],
        {signal, windowsHide:true, timeout:60000, maxBuffer:1024*1024}, (err, stdout, stderr) => {
          if (err) return reject(err.name === 'AbortError' ? err : new Error(`Cluster failed: ${stderr.slice(-1200) || err.message}`));
          try { const result = JSON.parse(stdout); result.benchmark.wallMs = performance.now()-start; resolve(result); }
          catch (e) { reject(e); }
        });
    });
  } finally { active = false; }
}
