// Presentation geometry derived from validated measurements, never injection truth.
// A central, constant-speed crossing is illustrative, not an orbital solution.
export function transitModel(result){
  if(result?.outcome!=='transit candidate'||result.validation?.reportEligible!==true)return null;
  const {period,duration,epoch,depth,baseline,radiusEarth,points}=result;
  if(![period,duration,epoch,depth,baseline,radiusEarth].every(Number.isFinite)||period<=duration||duration<=0||depth<=0||depth>=baseline||radiusEarth<=0||!Array.isArray(points)||points.length<3)throw Error('Transit illustration requires valid measured transit evidence.');
  const radiusRatio=Math.sqrt(depth/baseline),first=points[0][0],last=points.at(-1)[0];
  const centers=(result.validation.eventEvidence||[]).filter(e=>e.supported).map(e=>epoch+e.cycle*period).filter(t=>t>=first&&t<=last);
  if(!centers.length)throw Error('Transit illustration requires a supported sampled event.');
  const windowDays=Math.min(duration*4,period*.8);
  const initialEvent=Math.max(0,centers.findIndex(t=>t-windowDays/2>=first&&t+windowDays/2<=last));
  return {kind:'candidate',period,duration,epoch,depth,baseline,radiusEarth,radiusRatio,points,centers,windowDays,initialEvent,first,last};
}
export function observationModel(result){
  if(result?.validation?.reportEligible!==true)return null;
  if(result.outcome==='transit candidate')return transitModel(result);
  const kind={'likely eclipsing binary':'binary','no convincing transit':'quiet',inconclusive:'uncertain'}[result.outcome];
  if(!kind)return null;
  const points=result.points,first=points?.[0]?.[0],last=points?.at(-1)?.[0],baseline=result.quality?.medianFlux??result.baseline;
  if(!Array.isArray(points)||points.length<3||![first,last,baseline].every(Number.isFinite)||last<=first||baseline<=0)throw Error('Observation illustration requires valid measured samples.');
  const cadence=result.quality?.cadenceDays||Math.min(...points.slice(1).map((p,i)=>p[0]-points[i][0]));
  if(kind==='binary'){
    const {period,duration,epoch,depth}=result;
    if(![period,duration,epoch,depth].every(Number.isFinite)||period<=duration||duration<=0||depth<=0)throw Error('Eclipse illustration requires validated timing.');
    const events=(result.validation.eventEvidence||[]).filter(e=>e.supported).map(e=>({time:epoch+e.cycle*period,depth:e.depth,cycle:e.cycle,source:'observed'})).filter(e=>e.time>=first&&e.time<=last&&Number.isFinite(e.depth)&&e.depth>0);
    if(result.validation.checks?.secondaryFlag&&result.secondaryDepth>0){
      for(let cycle=Math.ceil((first-epoch)/period-.5);epoch+(cycle+.5)*period<=last;cycle++){
        const time=epoch+(cycle+.5)*period;
        if(points.filter(p=>Math.abs(p[0]-time)<=duration/2).length>=3)events.push({time,depth:result.secondaryDepth,cycle:cycle+.5,source:'secondary estimate'});
      }
    }
    events.sort((a,b)=>a.time-b.time);if(!events.length)throw Error('Eclipse illustration requires a sampled eclipse.');
    const centers=events.map(e=>e.time),windowDays=Math.min(duration*4,period*.8),initialEvent=Math.max(0,centers.findIndex(t=>t-windowDays/2>=first&&t+windowDays/2<=last));
    return {kind,points,first,last,baseline:result.baseline,depth,period,duration,epoch,events,centers,windowDays,initialEvent,cadence};
  }
  const span=last-first,windowDays=kind==='uncertain'?span*1.5:Math.min(3,span),centers=[];
  if(kind==='uncertain')centers.push(first+windowDays/2);
  else for(let start=first;start<last;start+=windowDays)centers.push(Math.min(start+windowDays/2,last-windowDays/2));
  return {kind,points,first,last,baseline,depth:0,period:null,duration:null,centers,windowDays,initialEvent:0,cadence,flags:result.validation.flags||[]};
}
export function observedFluxAt(model,time){
  if(time<model.first||time>model.last)return null;
  let lo=0,hi=model.points.length-1;
  while(lo<hi){const mid=(lo+hi)>>1;if(model.points[mid][0]<time)lo=mid+1;else hi=mid;}
  const nearest=lo>0&&Math.abs(model.points[lo-1][0]-time)<Math.abs(model.points[lo][0]-time)?model.points[lo-1]:model.points[lo];
  return Math.abs(nearest[0]-time)<=model.cadence*1.5?nearest[1]:null;
}
export function binaryPosition(model,event,time){
  const phase=time-model.events[event].time,inEclipse=Math.abs(phase)<=model.duration/2;
  return {phase,inEclipse,depth:model.events[event].depth,frontB:event%2===0};
}
export function transitPosition(model,time,starRadius){
  const phase=((time-model.epoch+model.period/2)%model.period+model.period)%model.period-model.period/2;
  const planetRadius=starRadius*model.radiusRatio;
  // Approximate fitted duration as first-to-last contact in this central crossing.
  return {phase,planetRadius,x:phase/model.duration*2*(starRadius+planetRadius),inTransit:Math.abs(phase)<=model.duration/2};
}

