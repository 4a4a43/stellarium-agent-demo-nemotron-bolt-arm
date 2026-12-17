"""Minimal Windows OpenCL 1.2 binding. No SDK, compiler executable or shell."""
import ctypes as c
from pathlib import Path
from time import perf_counter
import numpy as np

P, I, U, Z, Q = c.c_void_p, c.c_int32, c.c_uint32, c.c_size_t, c.c_uint64
ref = c.byref

def check(rc, op):
    if rc != 0:
        raise RuntimeError(f'{op}: OpenCL error {rc}')

class GPU:
    def __init__(self):
        lib = c.WinDLL('OpenCL.dll', winmode=0x800) # LOAD_LIBRARY_SEARCH_SYSTEM32
        def bind(name, result, *args):
            f = getattr(lib, 'cl'+name); f.restype=result; f.argtypes=args
            setattr(self,name,f)
        bind('GetPlatformIDs',I,U,P,P); bind('GetDeviceIDs',I,P,Q,U,P,P)
        bind('GetDeviceInfo',I,P,U,Z,P,P)
        bind('CreateContext',P,P,U,P,P,P,P); bind('CreateCommandQueue',P,P,P,Q,P)
        bind('CreateProgramWithSource',P,P,U,P,P,P); bind('BuildProgram',I,P,U,P,P,P,P)
        bind('GetProgramBuildInfo',I,P,P,U,Z,P,P); bind('CreateKernel',P,P,c.c_char_p,P)
        bind('CreateBuffer',P,P,Q,Z,P,P); bind('SetKernelArg',I,P,U,Z,P)
        bind('EnqueueNDRangeKernel',I,P,P,U,P,P,P,U,P,P)
        bind('EnqueueReadBuffer',I,P,P,U,Z,Z,P,U,P,P)
        bind('GetEventProfilingInfo',I,P,U,Z,P,P)
        bind('ReleaseMemObject',I,P); bind('ReleaseEvent',I,P)
        count=U(); check(self.GetPlatformIDs(0,None,ref(count)), 'platform count')
        platforms=(P*count.value)(); check(self.GetPlatformIDs(count,platforms,None),'platform list')
        for platform in platforms:
            n=U(); rc=self.GetDeviceIDs(platform,4,0,None,ref(n)) # GPU only
            if rc == -1: continue
            check(rc,'GPU count'); devices=(P*n.value)()
            check(self.GetDeviceIDs(platform,4,n,devices,None),'GPU list')
            for d in devices:
                def text(key):
                    size=Z(); check(self.GetDeviceInfo(d,key,0,None,ref(size)),'info size')
                    buf=c.create_string_buffer(size.value); check(self.GetDeviceInfo(d,key,size,buf,None),'info')
                    return buf.value.decode()
                def number(key,typ):
                    val=typ(); check(self.GetDeviceInfo(d,key,c.sizeof(val),ref(val),None),'device number'); return val.value
                if number(0x1001,U)!=0x10de or not number(0x1000,Q)&4 or 'cl_khr_fp64' not in text(0x1030).split(): continue
                self.info=dict(name=text(0x102b),vendor=text(0x102c),driver=text(0x102d),type='CL_DEVICE_TYPE_GPU',vendorId=0x10de,api=text(0x102f),globalMemoryBytes=number(0x101f,Q),precision='FP64')
                self.setup(d); return
        raise RuntimeError('No NVIDIA hardware OpenCL GPU with cl_khr_fp64; no fallback')

    def setup(self,d):
        e=I(); device=P(d)
        self.ctx=self.CreateContext(None,1,ref(device),None,None,ref(e)); check(e.value,'context')
        self.queue=self.CreateCommandQueue(self.ctx,d,2,ref(e)); check(e.value,'profiling queue')
        source=c.c_char_p(Path(__file__).with_name('gravity.cl').read_bytes()); prog=self.CreateProgramWithSource(self.ctx,1,ref(source),None,ref(e)); check(e.value,'program')
        rc=self.BuildProgram(prog,1,ref(device),None,None,None)
        if rc:
            buf=c.create_string_buffer(16384); self.GetProgramBuildInfo(prog,d,0x1183,len(buf),buf,None); raise RuntimeError(f'Kernel build {rc}: {buf.value!r}')
        self.kernel=self.CreateKernel(prog,b'propagate',ref(e)); check(e.value,'kernel')
        # Context, queue, kernel and program live for the isolated worker lifetime.

    def propagate(self,ic,sources,mu,q,dt,stride):
        start=perf_counter(); n=len(ic); steps=len(sources)-1
        out=np.empty((1+steps//stride,n,4)); e=I(); buffers=[]; event=P()
        try:
            for arr,flags in [(ic,36),(sources,36),(out,2)]: # read-only|copy_host_ptr, write-only
                b=self.CreateBuffer(self.ctx,flags,arr.nbytes,arr.ctypes.data if flags==36 else None,ref(e)); check(e.value,'buffer'); buffers.append(P(b))
            args=buffers+[c.c_double(mu),c.c_double(q),c.c_double(dt),I(steps),I(stride)]
            for idx,arg in enumerate(args): check(self.SetKernelArg(self.kernel,idx,c.sizeof(arg),ref(arg)),'kernel argument')
            check(self.EnqueueNDRangeKernel(self.queue,self.kernel,1,None,ref(Z(n)),None,0,None,ref(event)),'dispatch')
            check(self.EnqueueReadBuffer(self.queue,buffers[2],1,0,out.nbytes,out.ctypes.data,0,None,None),'blocking readback')
            wall=(perf_counter()-start)*1000
            stamps=[]
            for key in (0x1282,0x1283):
                t=Q(); check(self.GetEventProfilingInfo(event,key,c.sizeof(t),ref(t),None),'event timestamp'); stamps.append(t.value)
            return out,dict(gpuKernelMs=(stamps[1]-stamps[0])/1e6,gpuWithTransfersMs=wall,deviceBufferBytes=ic.nbytes+sources.nbytes+out.nbytes)
        finally:
            if event: self.ReleaseEvent(event)
            for b in buffers: self.ReleaseMemObject(b)
