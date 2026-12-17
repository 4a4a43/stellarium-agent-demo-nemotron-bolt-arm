const $=id=>document.getElementById(id);
export function createCelestialClock({changed}){
  const toggle=$('celestial-live-time'),input=$('celestial-time');let pending=true,syncing=false,measuring=false,revision=0;
  const utc=()=>new Date().toISOString().slice(0,19);
  const fixedUtc=()=>input.value+(input.value.length===16?':00Z':'Z');
  function update(){
    input.readOnly=toggle.checked;if(toggle.checked)input.value=utc();
    $('celestial-clock-help').textContent=toggle.checked?(measuring?'Measuring a fixed snapshot; live time resumes after validation.':'Live sky · follows your computer clock at normal speed.')+' Computer: '+new Date().toLocaleString()+' ('+Intl.DateTimeFormat().resolvedOptions().timeZone+'). UTC above is the same instant; the observing location is selected separately.':'Simulation mode · the sky is frozen at the selected UTC time. Turn on Live computer clock to return to now.';
  }
  toggle.addEventListener('change',()=>{revision++;pending=true;if(toggle.checked)$('celestial-example').value='';update();changed();});
  input.addEventListener('change',()=>{revision++;toggle.checked=false;pending=true;update();});
  update();setInterval(update,1000);
  return {
    home(){revision++;toggle.checked=true;pending=false;update();},
    get syncing(){return syncing;},
    request:()=>({timeMode:toggle.checked?'live':'simulation',utc:toggle.checked?utc()+'Z':fixedUtc()}),
    simulation(value){revision++;toggle.checked=false;input.value=value;pending=true;update();},
    running(value){measuring=value;update();},
    report(report){revision++;toggle.checked=report.displayClock?.mode==='live';if(!toggle.checked)input.value=report.context.utc.slice(0,19);pending=false;update();},
    async synchronize(status){
      if(!status.connected||syncing)return false;
      if(['star_cluster','future-sky','sunrise-year'].includes(status.activeScenario)&&!pending)return true;
      const nativeMs=(status.native.time.jday-2440587.5)*86400000;
      const drift=toggle.checked&&(Math.abs(nativeMs-Date.now())>2000||Math.abs(status.native.time.timerate-1/86400)>1e-10);
      if(!pending&&!drift)return true;
      syncing=true;const version=revision;
      try{
        const body=toggle.checked?{mode:'live'}:{mode:'simulation',utc:fixedUtc()};
        const response=await fetch('/api/celestial/clock',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json();
        if(response.status===409)return false;if(!response.ok)throw Error(data.error||'Computer clock synchronization failed.');
        status.native=data.native;if(version===revision)pending=false;return !pending;
      }finally{syncing=false;}
    }
  };
}
