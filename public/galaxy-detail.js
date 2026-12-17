// Local virtual tiles only: no archive requests or full panorama decoding.
export function mountDetail(frame,viewport,info){
  if(!info.detail)return ()=>{};
  const layer=document.createElement('div');layer.className='detail-tiles';layer.setAttribute('aria-hidden','true');frame.append(layer);
  let scheduled=false;
  function update(){
    scheduled=false;if(!frame.isConnected)return;
    const bounds=frame.getBoundingClientRect(),view=viewport.getBoundingClientRect();
    if(bounds.width<=0||bounds.height<=0)return;
    const needed=bounds.width*Math.min(devicePixelRatio||1,2);
    const level=info.detail.levels.find(l=>l.width>=needed)||info.detail.levels.at(-1);
    const left=Math.max(0,(view.left-bounds.left)/bounds.width),right=Math.min(1,(view.right-bounds.left)/bounds.width),top=Math.max(0,(view.top-bounds.top)/bounds.height),bottom=Math.min(1,(view.bottom-bounds.top)/bounds.height);
    const tiles=level.tiles.filter(t=>(t.x+1)*512/level.width>=left&&t.x*512/level.width<=right&&(t.y+1)*512/level.height>=top&&t.y*512/level.height<=bottom);
    const keys=new Set(tiles.map(t=>`${level.level}/${t.x}-${t.y}`));
    for(const image of layer.children)if(!keys.has(image.dataset.key))image.remove();
    for(const t of tiles){const key=`${level.level}/${t.x}-${t.y}`;if([...layer.children].some(i=>i.dataset.key===key))continue;
      const img=document.createElement('img');img.dataset.key=key;img.alt='';img.draggable=false;img.src=`/api/tiles/${info.id}/${key}.jpg`;
      Object.assign(img.style,{left:`${t.x*512/level.width*100}%`,top:`${t.y*512/level.height*100}%`,width:`${Math.min(512,level.width-t.x*512)/level.width*100}%`,height:`${Math.min(512,level.height-t.y*512)/level.height*100}%`});layer.append(img);
    }
  }
  const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(update);}};
  viewport.addEventListener('scroll',schedule,{passive:true});const observer=new ResizeObserver(schedule);observer.observe(frame);observer.observe(viewport);schedule();
  return ()=>{observer.disconnect();viewport.removeEventListener('scroll',schedule);};
}

export function addSourceEvidence(figure,frame,info,evidence,focus){
  if(!evidence?.available)return;
  const section=document.createElement('section');section.className='source-evidence';
  const add=(tag,text,parent=section)=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;};
  add('small','PUBLISHED TARGET RECORDS · LOCAL CATALOG');add('h3',`${evidence.matches.length} catalog target${evidence.matches.length===1?'':'s'} in your selection`);add('p',evidence.notice);
  const selector=add('select','');selector.setAttribute('aria-label','Published catalog target');selector.hidden=!evidence.matches.length;
  function activate(index){section.querySelectorAll('.catalog-source').forEach((row,i)=>row.hidden=i!==index);frame.querySelectorAll('.catalog-marker').forEach((marker,i)=>marker.setAttribute('aria-pressed',String(i===index)));selector.value=String(index);}
  selector.addEventListener('change',()=>activate(Number(selector.value)));
  evidence.matches.forEach((o,i)=>{
    const option=add('option',`${i+1}. ${o.id}`,selector);option.value=String(i);
    const marker=document.createElement('button');marker.type='button';marker.className='catalog-marker';marker.textContent=String(i+1);marker.setAttribute('aria-label',`Highlight catalog target ${o.id}`);marker.style.left=`${o.position[0]*100}%`;marker.style.top=`${o.position[1]*100}%`;frame.append(marker);
    const row=add('article','');row.className='catalog-source';row.id=`source-${info.id}-${i}`;
    add('h4',`${i+1}. ${o.id}`,row);add('p',`Spectroscopic redshift z = ${o.spectroscopicRedshift.toFixed(4)} · quality ${o.qualityFlag}`,row);add('p',o.qualityMeaning,row);add('p',`Sky position: RA ${o.raDeg.toFixed(7)}°, Dec ${o.decDeg.toFixed(7)}°. Numerical redshift uncertainty is not supplied in this subset.`,row).className='image-processing';
    const explain=add('p','Redshift measures how much the source’s light has been stretched toward longer wavelengths. This is a published spectrum-based result; the local vision model did not measure it.',row);explain.className='image-context';
    marker.addEventListener('click',()=>{activate(i);row.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});});
    const button=add('button','Inspect this target more closely',row);button.type='button';button.addEventListener('click',()=>focus(o.position));
    const link=add('a','Source: JADES release documentation ↗',row);link.href=evidence.references[0];link.target='_blank';link.rel='noopener noreferrer';
  });
  activate(0);
  add('p',evidence.limits).className='image-processing';figure.append(section);
}
