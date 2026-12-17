import os from 'node:os';import {execFile} from 'node:child_process';import {promisify} from 'node:util';import {join} from 'node:path';
const exec=promisify(execFile);
// Fixed, read-only host inventory. No client/model-supplied commands or identifying serials.
const WINDOWS_INVENTORY="$ErrorActionPreference='Stop';$computer=Get-CimInstance Win32_ComputerSystem -Property Manufacturer,Model;$system=Get-CimInstance Win32_OperatingSystem -Property Caption;$capacity=(Get-CimInstance Win32_PhysicalMemory -Property Capacity|Measure-Object Capacity -Sum).Sum;$graphics=@(Get-CimInstance Win32_VideoController -Property Name|ForEach-Object{$_.Name});[pscustomobject]@{manufacturer=$computer.Manufacturer;model=$computer.Model;osName=$system.Caption;installedMemoryBytes=$capacity;gpuNames=$graphics}|ConvertTo-Json -Compress";
const clean=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,200):null;
const positive=value=>Number.isSafeInteger(Number(value))&&Number(value)>0?Number(value):null;
const architecture=value=>({x86_64:'x64',amd64:'x64',aarch64:'arm64',arm64:'arm64',i386:'ia32',i686:'ia32'}[String(value).toLowerCase()]||clean(value));
function identity(value){const text=clean(value);return !text||/^(?:system product name|system manufacturer|to be filled by o\.?e\.?m\.?|default string|unknown|not applicable|none)$/i.test(text)?null:text;}
export function parseNvidiaInventory(output){
 if(typeof output!=='string')return [];
 return output.split(/\r?\n/).filter(line=>line.trim()).slice(0,16).flatMap(line=>{
  const match=line.match(/^(.+),\s*([^,]+),\s*([^,]+)$/);if(!match)return [];
  const name=clean(match[1].replace(/^"|"$/g,''));if(!name||!/^NVIDIA\b/i.test(name))return [];
  const memory=Number(match[2].trim()),driver=clean(match[3]);
  return [{name,memoryMiB:Number.isFinite(memory)&&memory>0?memory:null,driver:/^\d+(?:\.\d+)+$/.test(driver)?driver:null,source:'NVIDIA driver'}];
 });
}
export function createDeviceInfo({host=os,execute=exec}={}){
 let snapshot;
 async function detect(){
  const platform=host.platform(),processors=host.cpus()||[];
  const base={schemaVersion:1,detectedAt:new Date().toISOString(),device:{manufacturer:null,model:null},os:{name:platform==='win32'?'Windows':platform==='darwin'?'macOS':platform==='linux'?'Linux':platform,release:clean(host.release()),architecture:architecture(host.machine?.()),appArchitecture:architecture(host.arch())},cpu:{name:clean(processors[0]?.model),logicalProcessors:processors.length||null},memory:{osVisibleBytes:positive(host.totalmem()),installedBytes:null},gpus:[],source:'Local operating system and available graphics driver'};
  const options={encoding:'utf8',windowsHide:true,shell:false,timeout:4000,maxBuffer:32768};
  const [nvidia,windows]=await Promise.allSettled([
   execute('nvidia-smi',['--query-gpu=name,memory.total,driver_version','--format=csv,noheader,nounits'],options),
   platform==='win32'?execute(join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-Command',WINDOWS_INVENTORY],options):Promise.resolve(null)
  ]);
  if(nvidia.status==='fulfilled')base.gpus=parseNvidiaInventory(nvidia.value.stdout);
  if(windows.status==='fulfilled'&&windows.value){
   try{
    const data=JSON.parse(windows.value.stdout);base.device={manufacturer:identity(data.manufacturer),model:identity(data.model)};
    base.os.name=clean(data.osName)||base.os.name;base.memory.installedBytes=positive(data.installedMemoryBytes);
    for(const name of Array.isArray(data.gpuNames)?data.gpuNames.slice(0,16):[]){const label=clean(name);if(label&&!base.gpus.some(g=>g.name.toLowerCase()===label.toLowerCase()))base.gpus.push({name:label,memoryMiB:null,driver:null,source:'Local operating system'});}
   }catch{/* Missing vendor inventory leaves the measured OS/CPU/RAM fallback intact. */}
  }
  return base;
 }
 return ()=>snapshot??=detect();
}
