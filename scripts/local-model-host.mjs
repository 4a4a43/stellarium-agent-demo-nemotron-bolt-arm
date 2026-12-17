import {fileURLToPath} from 'node:url';

// Explicit development selection. No model downloads, provider changes or fallback.
const model='nemotron-bolt:latest';
try{
 const port=Number(process.env.PORT||3000);
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Choose a local PORT from 1024 to 65535.');
 const response=await fetch('http://127.0.0.1:11434/api/tags',{redirect:'error',signal:AbortSignal.timeout(5000)});
 if(!response.ok)throw Error('Local Ollama returned HTTP '+response.status+'.');
 const installed=await response.json();
 if(!installed.models?.some(item=>item.name===model && item.digest==='a7c71809405a8d04083dbad04b585c6d72332ec416612be353557f24949f547a'))throw Error('The selected model '+model+' with the approved digest is not installed in local Ollama. No model was downloaded.');
 process.env.LOCAL_MODEL=model;
 process.chdir(fileURLToPath(new URL('../',import.meta.url)));
 const {server}=await import('../server.mjs');
 server.on('error',error=>{console.error('Local preview could not start: '+error.message);process.exitCode=1;});
 server.listen(port,'127.0.0.1',()=>console.log('RTX Science: http://localhost:'+port+'/\nLocal model: '+model+' (Ollama). Ctrl+C to stop.'));
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{server.closeAllConnections();server.close();});
}catch(error){console.error('Cannot start the local-model preview: '+error.message);process.exitCode=1;}
