import {readFile,stat} from 'node:fs/promises';
export function completeJpeg(bytes){return bytes.length>=100&&bytes.length<=8_000_000&&bytes[0]===255&&bytes[1]===216&&bytes.at(-2)===255&&bytes.at(-1)===217;}
// One native writer and immutable response bytes. Wait for a new, complete file
// rather than a fixed delay or a partially overwritten frame.
export function createFrameCapture({path,capture,read=readFile,metadata=stat,timeout=1500}){
  let task=null;
  async function next(){
    let before;try{before=(await metadata(path)).mtimeMs;}catch(e){if(e.code!=='ENOENT')throw e;}
    await capture();const deadline=Date.now()+timeout;
    while(Date.now()<deadline){
      try{
        const info=await metadata(path);
        if(info.mtimeMs!==before&&info.size>=100&&info.size<=8_000_000){
          const bytes=await read(path),after=await metadata(path);
          if(info.mtimeMs===after.mtimeMs&&info.size===after.size&&completeJpeg(bytes))return {bytes,at:Date.now()};
        }
      }catch(e){if(!['ENOENT','EBUSY','EPERM'].includes(e.code))throw e;}
      await new Promise(resolve=>setTimeout(resolve,5));
    }
    throw Error('Timed out waiting for a fresh native frame.');
  }
  return ()=>{
    if(task)return task;
    task=next().finally(()=>{task=null;});return task;
  };
}
