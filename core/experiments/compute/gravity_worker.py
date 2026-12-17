"""Offline planar elliptic restricted three-body ensemble; all arithmetic FP64."""
import json
import sys
from time import perf_counter
import numpy as np
from opencl_gpu import GPU

MU = 0.0002959122082855911  # educational solar GM [AU^3/day^2]
Q0 = 0.0009543
STEPS, DT, STRIDE = 512, 2., 16

def initial(n, seed):
    rng=np.random.Generator(np.random.PCG64(seed))
    radius=rng.uniform(1.7,3.0,n); theta=rng.uniform(0.,2*np.pi,n)
    radius[0]=1.; theta[0]=0.
    speed=np.sqrt(MU/radius); co=np.cos(theta); si=np.sin(theta)
    return np.column_stack((radius*co,radius*si,-speed*si,speed*co))

def sources(q,steps,dt):
    # Common inertial IC for both masses: Sun starts at rest, Jupiter at aphelion.
    pos=np.array([[0.,0.],[5.2,0.]]); vel=np.array([[0.,0.],[0.,0.94*np.sqrt(MU*(1+Q0)/5.2)]])
    xy=np.empty((steps+1,4)); vv=np.empty_like(xy)
    def accel():
        d=pos[1]-pos[0]; a=MU*d/(d@d)**1.5
        return np.array([q*a,-a])
    a=accel(); xy[0]=pos.ravel(); vv[0]=vel.ravel()
    for i in range(1,steps+1):
        vel+=0.5*dt*a; pos+=dt*vel; a=accel(); vel+=0.5*dt*a
        xy[i]=pos.ravel(); vv[i]=vel.ravel()
    return xy,vv

def cpu(ic,xy,q,dt,stride):
    p=ic[:,:2].copy(); v=ic[:,2:].copy(); samples=[ic.copy()]
    def attraction(d):
        rr=(d*d).sum(axis=1); return d/(rr*np.sqrt(rr))[:,None]
    def accel(s): return MU*(attraction(s[:2]-p)+q*attraction(s[2:]-p))
    a=accel(xy[0])
    for k,s in enumerate(xy[1:],1):
        v+=0.5*dt*a; p+=dt*v; a=accel(s); v+=0.5*dt*a
        if k%stride==0: samples.append(np.column_stack((p,v)))
    return np.stack(samples)

def conservation(x,v,q):
    energy=0.5*((v[:,:2]**2).sum(axis=1)+q*(v[:,2:]**2).sum(axis=1))-MU*q/np.linalg.norm(x[:,2:]-x[:,:2],axis=1)
    lz=x[:,0]*v[:,1]-x[:,1]*v[:,0]+q*(x[:,2]*v[:,3]-x[:,3]*v[:,2])
    return [dict(tDays=k*DT*STRIDE,energy=e,lz=l,energyRelativeDrift=(e-energy[0])/abs(energy[0]),lzRelativeDrift=(l-lz[0])/abs(lz[0])) for k,(e,l) in enumerate(zip(energy[::STRIDE],lz[::STRIDE]))]

def maxnorm(a): return float(np.linalg.norm(a,axis=-1).max())

def progress(stage,fraction): print('progress:'+json.dumps(dict(stage=stage,fraction=fraction)),file=sys.stderr,flush=True)

def main(inputs):
    progress('hardware',0); start=perf_counter(); gpu=GPU(); setup=(perf_counter()-start)*1000
    n={'small':256,'medium':4096}[inputs['preset']]; ic=initial(n,inputs['seed']); paths=[]; diagnostics={}; timings={}
    for i,(label,mult) in enumerate([('baseline',1),('variant',inputs['massMultiplier'])]):
        q=Q0*mult; xy,v=sources(q,STEPS,DT); progress(label+' GPU',0.1+0.45*i)
        out,t=gpu.propagate(ic,xy,MU,q,DT,STRIDE)
        progress(label+' CPU reference',0.2+0.45*i); start=perf_counter(); ref=cpu(ic,xy,q,DT,STRIDE); t['cpuMs']=(perf_counter()-start)*1000
        dp=maxnorm(out[:,:,:2]-ref[:,:,:2]); dv=maxnorm(out[:,:,2:]-ref[:,:,2:]);
        if not (dp<=1e-8 and dv<=1e-10): raise ValueError(f'{label} GPU disagrees with reference: {dp}, {dv}')
        # Refine both the primaries and the first four tracers on matched epochs.
        refined=[]
        for factor in (2,4):
            xx,_=sources(q,STEPS*factor,DT/factor); tr=cpu(ic[:4],xx,q,DT/factor,STRIDE*factor)
            refined.append(tr[:,:,:2]);
        coarse=maxnorm(ref[:,:4,:2]-refined[0]); fine=maxnorm(refined[0]-refined[1]);
        diagnostics[label]=dict(conservation=conservation(xy,v,q),agreement=dict(maxPositionAU=dp,maxVelocityAUPerDay=dv,positionToleranceAU=1e-8,velocityToleranceAUPerDay=1e-10),convergence=dict(coarseHalfAU=coarse,halfQuarterAU=fine,observedOrder=float(np.log2(coarse/fine))))
        for k,s in enumerate(xy[::STRIDE]):
            for body,p in [('Sun',s[:2]),('Jupiter',s[2:]),('Earth analogue',out[k,0,:2])]+[(f'Tracer {j}',out[k,j,:2]) for j in range(1,4)]:
                paths.append(dict(body=body,variant=label,xAU=p[0],yAU=p[1],tDays=k*STRIDE*DT))
        timings[label]=t
    progress('validated',1)
    return dict(schemaVersion=1,experiment='gravity_playground',status='under-development',inputs=inputs,device=gpu.info,
        paths=paths,tracerCount=n,steps=STEPS,stepDays=DT,frame='planar inertial; origin at initial Sun, +x toward initial Jupiter',epoch='synthetic t=0; uniform days, no civil date or ephemeris',units=dict(position='AU',time='day',mass='solar mass',velocity='AU/day'),method='FP64 kick-drift-kick velocity Verlet',muSun=MU,jupiterSolarMass=Q0,diagnostics=diagnostics,
        benchmark=dict(setupMs=setup,baseline=timings['baseline'],variant=timings['variant'],numpyVersion=np.__version__,pythonVersion=sys.version.split()[0]),memory=dict(peakExplicitDeviceBufferBytes=max(t['deviceBufferBytes'] for t in timings.values()),scope='requested OpenCL buffer payload; excludes driver, context and compiler; not measured VRAM residency'))

if __name__=='__main__': print(json.dumps(main(json.loads(sys.argv[1])),allow_nan=False,separators=(',',':')))
