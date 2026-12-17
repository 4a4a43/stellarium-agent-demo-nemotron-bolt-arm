#pragma OPENCL EXTENSION cl_khr_fp64 : enable
// One target per lane; each tile is shared by 64 targets. Never allocate NxN.
__kernel void force(__global const double4 *state, __global double4 *out,
                    int n, double eps2, double G) {
    const int i=get_global_id(0), lane=get_local_id(0);
    __local double4 tile[64];
    double3 x=i<n ? state[i].xyz : (double3)(0);
    double3 a=(double3)(0); double phi=0;
    for (int base=0;base<n;base+=64) {
        tile[lane]=base+lane<n ? state[base+lane] : (double4)(0);
        barrier(CLK_LOCAL_MEM_FENCE);
        for(int k=0;k<min(64,n-base);k++) {
            if(base+k==i) continue;
            double3 d=tile[k].xyz-x;
            double inv=1.0/sqrt(dot(d,d)+eps2), w=tile[k].w*inv;
            a+=d*(w*inv*inv); phi-=w;
        }
        barrier(CLK_LOCAL_MEM_FENCE);
    }
    if(i<n) out[i]=G*(double4)(a,phi);
}
