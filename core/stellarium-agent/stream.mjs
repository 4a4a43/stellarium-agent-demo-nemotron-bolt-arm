// Fixed local binary framing: JPEG length (u32 LE), sequence (u32 LE),
// capture time (f64 LE, Unix milliseconds), then the native JPEG bytes.
export function framePacket(frame,sequence){
  const header=Buffer.alloc(16);header.writeUInt32LE(frame.bytes.length);header.writeUInt32LE(sequence>>>0,4);header.writeDoubleLE(frame.at,8);
  return Buffer.concat([header,frame.bytes]);
}
export async function streamFrames(res,{capture,allowed,prepare,release}){
  let closed=false,sequence=0;const close=()=>{closed=true;};res.on('close',close);
  try{
    await prepare();
    while(!closed&&allowed()){
      const start=performance.now(),frame=await capture();if(closed||!allowed())break;
      // A single outstanding socket write bounds buffering for slow viewers.
      await new Promise((resolve,reject)=>{res.write(framePacket(frame,++sequence),error=>error?reject(error):resolve());});
      const remaining=1000/60-(performance.now()-start);if(remaining>0)await new Promise(r=>setTimeout(r,remaining));
    }
  }finally{
    res.off('close',close);res.end();await release();
  }
}
