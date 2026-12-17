import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFrameCapture,completeJpeg} from '../core/stellarium-agent/frames.mjs';
const jpeg=()=>{const b=Buffer.alloc(120);b[0]=255;b[1]=216;b[118]=255;b[119]=217;return b;};
test('native preview rejects truncated or oversized JPEG files',()=>{
  assert.ok(completeJpeg(jpeg()));assert.equal(completeJpeg(jpeg().subarray(0,119)),false);assert.equal(completeJpeg(Buffer.alloc(8_000_001)),false);
});
test('concurrent frame consumers share capture and wait through an incomplete write',async()=>{
  let captures=0,stamp=1,reads=0;
  const frame=createFrameCapture({path:'fixed',capture:async()=>{captures++;stamp=2;},metadata:async()=>({mtimeMs:stamp,size:120}),read:async()=>++reads===1?jpeg().subarray(0,80):jpeg()});
  const [a,b]=await Promise.all([frame(),frame()]);assert.equal(captures,1);assert.ok(reads>=2);assert.strictEqual(a,b);assert.ok(completeJpeg(a.bytes));
});
test('an acknowledged screenshot with no fresh file fails rather than showing an old live frame',async()=>{
  const frame=createFrameCapture({path:'fixed',timeout:20,capture:async()=>{},metadata:async()=>({mtimeMs:1,size:120}),read:async()=>jpeg()});
  await assert.rejects(frame,/fresh native frame/);
});
