// A visual affordance, not catalog identification. Native picking remains the
// authority on click. Sample only a small neighborhood of the displayed frame.
export function createObjectHover(image){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=41;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  let last=0;
  const clear=()=>image.classList.remove('object-hover');
  function update(event,geometry){
    if(event.pointerType==='touch'){clear();return;}
    if(performance.now()-last<40)return;last=performance.now();
    const r=geometry(),x=(event.clientX-r.left)/(r.right-r.left),y=(event.clientY-r.top)/r.height;
    if(x<0||x>1||y<0||y>1){clear();return;}
    try{
      // Sample in CSS pixels, keeping the target forgiving at every view size.
      const scale=image.naturalHeight/r.height;
      ctx.clearRect(0,0,41,41);ctx.drawImage(image,x*image.naturalWidth-20*scale,y*image.naturalHeight-20*scale,41*scale,41*scale,0,0,41,41);
      const pixels=ctx.getImageData(0,0,41,41).data;
      let peak=0,inner=0,outer=0,ni=0,no=0,marker=0;
      for(let j=0;j<41;j++)for(let i=0;i<41;i++){
        const d=Math.hypot(i-20,j-20),k=(j*41+i)*4,R=pixels[k],G=pixels[k+1],B=pixels[k+2],light=.2126*R+.7152*G+.0722*B;
        if(d<8){peak=Math.max(peak,light);inner+=light;ni++;}
        if(d>13&&d<20){outer+=light;no++;}
        if(d<16&&R>90&&R>G*1.45&&B>G*1.15)marker++;
      }
      const background=outer/no;
      image.classList.toggle('object-hover',marker>=3||(peak>85&&peak-background>55&&inner/ni>background+2));
    }catch{clear();}
  }
  return {update,clear};
}
