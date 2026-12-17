import {randomUUID} from 'node:crypto';
// Reference capture is provided only by the host owning the ordinary sky.
import {objectSchema,validateArguments} from '../stellarium-agent/control-schema.mjs';
import {planGravity,unavailable} from './gravity-agent.mjs';

const inputs=objectSchema({prompt:{type:'string',minLength:1,maxLength:2000},preset:{enum:['small','medium'],type:'string'},seed:{type:'integer',minimum:0,maximum:0xffffffff}},['prompt']);
const problem=(statusCode,message)=>Object.assign(Error(message),{statusCode});
async function solver(inputs,options){const {runGravity}=await import('./gravity.mjs');options.signal.throwIfAborted();return runGravity(inputs,options);}

// Retain only the latest run, for at most ten minutes after settlement.
export function createGravityJobs({referenceView=async()=>unavailable('No locked native view available.'),compute=solver,fetchImpl=fetch,timeoutMs=120000,retentionMs=600000}={}){
  let current,expiryTimer,busy=false;
  function lookup(id){if(!current||id!==current.id||Date.now()>=current.expires)throw problem(404,'Unknown or expired gravity run.');return current;}
  function abort(job,status,message){
    if(job.state.status!=='running')return;
    Object.assign(job.state,{status,error:message});job.controller.abort(Error(message));
  }
  return {
    start(body){
      validateArguments(body,inputs);const {prompt,preset='small',seed=1}=body;
      if(!prompt.trim())throw problem(400,'A student question is required.');
      if(busy)throw problem(409,'A gravity job is still active.');
      clearTimeout(expiryTimer);busy=true;
      const job=current={id:randomUUID(),controller:new AbortController(),expires:Infinity,state:{status:'running',progress:0,result:null,error:null}};
      const {state,controller:{signal}}=job;
      const timer=setTimeout(()=>abort(job,'failed','Gravity job timed out.'),timeoutMs);
      void (async()=>{
        try{
          const {massMultiplier,modelUsage}=await planGravity(prompt,signal,fetchImpl);
          signal.throwIfAborted();state.progress=.1;
          const reference=await referenceView(signal);
          signal.throwIfAborted();state.progress=.2;
          const params={massMultiplier,preset,seed};
          const simulation=await compute(params,{signal,onProgress:value=>{
            value=value?.fraction??value;
            if(!signal.aborted&&Number.isFinite(value))state.progress=Math.max(state.progress,.2+.79*Math.min(1,Math.max(0,value)));
          }});
          signal.throwIfAborted();
          if(!simulation||typeof simulation!=='object'||Array.isArray(simulation))throw Error('Invalid gravity solver result.');
          if(Buffer.byteLength(JSON.stringify(simulation))>8*1024*1024)throw Error('Gravity result exceeds the publication limit.');
          state.result={simulation,reference,modelUsage,reproducibility:{version:1,experiment:'gravity_playground',prompt,inputs:params,model: modelUsage.model,digest:modelUsage.digest},
            trace:[['plan_gravity',`Validated Jupiter mass multiplier: ${massMultiplier}.`],['inspect_jupiter',reference.status],['run_gravity',`Finished ${preset} simulation with seed ${seed}.`]]};
          state.status='completed';state.progress=1;
        }catch(error){if(!signal.aborted){state.status='failed';state.error=String(error.message??'Gravity run failed.').slice(0,300);}}
        finally{clearTimeout(timer);busy=false;job.expires=Date.now()+retentionMs;
          expiryTimer=setTimeout(()=>{if(current===job)current=null;},retentionMs).unref();}
      })();return job.id;
    },
    get(id){return lookup(id).state;},
    cancel(id){const job=lookup(id);abort(job,'cancelled','Gravity job cancelled.');return job.state;},
    close(){if(current)abort(current,'cancelled','Host closed.');}
  };
}
