import {test} from 'node:test';import assert from 'node:assert/strict';import {createDeviceInfo,parseNvidiaInventory} from '../core/device-info.mjs';
const host={platform:()=> 'win32',arch:()=> 'x64',machine:()=> 'x86_64',cpus:()=>[{model:'Test CPU'},{model:'Test CPU'}],release:()=> '10.0.test',totalmem:()=>16*1073741824};
test('device inventory combines local OS and graphics measurements without serials or hostnames',async()=>{
 const calls=[];const detect=createDeviceInfo({host,execute:async(file,args,options)=>{calls.push({file,args,options});return {stdout:file==='nvidia-smi'?'NVIDIA GeForce Test GPU, 16384, 123.45\n':JSON.stringify({manufacturer:'Test maker',model:'Test laptop',osName:'Test Windows',installedMemoryBytes:32*1073741824,gpuNames:['NVIDIA GeForce Test GPU','Integrated test GPU'],serial:'NEVER RETURN',hostname:'NEVER RETURN'})};}});
 const first=await detect(),again=await detect();assert.equal(first,again);assert.equal(calls.length,2);assert.equal(first.memory.installedBytes,32*1073741824);assert.equal(first.gpus.length,2);assert.equal(first.gpus[0].memoryMiB,16384);assert.equal(first.gpus[1].memoryMiB,null);assert.equal(first.cpu.logicalProcessors,2);assert.equal(JSON.stringify(first).includes('NEVER RETURN'),false);assert.ok(calls.every(c=>c.options.shell===false&&c.options.windowsHide&&c.options.timeout===4000));
});
test('missing driver and denied vendor queries retain honest OS/CPU/RAM fallback',async()=>{
 const detect=createDeviceInfo({host,execute:async()=>{throw Error('Unavailable');}}),result=await detect();assert.equal(result.cpu.name,'Test CPU');assert.equal(result.memory.osVisibleBytes,16*1073741824);assert.equal(result.memory.installedBytes,null);assert.equal(result.device.model,null);assert.deepEqual(result.gpus,[]);
 const arm=await createDeviceInfo({host:{...host,platform:()=> 'linux',machine:()=> 'aarch64',arch:()=> 'arm64'},execute:async()=>({stdout:'NVIDIA Unified GPU, [N/A], 123.45\n'})})();assert.equal(arm.os.architecture,'arm64');assert.equal(arm.gpus[0].memoryMiB,null);
});
test('native architecture remains distinct from an emulated app binary',async()=>{
 const result=await createDeviceInfo({host:{...host,machine:()=> 'ARM64'},execute:async()=>{throw Error('Unavailable');}})();assert.equal(result.os.architecture,'arm64');assert.equal(result.os.appArchitecture,'x64');
});
test('graphics parsing handles multiple GPUs and unavailable memory without inventing capacity',()=>{
 assert.deepEqual(parseNvidiaInventory('not a driver report'),[]);const result=parseNvidiaInventory('NVIDIA Test A, 8192, 123.45\nNVIDIA Test B, [Not Supported], 123.45\n');assert.equal(result.length,2);assert.equal(result[0].memoryMiB,8192);assert.equal(result[1].memoryMiB,null);
});
