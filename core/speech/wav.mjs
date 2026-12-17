export const MAX_SPEECH_SECONDS=30;
export const MAX_SPEECH_BYTES=1000000;

// Accept bounded PCM audio only; filenames, codecs and sample rates are not caller choices.
export function inspectSpeechWav(bytes){
 if(!Buffer.isBuffer(bytes)||bytes.length<44||bytes.length>MAX_SPEECH_BYTES||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WAVE'||bytes.readUInt32LE(4)!==bytes.length-8)throw Error('Use a WAV recording from the microphone control.');
 let fmt=null,data=null,offset=12;
 while(offset+8<=bytes.length){
  const kind=bytes.toString('ascii',offset,offset+4),length=bytes.readUInt32LE(offset+4),start=offset+8,end=start+length;
  if(end>bytes.length)throw Error('Incomplete WAV recording.');
  if(kind==='fmt '){if(fmt||length<16||length>40)throw Error('Invalid WAV format.');fmt={format:bytes.readUInt16LE(start),channels:bytes.readUInt16LE(start+2),rate:bytes.readUInt32LE(start+4),byteRate:bytes.readUInt32LE(start+8),align:bytes.readUInt16LE(start+12),bits:bytes.readUInt16LE(start+14)};}
  else if(kind==='data'){if(data)throw Error('Use one audio recording per request.');data=bytes.subarray(start,end);}
  else if(length>4096)throw Error('Unsupported WAV metadata.');
  offset=end+(length%2);
 }
 if(offset!==bytes.length||!fmt||!data||fmt.format!==1||fmt.channels!==1||fmt.rate!==16000||fmt.bits!==16||fmt.byteRate!==32000||fmt.align!==2||data.length%2)throw Error('Recording must be mono, 16 kHz, 16-bit PCM WAV.');
 const seconds=data.length/32000;if(seconds<0.35||seconds>MAX_SPEECH_SECONDS)throw Error('Record between 0.35 and 30 seconds of speech.');
 let energy=0;for(let i=0;i<data.length;i+=2){const value=data.readInt16LE(i)/32768;energy+=value*value;}
 return {seconds,samples:data.length/2,rms:Math.sqrt(energy/(data.length/2))};
}

export async function readSpeechBody(request){
 const chunks=[];let length=0;
 for await(const chunk of request){length+=chunk.length;if(length>MAX_SPEECH_BYTES)throw Error('Recording exceeds the 30-second audio limit.');chunks.push(chunk);}
 return Buffer.concat(chunks,length);
}
