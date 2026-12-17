import {missionFrame} from './mars-playback.js';
const AU=149597870.7;
const svg=(tag,attributes={})=>{const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v]of Object.entries(attributes))node.setAttribute(k,String(v));return node;};
export function createMarsPlot(plot,route,{animated=false}={}){
 let fraction=0,point,layer,moving=[],trail,arrivalLabel=null,disposed=false;
 const prefix=plot.id==='mars-plot'?'mars':'celestial-mars',positions=route.path.map(p=>p.spacecraftKm),all=[...route.contextOrbits.earth,...route.contextOrbits.mars,...positions],extent=Math.max(...all.flatMap(p=>[Math.abs(p[0]),Math.abs(p[1])]))/AU;
 const d=values=>values.map((p,i)=>(i?'L':'M')+point(p).map(v=>v.toFixed(3)).join(',')).join(' ');
 function path(values,attributes){const node=svg('path',{d:d(values),fill:'none','vector-effect':'non-scaling-stroke',...attributes});layer.append(node);return node;}
 function marker(label,position,color,radius,{outline=false,hollow=false,opacity=1,craft=false}={}){
  const circle=svg('circle',{r:radius,fill:hollow?'none':outline?'var(--background-color-surface-sunken)':color,stroke:color,'stroke-width':2,opacity}),text=svg('text',{fill:'var(--text-color-primary)','font-size':13,opacity});text.textContent=label;layer.append(circle,text);
  const icon=craft?svg('g',{'aria-hidden':'true',fill:'#17210e',stroke:'#d8e9c5','stroke-width':1.2,'stroke-linejoin':'round'}):null;
  if(icon){icon.append(svg('path',{d:'M-11-4h6v8h-6zM5-4h6v8H5zM-5 0h10M-8-4v8M8-4v8M-11 0h6M5 0h6'}),svg('rect',{x:-3,y:-5,width:6,height:10,rx:1}),svg('path',{d:'M0-5v-4M-3-11q3 4 6 0M0 5v3',fill:'none'}));layer.append(icon);}
  const move=p=>{const [x,y]=point(p),left=x>plot.viewBox.baseVal.width*.65;circle.setAttribute('cx',x);circle.setAttribute('cy',y);if(icon)icon.setAttribute('transform',`translate(${x} ${y}) rotate(-25)`);text.setAttribute('x',x+(left?-12:12));text.setAttribute('y',y+(/Earth|Spacecraft/.test(label)?23:label==='Mars'?-19:-12));text.setAttribute('text-anchor',left?'end':'start');};move.label=text;move(position);return move;
 }
 function update(value){
  fraction=value;if(disposed||!layer)return;const frame=missionFrame(route,value);
  if(animated){moving[0](frame.earthKm);moving[1](frame.marsKm);moving[2](frame.spacecraftKm);trail.setAttribute('d',d([...positions.slice(0,frame.index+1),frame.spacecraftKm]));arrivalLabel.style.visibility=value>.98?'hidden':'visible';}
  plot.dataset.fraction=value.toFixed(5);return frame;
 }
 function layout(){
  if(disposed)return;const box=plot.getBoundingClientRect();if(box.width<20||box.height<20)return;
  const width=box.width,height=box.height,scale=Math.min(width*.38,height*.39)/extent;
  plot.setAttribute('viewBox',`0 0 ${width} ${height}`);plot.querySelectorAll('g').forEach(n=>n.remove());layer=svg('g');plot.append(layer);point=p=>[width/2+p[0]/AU*scale,height/2-p[1]/AU*scale];
  for(const radius of [1,1.5,2])if(radius<=extent*1.2){layer.append(svg('circle',{cx:width/2,cy:height/2,r:radius*scale,fill:'none',stroke:'var(--border-color-base)','stroke-dasharray':'3 7'}));const label=svg('text',{x:width/2+7,y:height/2-radius*scale-5,'font-size':11,fill:'var(--text-color-secondary)'});label.textContent=radius+' AU';layer.append(label);}
  path(route.contextOrbits.earth,{stroke:'#8aa8c1','stroke-width':1.5,opacity:.5});path(route.contextOrbits.mars,{stroke:'#c58b71','stroke-width':1.5,opacity:.5});
  const flight=path(positions,{stroke:'#2ed9ff','stroke-width':animated?1.5:3,opacity:animated?.4:1});flight.id=prefix+'-flight-path';if(animated)flight.setAttribute('stroke-dasharray','4 5');
  marker('Sun',[0,0,0],'#e1c572',8);const first=route.path[0],last=route.path.at(-1);
  if(animated){
   marker('',first.earthKm,'#8aa8c1',5,{outline:true,opacity:.5});arrivalLabel=marker('Arrival',last.marsKm,'#edb295',7,{outline:true,opacity:.6}).label;
   trail=path([first.spacecraftKm],{stroke:'#2ed9ff','stroke-width':3});trail.id=prefix+'-trail';
   moving=[marker('Earth',first.earthKm,'#8aa8c1',6),marker('Mars',first.marsKm,'#c58b71',6),marker('Spacecraft',first.spacecraftKm,'var(--color-brand)',17,{hollow:true,craft:true})];
  }else{
   marker('Earth · departure',first.earthKm,'#8aa8c1',6);marker('Mars · departure',first.marsKm,'#c58b71',6,{outline:true});marker('Mars · arrival',last.marsKm,'#edb295',7);
   const [x,y]=point(last.spacecraftKm),encounter=svg('path',{d:`M${x-4},${y-4}l8,8m-8,0l8,-8`,stroke:'var(--color-brand)','stroke-width':2});encounter.id=prefix+'-encounter';layer.append(encounter);
  }
  update(fraction);
 }
 const observer=new ResizeObserver(layout);observer.observe(plot);layout();
 return {update,dispose(){disposed=true;observer.disconnect();}};
}
