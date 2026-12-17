const gib=bytes=>Number.isFinite(bytes)&&bytes>0?(bytes/1073741824).toLocaleString(undefined,{maximumFractionDigits:1})+' GiB':null;
const gpuLabel=name=>name.replace(/^NVIDIA\s+(?:GeForce\s+)?/i,'').trim();
export function initDeviceInfo(){
 const $=id=>document.getElementById(id),summary=$('device-summary-text'),list=$('device-specs'),name=$('device-name'),note=$('device-note');
 const row=(label,value)=>{const group=document.createElement('div'),key=document.createElement('dt'),text=document.createElement('dd');key.textContent=label;text.textContent=value||'Not reported';group.append(key,text);list.append(group);};
 async function load(){
  try{
   const response=await fetch('/api/device',{cache:'no-store'});if(!response.ok)throw Error('Device details could not be read.');const info=await response.json();
   const ram=info.memory.installedBytes||info.memory.osVisibleBytes,gpu=info.gpus[0];
   summary.textContent=[gpu?gpuLabel(gpu.name):info.cpu.name||info.os.name,gib(ram)?gib(ram)+' RAM':null].filter(Boolean).join(' · ')||'Device specs';
   $('device-summary').title='View demo device: '+summary.textContent;
   name.textContent=[info.device.manufacturer,info.device.model].filter(Boolean).join(' · ')||[info.os.name,info.os.architecture,'device'].filter(Boolean).join(' ');
   list.replaceChildren();row('Processor',info.cpu.name);row('Logical processors',info.cpu.logicalProcessors?String(info.cpu.logicalProcessors):null);
   row(info.memory.installedBytes?'Installed RAM':'OS-visible RAM',gib(ram));row('Operating system',info.os.name+(info.os.release?' · '+info.os.release:''));row('Architecture',info.os.architecture);
   if(info.os.appArchitecture!==info.os.architecture)row('App architecture',info.os.appArchitecture);
   if(!info.gpus.length)row('Graphics','Not reported');
   for(const [i,graphics]of info.gpus.entries()){
    const suffix=info.gpus.length>1?' '+(i+1):'';row('Graphics'+suffix,graphics.name);row('GPU memory'+suffix,graphics.memoryMiB?gib(graphics.memoryMiB*1048576)+' (driver-reported)':'Not separately reported');if(graphics.driver)row('Graphics driver'+suffix,graphics.driver);
   }
   note.textContent='Detected locally on the device hosting this app. Shared or unified GPU memory may not be reported separately.';
  }catch{summary.textContent='Device specs unavailable';name.textContent='Demo device';list.replaceChildren();note.textContent='Local hardware details are unavailable. You can continue using every demo.';}
 }
 void load();
}

const LOCAL_BOLT_TAG = 'nvidia-bolt-e4b-gguf-exp:q4-k-m';
const LOCAL_BOLT_NAME = 'NVIDIA Nemotron 3.5 Bolt E4B';

export function writeOnDeviceAiBadge(badge, mode) {
  const tag = String(mode ?? '').match(/^Local (?:model\s*·\s*|agent:\s*)(\S+)$/)?.[1];
  const isLocalBolt = tag === LOCAL_BOLT_TAG;
  badge.textContent = isLocalBolt ? LOCAL_BOLT_NAME : mode;
  badge.title = isLocalBolt ? `Ollama tag: ${LOCAL_BOLT_TAG}` : '';
}
