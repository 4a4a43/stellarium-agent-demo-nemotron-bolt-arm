// AudioContext resamples the microphone to 16 kHz; encode only bounded mono PCM.
export const DICTATION_RATE=16000,DICTATION_LIMIT=30;
export function encodeDictationWav(chunks){
 const samples=chunks.reduce((n,c)=>n+c.length,0);
 if(samples<5600||samples>DICTATION_RATE*DICTATION_LIMIT)throw Error('Record between 0.35 and 30 seconds of speech.');
 const buffer=new ArrayBuffer(44+samples*2),view=new DataView(buffer);
 const text=(offset,value)=>{for(let i=0;i<value.length;i++)view.setUint8(offset+i,value.charCodeAt(i));};
 text(0,'RIFF');view.setUint32(4,36+samples*2,true);text(8,'WAVE');text(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,DICTATION_RATE,true);view.setUint32(28,DICTATION_RATE*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);text(36,'data');view.setUint32(40,samples*2,true);
 let offset=44;for(const chunk of chunks)for(const sample of chunk){if(!Number.isFinite(sample))throw Error('Invalid microphone samples.');const value=Math.max(-1,Math.min(1,sample));view.setInt16(offset,Math.round(value*(value<0?32768:32767)),true);offset+=2;}
 return buffer;
}