export function createTransitPlayer(){
  const $=id=>document.getElementById(id),root=$('transit-illustration'),scene=$('transit-scene'),timeline=$('transit-timeline');
  const play=$('transit-play'),scrub=$('transit-scrub'),speed=$('transit-speed'),next=$('transit-next');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let model=null,event=0,time=0,playing=false,frame=0,previous=null,inView=false,lastLabels=0;
  function cancel(){if(frame)cancelAnimationFrame(frame);frame=0;previous=null;}
  function bounds(){const center=model.centers[event];return [center-model.windowDays/2,center+model.windowDays/2];}
  function updateControls(){
    play.textContent=playing?'Pause':'Play';play.setAttribute('aria-pressed',String(playing));
    $('transit-event').textContent=model.kind==='candidate'?`Observed event ${event+1} of ${model.centers.length} · Repetition ${model.period.toFixed(3)} days`:model.kind==='binary'?`Eclipse ${event+1} of ${model.centers.length} · Photometric repetition ${model.period.toFixed(3)} days`:`Window ${event+1} of ${model.centers.length} · ${(model.last-model.first).toFixed(2)} observed days · No accepted transit period`;
    $('transit-clock-scale').textContent=`Time compressed · 1 s = ${(model.windowDays/12*24*Number(speed.value)).toFixed(2)} hours · Focused window loops`;
    next.disabled=model.centers.length<2;
    next.textContent=model.kind==='candidate'?'Next observed transit ↗':model.kind==='binary'?'Next eclipse ↗':'Next observation window ↗';
  }
  function labels(){
    const [start,end]=bounds();
    const state=model.kind==='candidate'?(transitPosition(model,time,1).inTransit?'Within fitted transit window':'Outside fitted transit window'):model.kind==='binary'?(binaryPosition(model,event,time).inEclipse?'Within observed eclipse window':'Stars moving toward or away from eclipse'):observedFluxAt(model,time)===null?'No observations · Flux unknown':`Nearest measured flux ${observedFluxAt(model,time).toFixed(4)}`;
    scrub.value=String(Math.round((time-start)/(end-start)*1000));
    $('transit-time').textContent=`Day ${time.toFixed(3)} · ${state}`;
    scrub.setAttribute('aria-valuetext',`Day ${time.toFixed(3)}; ${state}`);
  }
  function fit(canvas){
    const width=canvas.clientWidth,height=canvas.clientHeight;if(!width||!height)return null;
    const dpr=devicePixelRatio||1;
    if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);}
    const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);return {ctx,width,height};
  }
  function text(ctx,str,x,y,color='#91a6b3',size=10,align='left'){
    ctx.fillStyle=color;ctx.font=`${size}px "Segoe UI", sans-serif`;ctx.textAlign=align;ctx.fillText(str,x,y);
  }
  function drawScene(){
    const fitted=fit(scene);if(!fitted)return;
    const {ctx,width:w,height:h}=fitted,cx=w/2,cy=h*.47,r=Math.min(76,h*.26,w*.18);
    ctx.fillStyle='#080f17';ctx.fillRect(0,0,w,h);
    for(let i=0;i<36;i++){ctx.fillStyle=i%3?'#56718550':'#b5d2b65a';ctx.beginPath();ctx.arc((i*131.7+23)%w,(i*71.3+11)%h,i%4===0?1:.6,0,Math.PI*2);ctx.fill();}
    if(model.kind!=='candidate'){drawObservationScene(ctx,w,h,cx,cy,r);return;}
    const position=transitPosition(model,time,r);
    ctx.strokeStyle='#44635770';ctx.setLineDash([3,6]);ctx.beginPath();ctx.moveTo(18,cy);ctx.lineTo(w-18,cy);ctx.stroke();ctx.setLineDash([]);
    const halo=ctx.createRadialGradient(cx,cy,r*.75,cx,cy,r*1.65);halo.addColorStop(0,'#dfdc7238');halo.addColorStop(1,'#dfdc7200');ctx.fillStyle=halo;ctx.beginPath();ctx.arc(cx,cy,r*1.65,0,Math.PI*2);ctx.fill();
    const star=ctx.createRadialGradient(cx-r*.3,cy-r*.35,r*.03,cx,cy,r);star.addColorStop(0,'#fff8cc');star.addColorStop(.35,'#e5da94');star.addColorStop(.75,'#adb46a');star.addColorStop(1,'#647344');
    ctx.fillStyle=star;ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();
    // Clipping limits decorative surface shading to the star, without measuring it.
    ctx.save();ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.clip();ctx.strokeStyle='#fff2b50d';
    for(let i=0;i<7;i++){ctx.beginPath();ctx.ellipse(cx,cy-r+i*r/3,r*.98,r*.08,0,0,Math.PI*2);ctx.stroke();}ctx.restore();
    const px=cx+position.x,pr=position.planetRadius;
    if(px+pr>=0&&px-pr<=w){
      const planet=ctx.createRadialGradient(px-pr*.35,cy-pr*.4,pr*.05,px,cy,pr);planet.addColorStop(0,'#46646b');planet.addColorStop(.6,'#192d38');planet.addColorStop(1,'#090f18');
      ctx.fillStyle=planet;ctx.beginPath();ctx.arc(px,cy,pr,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#84a9a880';ctx.lineWidth=1;ctx.stroke();
      text(ctx,`Candidate · ≈${model.radiusEarth.toFixed(1)} Earth radii`,Math.max(12,Math.min(w-150,px-35)),cy-r-22,'#bddaa8',10);
    }
    text(ctx,'FRONT VIEW · ILLUSTRATIVE CENTRAL CROSSING',14,20,'#94ab90',8);
    text(ctx,'Host star · 1 solar radius assumed',cx,cy+r+24,'#d4d6ad',10,'center');
    text(ctx,position.inTransit?'Candidate passes in front of the stellar disk':'Follow the candidate approaching and leaving the star',cx,h-16,'#8fa79a',10,'center');
  }
  function disk(ctx,x,y,r,blue=false){
    const glow=ctx.createRadialGradient(x,y,r*.7,x,y,r*1.6);glow.addColorStop(0,blue?'#80bdff38':'#dfdc7238');glow.addColorStop(1,'#00000000');ctx.fillStyle=glow;ctx.beginPath();ctx.arc(x,y,r*1.6,0,Math.PI*2);ctx.fill();
    const gradient=ctx.createRadialGradient(x-r*.3,y-r*.35,0,x,y,r);gradient.addColorStop(0,blue?'#e8f6ff':'#fff8cc');gradient.addColorStop(.5,blue?'#83c5e6':'#dfcc84');gradient.addColorStop(1,blue?'#345b85':'#747343');ctx.fillStyle=gradient;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  function drawObservationScene(ctx,w,h,cx,cy,r){
    if(model.kind==='binary'){
      const position=binaryPosition(model,event,time),ra=r*.78,rb=ra*.8,impact=(ra+rb)*.95,contact=Math.sqrt((ra+rb)**2-impact**2),separation=position.phase/model.duration*2*contact;
      const a=()=>disk(ctx,cx-separation*.45,cy-impact*.5,ra),b=()=>disk(ctx,cx+separation*.55,cy+impact*.5,rb,true);
      if(position.frontB){a();b();}else{b();a();}
      text(ctx,'TWO LUMINOUS STARS · ILLUSTRATIVE GEOMETRY',14,20,'#94ab90',8);
      text(ctx,position.inEclipse?'Overlapping stars reduce the combined light':'Follow the stars approaching and leaving eclipse',cx,h-35,'#bfd7e5',10,'center');
      text(ctx,`Selected dip ≈ ${(position.depth/model.baseline*100).toFixed(2)}% · ${model.events[event].source}`,cx,h-16,'#e9bf80',10,'center');
      return;
    }
    const flux=observedFluxAt(model,time),unknown=flux===null,[start,end]=bounds(),progress=(time-start)/(end-start);
    disk(ctx,cx,cy,r);
    ctx.strokeStyle=model.kind==='uncertain'?'#e9bf80':'#b5df89';ctx.lineWidth=2;ctx.setLineDash(model.kind==='uncertain'?[4,7]:[]);ctx.beginPath();ctx.arc(cx,cy,r+15,progress*Math.PI*2,progress*Math.PI*2+Math.PI*1.4);ctx.stroke();ctx.setLineDash([]);
    text(ctx,model.kind==='quiet'?'STELLAR PHOTOMETRY · WATCH THE MEASUREMENTS':'OBSERVATION WATCH · CAUSE UNRESOLVED',14,20,'#94ab90',8);
    text(ctx,unknown?'NO DATA HERE':`FLUX ${flux.toFixed(4)}`,cx,cy+r+38,unknown?'#e9bf80':'#b5df89',12,'center');
    if(!unknown){
      const spread=Math.max(...model.points.map(p=>Math.abs(p[1]-model.baseline)),.0001),half=Math.min(80,w*.25),offset=Math.max(-1,Math.min(1,(flux-model.baseline)/spread))*half;
      ctx.strokeStyle='#47605f';ctx.beginPath();ctx.moveTo(cx-half,h-28);ctx.lineTo(cx+half,h-28);ctx.stroke();ctx.fillStyle='#b5df89';ctx.beginPath();ctx.arc(cx+offset,h-28,4,0,Math.PI*2);ctx.fill();
    }
    text(ctx,unknown?'More observations are needed; future brightness is unknown':'Expanded brightness meter · Star size and color are illustrative',cx,h-9,'#91a6b3',9,'center');
  }
  function drawTimeline(){
    const fitted=fit(timeline);if(!fitted)return;
    const {ctx,width:w,height:h}=fitted,left=51,right=w-15,top=15,bottom=h-33;
    const start=time-model.windowDays/2,end=time+model.windowDays/2;
    let min=model.baseline-model.depth*1.5,max=model.baseline+model.depth*.35;
    for(const [,flux] of model.points){min=Math.min(min,flux);max=Math.max(max,flux);}
    const pad=Math.max((max-min)*.08,model.baseline*.00001);min-=pad;max+=pad;
    const sx=t=>left+(t-start)/(end-start)*(right-left),sy=f=>bottom-(f-min)/(max-min)*(bottom-top);
    ctx.fillStyle='#0a131b';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#263642';ctx.lineWidth=1;
    for(let i=0;i<3;i++){const flux=min+(max-min)*i/2,y=sy(flux);ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke();text(ctx,flux.toFixed(3),left-7,y+3,'#8096a6',8,'right');}
    ctx.save();ctx.beginPath();ctx.rect(left,top,right-left,bottom-top);ctx.clip();
    if(model.duration)for(const center of model.centers){const a=sx(center-model.duration/2),b=sx(center+model.duration/2);if(b>=left&&a<=right){ctx.fillStyle='#b5df8510';ctx.fillRect(a,top,b-a,bottom-top);}}
    for(const [a,b] of [[start,Math.min(end,model.first)],[Math.max(start,model.last),end]])if(b>a){ctx.fillStyle='#e9bf8015';ctx.fillRect(sx(a),top,sx(b)-sx(a),bottom-top);if(sx(b)-sx(a)>65)text(ctx,'No observations',sx(a)+8,top+14,'#d6b787',9);}
    ctx.fillStyle='#b5df89b0';for(const [t,f] of model.points){if(t<start||t>end)continue;ctx.beginPath();ctx.arc(sx(t),sy(f),2,0,Math.PI*2);ctx.fill();}
    // This is the measured two-level box fit, not a new physical light-curve model.
    ctx.strokeStyle='#e9bf80';ctx.lineWidth=1.5;ctx.beginPath();
    const vertices=[[Math.max(start,model.first),model.baseline]];
    if(model.duration)for(const [i,center] of model.centers.entries()){const a=center-model.duration/2,b=center+model.duration/2;if(b<start||a>end)continue;const depth=model.kind==='binary'?model.events[i].depth:model.depth;vertices.push([a,model.baseline],[a,model.baseline-depth],[b,model.baseline-depth],[b,model.baseline]);}
    vertices.push([Math.min(end,model.last),model.baseline]);ctx.save();ctx.beginPath();ctx.rect(Math.max(left,sx(model.first)),top,Math.max(0,Math.min(right,sx(model.last))-Math.max(left,sx(model.first))),bottom-top);ctx.clip();ctx.beginPath();vertices.forEach(([t,f],i)=>i?ctx.lineTo(sx(t),sy(f)):ctx.moveTo(sx(t),sy(f)));ctx.stroke();ctx.restore();
    const marker=sx(time);ctx.strokeStyle='#d6ecc9';ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(marker,top);ctx.lineTo(marker,bottom);ctx.stroke();ctx.setLineDash([]);
    const markerFlux=model.kind==='candidate'?model.baseline-(transitPosition(model,time,1).inTransit?model.depth:0):observedFluxAt(model,time);if(markerFlux!==null){ctx.fillStyle='#edc486';ctx.beginPath();ctx.arc(marker,sy(markerFlux),4,0,Math.PI*2);ctx.fill();}ctx.restore();
    for(let i=0;i<=4;i++){const t=start+(end-start)*i/4;text(ctx,t.toFixed(2),sx(t),h-17,'#8196a4',8,'center');}
    text(ctx,'Observation time (days) · Normalized flux',w/2,h-3,'#8196a4',8,'center');
  }
  function draw(){if(!model||root.hidden)return;drawScene();drawTimeline();labels();}
  function tick(now){
    frame=0;if(!model||!playing||document.hidden||!inView)return;
    if(previous!==null){const [start,end]=bounds();time+=Math.min((now-previous)/1000,.1)*model.windowDays/12*Number(speed.value);if(time>end)time=start+(time-start)%(end-start);}
    previous=now;drawScene();drawTimeline();if(now-lastLabels>100){labels();lastLabels=now;}
    frame=requestAnimationFrame(tick);
  }
  function schedule(){if(model&&playing&&inView&&!document.hidden&&!frame)frame=requestAnimationFrame(tick);}
  function setPlaying(value){playing=value;cancel();if(!model)return;updateControls();labels();schedule();}
  function reset(){setPlaying(false);model=null;root.hidden=true;}
  play.addEventListener('click',()=>{if(model)setPlaying(!playing);});
  scrub.addEventListener('input',()=>{if(!model)return;const fraction=Number(scrub.value)/1000;setPlaying(false);const [start,end]=bounds();time=start+fraction*(end-start);draw();});
  speed.addEventListener('change',()=>{if(model){previous=null;updateControls();}});
  next.addEventListener('click',()=>{if(!model)return;event=(event+1)%model.centers.length;time=model.centers[event]-(model.duration?model.duration*.75:model.windowDays/2);previous=null;updateControls();draw();});
  document.addEventListener('visibilitychange',()=>{cancel();schedule();});
  reduced.addEventListener('change',()=>{if(reduced.matches)setPlaying(false);});
  new IntersectionObserver(entries=>{inView=entries[0].isIntersecting;cancel();schedule();},{threshold:.05}).observe(root);
  new ResizeObserver(draw).observe(scene);
  return {reset,show(result){
    reset();model=observationModel(result);root.hidden=false;root.dataset.kind=model?.kind||'unavailable';
    $('transit-heading').textContent=({candidate:'A transit, brought to life.',binary:'When two stars eclipse.',quiet:'A quiet star, under observation.',uncertain:'The mystery needs more light.'})[model?.kind]||'What the evidence supports.';
    $('transit-player-content').hidden=!model;$('transit-unavailable').hidden=Boolean(model);
    if(!model){$('transit-unavailable').textContent=result.binaryFlag?'The evidence favors eclipsing stars. A planet-size transit illustration would be misleading for this sample.':result.outcome==='inconclusive'?'More evidence is needed before a repeating planet transit can be illustrated.':'No convincing transit was detected. There is no supported planet crossing to animate.';return;}
    event=model.initialEvent;time=model.centers[event]-(model.duration?(reduced.matches?0:model.duration*.75):model.windowDays/2);speed.value='1';
    const copy={
      candidate:['A planet-candidate interpretation of the measured dips. The size ratio follows the dip depth; a central crossing and a solar-radius host are assumed.',`Size ratio shown to scale · Candidate/star radius ≈ ${model.radiusRatio?.toFixed(3)} · Fitted duration ${(model.duration*24).toFixed(2)} h`,'Candidate, not a confirmed planet. Approximate radius ratio = √(dip depth / baseline flux), using a uniform-brightness star. Shading and ingress/egress are illustrative. The fitted duration sets crossing time; orbital distance and inclination are not measured.','Measured box fit'],
      binary:['The evidence favors an eclipsing binary. Two luminous stars illustrate how overlapping disks can produce different dip depths.',`Illustrative star sizes · Measured eclipse window ${(model.duration*24).toFixed(2)} h`,'Star sizes, colors, grazing path and alternating foreground order are illustrative, not recovered physical parameters. Timing and dip depths follow the measured evidence. Photometric repetition is not necessarily the full binary orbital period.','Measured eclipse depths'],
      quiet:['Track the actual brightness measurements as the monitoring ring sweeps around the star. No convincing repeating transit was detected.',`${(model.last-model.first).toFixed(2)} days of observations · No accepted transit period`,'The ring is a monitoring indicator, not stellar rotation or an orbit. Star size and color are illustrative; the expanded meter shows measured brightness variations. No detected transit does not exclude planets.','Median flux reference'],
      uncertain:['Explore the recorded light, then watch the timeline enter an unobserved region. The evidence does not yet support a reliable interpretation.',`${(model.last-model.first).toFixed(2)} observed days · Additional timeline space contains no data`,'The star and monitoring ring are illustrative. No planet size, orbit or accepted transit period is inferred. Shaded regions contain no measurements; no future flux or repeated event is predicted. More coverage or better data may help.','Median flux reference']
    }[model.kind];
    $('transit-intro').textContent=copy[0];$('transit-size').textContent=copy[1];$('transit-assumptions').textContent=copy[2]+' Playback loops an observation window; it does not simulate a complete orbit.';$('transit-fit-legend').textContent=copy[3];
    scene.setAttribute('aria-label',`${$('transit-heading').textContent} ${copy[2]}`);timeline.setAttribute('aria-label',`Scrolling actual synthetic observations and ${copy[3].toLowerCase()}; shaded regions have no data.`);scrub.setAttribute('aria-label','Time within the selected observation window');
    updateControls();draw();setPlaying(!reduced.matches);
  }};
}
