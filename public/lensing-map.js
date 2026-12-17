// v1: flat Euclidean angular-diameter distances Dl=1, Ds=2, Dls=1 Gpc.
export function geometry(mass,alignment){
 const radius=Math.sqrt(4*6.67430e-11*(mass*1e11*1.98847e30)/(299792458**2)*(1/(2*3.085677581491367e25)))*206264.806247;
 const delta=Math.hypot(alignment,2*radius);
 return {radius,images:[(alignment-delta)/2,(alignment+delta)/2]};
}
export function hardware(name){return /NVIDIA/i.test(name)&&(/RTX [A-Z]*[0-9]+/i.test(name)||/\bNVIDIA RTX Spark N1X\b/i.test(name))&&!/swiftshader|llvmpipe|software|warp|basic render/i.test(name);}
export function fieldGeometry(n,w,h){
 const scale=n/Math.min(w,h),width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
 return {width,height,arcsecPerPixel:4/n,horizontalArcsec:width*4/n,verticalArcsec:height*4/n};
}
const vertex=`#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;
const fragment=`#version 300 es
precision highp float;precision highp int;
uniform vec2 extent;uniform float side,r2,beta;uniform uint seed;out vec4 color;
uint hash(uint a){a^=a>>16;a*=0x7feb352du;a^=a>>15;a*=0x846ca68bu;return a^(a>>16);}
float rand(uint n){return float(hash(n)>>8)/16777216.;}
void main(){vec2 t=(gl_FragCoord.xy-.5*extent)*(4./side);float d=dot(t,t);vec2 b=t*(1.-r2/max(d,1.e-12));
 // Only trace the finite simulated background; no opaque lens or shadow mask.
 vec3 sky=vec3(.018,.031,.062);if(max(abs(b.x),abs(b.y))<8. || d>1.){
 vec2 grid=b*7.;ivec2 cell=ivec2(floor(grid));
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
 ivec2 i=cell+ivec2(x,y);uint h=hash(uint(i.x))^hash(uint(i.y)+seed);vec2 pos=vec2(i)+vec2(rand(h),rand(h+1u));vec2 dr=grid-pos;
 float v=exp(-dot(dr,dr)/(0.0008+.003*rand(h+2u)))*(.22+.78*rand(h+3u));sky+=v*mix(vec3(.57,.79,1.),vec3(1.,.86,.68),rand(h+4u));}
 vec2 g=b-vec2(beta,0);float rr=length(vec2(g.x,g.y*1.55));float arm=.65+.35*cos(2.*atan(g.y,g.x+1.e-12)-19.*rr);
 sky+=vec3(.83,.57,.19)*exp(-dot(g,g)/.004)+vec3(.36,.38,.65)*exp(-rr*8.)*arm*smoothstep(.04,.14,rr);
 }color=vec4(clamp(sky,0.,1.),1);}`;
export function lensGPU(canvas){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:true,failIfMajorPerformanceCaveat:true,powerPreference:'high-performance'});
 const ext=gl?.getExtension('WEBGL_debug_renderer_info'),renderer=ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
 const dispose=()=>gl?.getExtension('WEBGL_lose_context')?.loseContext();
 if(!hardware(renderer)){dispose();throw Error('Verified NVIDIA RTX WebGL2 hardware required; no software fallback.');}
 const prog=gl.createProgram();for(const [kind,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){const sh=gl.createShader(kind);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){dispose();throw Error('Lens shader compilation failed.');}gl.attachShader(prog,sh);gl.deleteShader(sh);}
 gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){dispose();throw Error('Lens shader link failed.');}gl.useProgram(prog);
 const loc=Object.fromEntries(['extent','side','r2','beta','seed'].map(k=>[k,gl.getUniformLocation(prog,k)]));
 function draw(n,mass,beta,lensed,seed=617,field=fieldGeometry(n,n,n)){if(![256,512,768].includes(n)||!(mass>=.25&&mass<=4&&Math.abs(beta)<=1))throw Error('Invalid lens controls');if(gl.isContextLost())throw Error('GPU context lost');
 const {width,height}=field;if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}gl.viewport(0,0,width,height);gl.uniform2f(loc.extent,width,height);gl.uniform1f(loc.side,n);gl.uniform1f(loc.r2,lensed?geometry(mass,beta).radius**2:0);gl.uniform1f(loc.beta,beta);gl.uniform1ui(loc.seed,seed);gl.drawArrays(gl.TRIANGLES,0,3);}
 function read(n){const bytes=new Uint8Array(n*n*4);gl.readPixels(0,0,n,n,gl.RGBA,gl.UNSIGNED_BYTE,bytes);if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('GPU readback failed');return bytes;}
 // Measure bright core positions on opposite sides in the actual rendered map.
 function benchmark(){const rows=[];for(const n of [256,512,768])for(const beta of [0,.4]){const t=performance.now();draw(n,1,beta,true);const pixels=read(n),ms=performance.now()-t;
 const start=performance.now(),pred=geometry(1,beta),measured=pred.images.map(x=>{let best=-Infinity,pos;for(let i=0;i<n;i++){const angle=(i+.5)*4/n-2;if(Math.abs(angle-x)>.12)continue;const k=4*(n*n/2+i),v=pixels[k]+pixels[k+1]*.25-pixels[k+2];if(v>best){best=v;pos=angle;}}if(best<80||Math.abs(pos-x)>3*4/n)throw Error(`GPU peaks failed: ${n}px, β=${beta}, predicted ${x}, measured ${pos}, contrast ${best}`);return pos;});rows.push({resolution:n,betaArcsec:beta,analytic:pred.images,measured,gpuDrawAndReadMs:ms,cpuPeakCheckMs:performance.now()-start});}return rows;}
 return {renderer,draw,benchmark,dispose};
}
