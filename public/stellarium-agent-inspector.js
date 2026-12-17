const tags=new Set(['B','STRONG','I','EM','BR','P','DIV','SPAN','H1','H2','H3','H4','TABLE','TBODY','THEAD','TR','TD','TH','SUP','SUB','UL','OL','LI']);
export function nativeInfoFragment(html){
  const parsed=new DOMParser().parseFromString(html,'text/html'),fragment=document.createDocumentFragment();
  function copy(source,target){for(const node of source.childNodes){if(node.nodeType===Node.TEXT_NODE)target.append(document.createTextNode(node.textContent));else if(node.nodeType===Node.ELEMENT_NODE&&!['SCRIPT','STYLE','IFRAME','OBJECT','IMG','LINK','META'].includes(node.tagName)){const next=tags.has(node.tagName)?document.createElement(node.tagName.toLowerCase()):document.createDocumentFragment();copy(node,next);target.append(next);}}}
  copy(parsed.body,fragment);return fragment;
}
const element=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
export function organizedObjectInfo(data){
  const result=document.createDocumentFragment(),source=element('div');source.append(nativeInfoFragment(data.html));
  const aliases=[...source.querySelectorAll('h1,h2,h3,h4')].map(n=>n.textContent.trim()).filter(Boolean);
  for(const n of source.querySelectorAll('h1,h2,h3,h4'))n.remove();
  for(const n of source.querySelectorAll('br'))n.replaceWith(document.createTextNode('\n'));
  for(const n of source.querySelectorAll('p,div,tr,li'))n.append(document.createTextNode('\n'));
  for(const n of source.querySelectorAll('td,th'))n.append(document.createTextNode(' '));
  const groups=new Map(['At a glance','Appearance & physical properties','Position & coordinates','Timing & motion','Additional details'].map(k=>[k,[]]));
  for(const line of source.textContent.split('\n').map(s=>s.trim()).filter(Boolean)){
    const colon=line.indexOf(':'),label=colon>0?line.slice(0,colon).trim():'',value=colon>0?line.slice(colon+1).trim():line;
    let group='Additional details';
    if(/^(Type|Magnitude|Distance|Spectral Type|IAU Constellation|Illuminated)$/i.test(label))group='At a glance';
    else if(/RA\/Dec|HA\/Dec|Az\.|Alt\.|long\.|lat\.|obliquity|Zodiac|point|Position Angle of axis/i.test(label))group='Position & coordinates';
    else if(/Rise|Transit|Set$|Time|day|period|motion|velocity|Digression|angle \(\d/i.test(label))group='Timing & motion';
    else if(/Magnitude|Color|Parallax|Spectral|diameter|radius|Albedo|Phase|Elong|separation|Distance|Illuminated/i.test(label))group='Appearance & physical properties';
    groups.get(group).push({label,value});
  }
  for(const [name,rows] of groups){
    if(!rows.length)continue;
    const section=name==='At a glance'?element('section',undefined,'object-facts'):element('details',undefined,'object-section');
    section.append(element(name==='At a glance'?'h4':'summary',name));
    const list=element('dl');for(const row of rows){const pair=element('div',undefined,'object-fact');if(row.label)pair.append(element('dt',row.label));pair.append(element('dd',row.value));list.append(pair);}section.append(list);result.append(section);
  }
  if(aliases.some(a=>a!==data.name)){const details=element('details',undefined,'object-section');details.append(element('summary','Names & catalog identifiers'),element('p',aliases.join('\n'),'object-identifiers'));result.append(details);}
  const native=element('details',undefined,'object-section');native.append(element('summary','Original Stellarium information'));const formatted=element('div',undefined,'object-native');formatted.append(nativeInfoFragment(data.html));native.append(formatted);result.append(native);
  const fields=element('details',undefined,'object-section');fields.append(element('summary','All native catalog fields'),element('pre',JSON.stringify(data.info,null,2)));result.append(fields);
  return result;
}
export function initSkyInspector({enabled,nativeGui=false}){
  const panel=document.getElementById('celestial-object-info'),title=document.getElementById('celestial-object-name'),context=document.getElementById('celestial-object-context'),body=document.getElementById('celestial-object-data');
  let generation=0,request=null;
  const close=()=>{generation++;request?.abort();request=null;panel.hidden=true;body.replaceChildren();};
  document.getElementById('celestial-object-close').addEventListener('click',close);
  panel.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
  function show(data){
    if(nativeGui||!data?.selected)return;panel.hidden=false;
    const utc=data.context?.utc,date=utc?new Date(utc):null;
    title.textContent=data.name;context.textContent='STELLARIUM · '+(date&&Number.isFinite(date.getTime())?date.toISOString().slice(0,19).replace('T',' · ')+' UTC':'Native catalog information');body.replaceChildren(organizedObjectInfo(data));panel.scrollTop=0;
    if(data.catalogNotice)body.prepend(element('p','Catalog note: '+data.catalogNotice,'image-processing'));
    if(data.related?.length>1){const nav=element('nav',undefined,'object-members');nav.setAttribute('aria-label','Inspect group member properties');for(const item of data.related){const button=element('button',item.name);button.type='button';button.setAttribute('aria-pressed',String(item.name===data.name));button.addEventListener('click',()=>show({...item,related:data.related}));nav.append(button);}body.prepend(nav);}
  }
  async function pick(point){
    if(!enabled())return;request?.abort();const own=new AbortController(),token=++generation;request=own;
    if(!nativeGui){panel.hidden=false;title.textContent='Selecting object…';context.textContent='Local Stellarium';body.textContent='Identifying the object at your click.';}
    try{
      const response=await fetch('/api/celestial/pick',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(point),signal:own.signal});const data=await response.json();if(!response.ok)throw Error(data.error||'Object selection failed.');
      if(token!==generation||!enabled())return;
      if(nativeGui)return;
      if(!data.selected){title.textContent='No object selected';context.textContent='Local Stellarium';body.textContent='No catalog object was selected here. Click closer to a star, planet or deep-sky object.';return;}
      show(data);
    }catch(e){if(!own.signal.aborted&&token===generation){panel.hidden=false;title.textContent='Selection unavailable';context.textContent='Local Stellarium';body.textContent=e.message;}}
    finally{if(request===own)request=null;}
  }
  return {pick,close,show};
}
