#pragma OPENCL EXTENSION cl_khr_fp64 : enable
// Each lane owns one independent massless tracer. Source positions are shared.
double2 accel(double2 p, double4 sources, double mu, double q) {
    double2 s = sources.xy - p, j = sources.zw - p;
    double ss = dot(s,s), jj = dot(j,j);
    return mu * (s / (ss*sqrt(ss)) + q*j / (jj*sqrt(jj)));
}
__kernel void propagate(__global const double4 *ic, __global const double4 *sources,
    __global double4 *samples, double mu, double q, double dt, int steps, int stride) {
    size_t i=get_global_id(0), n=get_global_size(0);
    double2 p=ic[i].xy, v=ic[i].zw, a=accel(p,sources[0],mu,q);
    samples[i]=ic[i];
    for(int k=1;k<=steps;k++) {
        v += (0.5*dt)*a; p += dt*v;
        a=accel(p,sources[k],mu,q); v += (0.5*dt)*a;
        if(k%stride==0) samples[(k/stride)*n+i]=(double4)(p,v);
    }
}
