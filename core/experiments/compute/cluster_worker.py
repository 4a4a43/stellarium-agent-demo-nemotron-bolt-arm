"""Offline #7 worker. Fixed-size host integrator, tiled FP64 GPU gravity."""
import ctypes as c
import json
import sys
from pathlib import Path
from time import perf_counter
import numpy as np
from opencl_gpu import GPU, I, P, Q, Z, check, ref

G = 0.0044985  # pc^3 / (Msun Myr^2)
EPS = 0.1  # pc
STEPS = 64


class ClusterGPU(GPU):
    # Reuse only the existing device selection and ctypes bindings.
    def setup(self, d):
        e, device = I(), P(d)
        self.ctx = self.CreateContext(None, 1, ref(device), None, None, ref(e)); check(e.value, 'context')
        self.queue = self.CreateCommandQueue(self.ctx, d, 2, ref(e)); check(e.value, 'queue')
        src = c.c_char_p(Path(__file__).with_name('cluster.cl').read_bytes())
        prog = self.CreateProgramWithSource(self.ctx, 1, ref(src), None, ref(e)); check(e.value, 'source')
        check(self.BuildProgram(prog, 1, ref(device), None, None, None), 'cluster build')
        self.kernel = self.CreateKernel(prog, b'force', ref(e)); check(e.value, 'kernel')
        self.kernel_ms = 0.0

    def force(self, x, m):
        n, e, evt = len(m), I(), P()
        state = np.column_stack((x, m)); out = np.empty_like(state); buffers = []
        try:
            for arr, flags in [(state, 36), (out, 2)]:
                b = self.CreateBuffer(self.ctx, flags, arr.nbytes, arr.ctypes.data if flags == 36 else None, ref(e))
                check(e.value, 'buffer'); buffers.append(P(b))
            for i, arg in enumerate([*buffers, I(n), c.c_double(EPS**2), c.c_double(G)]):
                check(self.SetKernelArg(self.kernel,i,c.sizeof(arg),ref(arg)), 'argument')
            check(self.EnqueueNDRangeKernel(self.queue,self.kernel,1,None,ref(Z((n+63)//64*64)),ref(Z(64)),0,None,ref(evt)), 'dispatch')
            check(self.EnqueueReadBuffer(self.queue,buffers[1],1,0,out.nbytes,out.ctypes.data,0,None,None), 'readback')
            ts = []
            for key in (0x1282,0x1283):
                t=Q(); check(self.GetEventProfilingInfo(evt,key,c.sizeof(t),ref(t),None), 'profile'); ts.append(t.value)
            self.kernel_ms += (ts[1]-ts[0])/1e6
            return out[:, :3], 0.5 * np.dot(m, out[:, 3])
        finally:
            if evt: self.ReleaseEvent(evt)
            for b in buffers: self.ReleaseMemObject(b)


def evolve(force, x, v, m, dt, steps, sample=None):
    x, v = x.copy(), v.copy()
    a, u = force(x, m)
    if sample: sample(0, x, v, u)
    for i in range(1, steps+1):
        v += 0.5*dt*a
        x += dt*v
        a, u = force(x, m)
        v += 0.5*dt*a
        if sample: sample(i, x, v, u)
    return x


def oracle(gpu):
    # Relative orbit of unequal masses, unit separation, softened circular frequency.
    m = np.array([2., 1.]); omega = np.sqrt(G*m.sum()/(1+EPS**2)**1.5)
    x = np.array([[-1/3,0.,0.],[2/3,0.,0.]])
    v = np.zeros_like(x); v[:,1] = omega*x[:,0]
    def cpu(pos, mass):
        d = pos[1]-pos[0]; f = G*d/(np.dot(d,d)+EPS**2)**1.5
        return np.array([mass[1]*f,-mass[0]*f]), None
    duration = np.pi/(2*omega); exact = np.column_stack((np.zeros(2), x[:,0], np.zeros(2)))
    def error(a,b): return float(np.linalg.norm(a-b,axis=1).max())
    fine = evolve(gpu.force,x,v,m,duration/64,64)
    coarse = evolve(gpu.force,x,v,m,duration/32,32)
    ref_x = evolve(cpu,x,v,m,duration/64,64)
    fine_err, coarse_err = error(fine,exact), error(coarse,exact)
    agreement = error(fine,ref_x)
    if not (agreement < 1e-11 and fine_err < 2e-4 and 3.8 < coarse_err/fine_err < 4.2):
        raise ValueError('Softened binary validation failed')
    return dict(cpuGpuMaxPc=agreement, analyticFineMaxPc=fine_err, analyticCoarseMaxPc=coarse_err,
                order=np.log2(coarse_err/fine_err), cpuAnalyticMaxPc=error(ref_x,exact))


def simulate(p):
    start = perf_counter(); gpu = ClusterGPU(); setup = (perf_counter()-start)*1000
    binary = oracle(gpu); n = p['particleCount']; rng = np.random.Generator(np.random.PCG64(p['seed']))
    q = 1-p['massSlope']; m = (0.1**q + rng.random(n)*(10**q-0.1**q))**(1/q)
    # Plummer radial CDF, conditioned on r <= 8 scale radii; isotropic direction.
    u = rng.random(n)*(1+1/64)**-1.5
    x = rng.normal(size=(n,3)); x *= (1/np.sqrt(u**(-2/3)-1)/np.linalg.norm(x,axis=1))[:,None]
    v = rng.normal(size=(n,3)); x -= np.average(x,axis=0,weights=m); v -= np.average(v,axis=0,weights=m)
    kinetic = lambda vel: 0.5*np.sum(m[:,None]*vel**2)
    _, potential = gpu.force(x,m); v *= np.sqrt(p['virialRatio']*abs(potential)/kinetic(v))
    duration = 1/np.sqrt(G*m.sum()); dt = duration/STEPS
    ids = np.sort(np.random.default_rng(p['seed'] ^ 0xACED).choice(n,min(n,256),replace=False))
    frames, history = [], []
    def sample(i, pos, vel, pot):
        if i % 4: return
        t = i*dt; k = kinetic(vel); energy = k+pot
        frames.append(dict(tMyr=t, xyzPc=pos[ids].ravel().tolist()))
        history.append(dict(tMyr=t, kinetic=k, potential=pot, energy=energy, virialRatio=k/abs(pot),
                            driftOverInitialAbsU=(energy-(history[0]['energy'] if history else energy))/abs(potential)))
    start = perf_counter(); mark = gpu.kernel_ms
    end = evolve(gpu.force,x,v,m,dt,STEPS,sample)
    primary_ms = (perf_counter()-start)*1000; primary_kernel = gpu.kernel_ms-mark
    refined = evolve(gpu.force,x,v,m,dt/2,2*STEPS)
    delta = np.linalg.norm(refined-end,axis=1)
    return dict(schemaVersion=1,experiment='star_cluster', parameters=dict(**p, steps=STEPS,dtMyr=dt,
                durationMyr=duration,softeningPc=EPS,Gpc3PerMsunMyr2=G,totalMassMsun=m.sum()),
                simulatedCount=n, displayedCount=len(ids), particleIds=ids.tolist(),massMsun=m[ids].tolist(),frames=frames,
                diagnostics=dict(history=history,maxSampledEnergyDriftOverAbsU=max(abs(row['driftOverInitialAbsU']) for row in history),
                                 convergence=dict(endpointRmsPc=np.sqrt(np.mean(delta**2)),endpointMaxPc=delta.max()),twoBody=binary),
                device=gpu.info,benchmark=dict(setupMs=setup,primaryMs=primary_ms,primaryGpuKernelMs=primary_kernel,
                allGpuKernelMs=gpu.kernel_ms,peakExplicitDeviceBufferBytes=64*n))


if __name__ == '__main__':
    print(json.dumps(simulate(json.loads(sys.argv[1])),allow_nan=False,separators=(',',':')))
