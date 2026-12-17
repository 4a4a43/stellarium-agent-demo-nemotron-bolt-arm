const fraction=x=>x-Math.floor(x),random=i=>fraction(Math.sin(i*127.1+311.7)*43758.5453);
// Bounded educational particle geometry, not gravitational integration or a fit.
export function galaxyParticle(i,progress,mode){
  const p=Math.max(0,Math.min(1,progress)),r=Math.sqrt(random(i+1))*.72,theta=(i%2)*Math.PI+r*7+(random(i+5)-.5)*.7;
  const angle=theta+p*2*Math.PI*.25/(r+.2),disk=[r*Math.cos(angle),r*Math.sin(angle)*.53];
  if(mode==='rotation')return disk;
  const blend=p*p*(3-2*p);
  if(mode==='formation'){
    const a=random(i+8)*Math.PI*2,cloud=[Math.cos(a)*(.4+random(i+3)*.52),Math.sin(a)*(.4+random(i+3)*.52)*.65];
    return cloud.map((x,j)=>x*(1-blend)+disk[j]*blend);
  }
  const side=i%2?1:-1,approach=.55*(1-blend),swirl=p*Math.PI*1.6;
  const orbit=[disk[0]*.52+side*approach*Math.cos(swirl),disk[1]*.52+side*approach*Math.sin(swirl)*.55];
  const a=random(i+17)*Math.PI*2,remnant=[r*Math.cos(a)*.82,r*Math.sin(a)*.68],mix=Math.max(0,(p-.65)/.35);
  return orbit.map((x,j)=>x*(1-mix)+remnant[j]*mix);
}
export function createGalaxyAnimation(root){
  const make=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
  const eyebrow=make('div','CONCEPT LAB / EXPLORE A POSSIBLE PROCESS');eyebrow.className='eyebrow';
  const heading=make('h3','Galaxies, in motion.'),notice=make('p','General concept illustration. Not observed motion, a measured timescale, or a reconstructed history of the selected galaxy.');notice.className='concept-notice';
  const mode=make('select');mode.id='galaxy-animation-mode';mode.setAttribute('aria-label','Galaxy concept animation');for(const [value,label] of [['rotation','Differential rotation'],['formation','Gas to a growing disk'],['merger','An illustrative merger']]){const o=make('option',label);o.value=value;mode.append(o);}
  const canvas=make('canvas');canvas.id='galaxy-animation-canvas';canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Schematic galaxy particles; no measured motion or object-specific formation history');
  const stage=make('p');stage.id='galaxy-animation-stage';stage.setAttribute('aria-live','off');
  const scrub=make('input');scrub.type='range';scrub.min='0';scrub.max='1000';scrub.value='0';scrub.id='galaxy-animation-scrub';scrub.setAttribute('aria-label','Concept sequence progress; not physical time');
  const controls=make('div');controls.className='concept-controls';const play=make('button','Play');play.id='galaxy-animation-play';play.type='button';play.setAttribute('aria-pressed','false');const restart=make('button','Restart');restart.type='button';restart.id='galaxy-animation-restart';const speed=make('select');speed.setAttribute('aria-label','Concept playback speed');for(const v of [.5,1,2]){const o=make('option',`${v}×`);o.value=String(v);speed.append(o);}speed.value='1';controls.append(play,restart,speed);
  const explanation=make('p');explanation.className='image-processing';root.replaceChildren(eyebrow,heading,notice,mode,canvas,stage,scrub,controls,explanation);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');let active=false,playing=false,inView=false,progress=0,frame=0,last=null;
  const descriptions={rotation:'Particles at different radii move at different angular speeds in this schematic. It is not a measured rotation curve or a complete spiral-arm model.',formation:'Gas accumulation and star formation can build structure. This stylized disk-building path is one example, not a universal sequence or a reconstruction from pixels.',merger:'Interactions can redistribute stars and gas. This scripted merger blends into a remnant; the shape and outcome are illustrative, not predicted by an N-body simulation.'};
  function cancel(){if(frame)cancelAnimationFrame(frame);frame=0;last=null;}
  function labels(){scrub.value=String(Math.round(progress*1000));const phase=progress<.33?0:progress<.67?1:2;stage.textContent=mode.value==='rotation'?`Differential rotation · Sequence ${Math.round(progress*100)}%`:(mode.value==='formation'?['Gas gathers','Structure builds; stars form','A disk-like structure emerges']:['Two systems approach','An encounter rearranges structure','One possible merger remnant'])[phase];play.textContent=playing?'Pause':'Play';play.setAttribute('aria-pressed',String(playing));explanation.textContent=descriptions[mode.value]+' Sequence progress is not physical time. Playback loops for exploration.';}
  function draw(){
    if(!active)return;const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;const dpr=devicePixelRatio||1;if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#060d18';ctx.fillRect(0,0,w,h);
    const scale=Math.min(w*.47,h*.57),cx=w/2,cy=h*.5;
    for(let i=0;i<65;i++){ctx.fillStyle='#abc7dd45';ctx.fillRect(random(i+700)*w,random(i+900)*h,1,1);}
    const halo=ctx.createRadialGradient(cx,cy,0,cx,cy,scale*.9);halo.addColorStop(0,mode.value==='formation'?'#337d8d38':'#d7b66d22');halo.addColorStop(1,'#152d4100');ctx.fillStyle=halo;ctx.fillRect(0,0,w,h);
    for(let i=0;i<700;i++){const [x,y]=galaxyParticle(i,progress,mode.value),size=.65+random(i+20)*1.3;ctx.fillStyle=i%7===0?'#f0dba9':i%3===0?'#abd9ed':'#8fbbbfaa';ctx.beginPath();ctx.arc(cx+x*scale,cy+y*scale,size,0,Math.PI*2);ctx.fill();}
    ctx.fillStyle='#a5bcbe';ctx.font='9px Segoe UI, sans-serif';ctx.fillText('SCHEMATIC / NOT TO SCALE',14,22);labels();
  }
  function tick(now){frame=0;if(!active||!playing||!inView||document.hidden)return;if(last!==null)progress=(progress+Math.min((now-last)/1000,.1)/14*Number(speed.value))%1;last=now;draw();frame=requestAnimationFrame(tick);}
  function schedule(){if(active&&playing&&inView&&!document.hidden&&!frame)frame=requestAnimationFrame(tick);}
  function pause(){playing=false;cancel();labels();}
  function reset(){pause();active=false;root.hidden=true;}
  play.addEventListener('click',()=>{if(!active)return;playing=!playing;cancel();labels();schedule();});
  scrub.addEventListener('input',()=>{const value=Number(scrub.value)/1000;pause();progress=value;draw();});
  restart.addEventListener('click',()=>{progress=0;last=null;draw();});
  mode.addEventListener('change',()=>{progress=0;last=null;draw();});speed.addEventListener('change',()=>{last=null;});
  reduced.addEventListener('change',()=>{if(reduced.matches)pause();});document.addEventListener('visibilitychange',()=>{cancel();schedule();});new ResizeObserver(draw).observe(canvas);new IntersectionObserver(entries=>{inView=entries[0].isIntersecting;cancel();schedule();},{threshold:.05}).observe(root);
  return {reset,show(result){reset();active=true;root.hidden=false;progress=0;speed.value='1';const kind=result.images[0].inspections[0].visualClass;mode.value=kind==='spiral-like'?'rotation':kind==='irregular/interacting-like'?'merger':'formation';playing=!reduced.matches;draw();schedule();}};
}
