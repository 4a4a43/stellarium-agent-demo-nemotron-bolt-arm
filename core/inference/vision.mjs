import { visionSchema, assertVisionResult, VISUAL_CLASSES, VISION_LIMITATION } from '../galaxy/contracts.mjs';
import { sha256 } from '../galaxy/images.mjs';

export const VISION_MODEL='qwen3-vl:4b-instruct';
export const VISION_PROMPT=`Inspect only the supplied pixels. This is a processed astronomical display image, possibly a blank control. Describe visible shape, texture and distribution, without identifying objects or inferring physical properties. Choose visualClass from exactly: ${VISUAL_CLASSES.join('; ')}. Return at most three short visible features with tight bounding rectangles in integer [left, top, right, bottom] coordinates on a 0–1000 grid, where [0,0] is the top left and [1000,1000] the bottom right. Example box: [100,100,800,800]. For a uniform or unusable image choose uncertain and features []. Do not name objects, telescopes, elements or physical quantities. Describe color as display color only. Set limitations exactly to: ${VISION_LIMITATION} Output JSON with exactly visualClass, features (each has description and box), limitations. For every usable image you MUST supply two or three visible features with integer 0–1000 boxes. Do not return an empty features list unless visualClass is uncertain. Keep reasoning brief. /no_think`;
export function visionClient({fetchImpl=fetch}={}){
  return async ({bytes,signal})=>{
    if(!Buffer.isBuffer(bytes)||bytes.length>2_000_000)throw Error('Vision input must be bounded local JPEG bytes.');
    const response=await fetchImpl('http://127.0.0.1:11434/api/chat',{method:'POST',redirect:'error',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({model:VISION_MODEL,stream:false,think:false,messages:[{role:'user',content:VISION_PROMPT,images:[bytes.toString('base64')]}],format:visionSchema,options:{temperature:0,num_ctx:4096,num_predict:650}})});
    if(!response.ok)throw Error(`Local vision returned HTTP ${response.status}. Verify ${VISION_MODEL} is installed; no remote fallback is available.`);
    const reply=await response.json();
    let result;try{result=JSON.parse(reply.message?.content);}catch{throw Error('Local vision returned invalid JSON.');}
    if(!Array.isArray(result?.features))throw Error('Local vision returned invalid features.');
    // Qwen localization uses the fixed 0–1000 coordinate grid. Convert explicitly,
    // never guess a coordinate scale from the values returned by the model.
    for(const f of result.features){
      if(!Array.isArray(f?.box)||f.box.length!==4||f.box.some(v=>!Number.isInteger(v)||v<0||v>1000))throw Error('Vision region is outside its 0–1000 coordinate grid.');
      f.box=f.box.map(v=>v/1000);
    }
    assertVisionResult(result);
    return {result,provenance:{model:VISION_MODEL,inputSha256:sha256(bytes),inputBytes:bytes.length},metrics:{promptTokens:reply.prompt_eval_count||0,outputTokens:reply.eval_count||0,inferenceNs:reply.eval_duration||0}};
  };
}
