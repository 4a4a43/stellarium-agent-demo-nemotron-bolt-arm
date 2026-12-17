import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const worker = fileURLToPath(new URL('./compute/gravity_worker.py', import.meta.url));
export async function runGravity(input = {}, {signal, onProgress} = {}) {
  if (!input || Object.getPrototypeOf(input) !== Object.prototype ||
      Object.keys(input).some(k => !['massMultiplier','preset','seed'].includes(k))) throw new TypeError('Invalid gravity inputs');
  const {massMultiplier=2, preset='small', seed=1} = input;
  if (!Number.isFinite(massMultiplier) || massMultiplier < 0.1 || massMultiplier > 10 ||
      !['small','medium'].includes(preset) || !Number.isInteger(seed) || seed < 0 || seed > 2147483647)
    throw new RangeError('Expected massMultiplier 0.1..10, small/medium preset and nonnegative int32 seed');
  signal?.throwIfAborted();
  if (process.platform !== 'win32') throw new Error('Gravity GPU backend requires Windows NVIDIA OpenCL; no CPU fallback');
  const python = process.env.CELESTIAL_PYTHON || 'python.exe';
  const start = performance.now();
  return new Promise((resolve,reject) => {
    const child = spawn(python,['-E','-B','-u',worker,JSON.stringify({massMultiplier,preset,seed})],
      {windowsHide:true,signal,stdio:['ignore','pipe','pipe']});
    const timeout = setTimeout(() => { child.kill(); reject(new Error('Gravity worker exceeded 60 s')); },60000);
    let stdout='', stderr='', pending='';
    child.stdout.setEncoding('utf8').on('data', chunk => {
      stdout += chunk;
      if (stdout.length > 2e6) {child.kill(); reject(new Error('Gravity output exceeded bound'));}
    });
    child.stderr.setEncoding('utf8').on('data', chunk => {
      pending += chunk;
      const lines = pending.split('\n'); pending=lines.pop();
      for (const line of lines) {
        if (line.startsWith('progress:')) {
          try {onProgress?.(JSON.parse(line.slice(9)).fraction);} catch (err) {child.kill(); reject(err);}
        } else stderr=(stderr+'\n'+line).slice(-3000);
      }
    });
    child.on('error',err => {clearTimeout(timeout); reject(err);});
    child.on('close',code => {
      clearTimeout(timeout);
      if (code !== 0) return reject(new Error(`Gravity worker failed (${code}): ${stderr}${pending}`));
      try { const result=JSON.parse(stdout); result.benchmark.wallMs=performance.now()-start; resolve(result); }
      catch(err) {reject(err);}
    });
  });
}
