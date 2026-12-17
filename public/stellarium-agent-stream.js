const MAX_FRAME=8_000_000;
export function createFrameParser(receive){
  let pending=new Uint8Array(0);
  return {
    push(chunk){
      if(chunk.byteLength>MAX_FRAME*2)throw Error('Preview chunk exceeds limit.');
      const next=new Uint8Array(pending.length+chunk.length);next.set(pending);next.set(chunk,pending.length);let offset=0;
      while(next.length-offset>=16){
        const header=new DataView(next.buffer,offset,16),size=header.getUint32(0,true),sequence=header.getUint32(4,true),at=header.getFloat64(8,true);
        if(size<100||size>MAX_FRAME||!Number.isFinite(at))throw Error('Invalid native preview frame.');
        if(next.length-offset<16+size)break;
        const bytes=next.slice(offset+16,offset+16+size);
        if(bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)throw Error('Incomplete native JPEG frame.');
        receive({bytes,at,sequence});offset+=16+size;
      }
      pending=next.slice(offset);if(pending.length>MAX_FRAME+16)throw Error('Preview buffer exceeds limit.');
    },
    finish(){if(pending.length)throw Error('Native preview ended mid-frame.');}
  };
}
export function createSkyStream({image,enabled,shown,error,options=()=>({}),source=()=>'/api/celestial/stream'}){
  let controller=null,currentUrl=null,pending=null,decoding=false,generation=0;
  const stop=()=>{generation++;controller?.abort();controller=null;pending=null;};
  async function present(frame,token){
    pending=frame;if(decoding)return;decoding=true;
    try{
      while(pending&&enabled()&&token===generation){
        const next=pending;pending=null;const url=URL.createObjectURL(new Blob([next.bytes],{type:'image/jpeg'})),preload=new Image();preload.src=url;
        try{await preload.decode();}catch(e){URL.revokeObjectURL(url);throw e;}
        await new Promise(requestAnimationFrame);
        if(!enabled()||token!==generation){URL.revokeObjectURL(url);break;}
        // Frames arriving during decode replace the pending frame. There is
        // never an accumulating presentation queue or synthesized sky motion.
        const old=currentUrl;image.src=url;currentUrl=url;image.hidden=false;if(old)URL.revokeObjectURL(old);shown(next,preload);
      }
    }catch(e){if(token===generation){stop();error(e.message);}}
    finally{decoding=false;}
  }
  async function start(){
    if(controller||!enabled())return;
    const token=++generation,own=new AbortController();controller=own;
    try{
      const response=await fetch(source(),{...options(),signal:own.signal,cache:'no-store'});
      if(!response.ok){const d=await response.json();throw Error(d.error||'Native stream unavailable.');}
      const parser=createFrameParser(frame=>{if(token===generation&&enabled())void present(frame,token);});
      const reader=response.body.getReader();while(token===generation&&enabled()){
        const {done,value}=await reader.read();if(done){parser.finish();throw Error('Native preview stream stopped.');}parser.push(value);
      }
    }catch(e){if(!own.signal.aborted&&token===generation){stop();error(e.message);}}
    finally{if(controller===own){own.abort();controller=null;}}
  }
  return {start,stop,dispose(){stop();if(currentUrl)URL.revokeObjectURL(currentUrl);currentUrl=null;image.removeAttribute('src');}};
}
