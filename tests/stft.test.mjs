import test from 'node:test';
import assert from 'node:assert/strict';
import {frameCount,makePlan,accumulateFrame,synthesize,FS} from '../src/spectra/stft-core.mjs';
test('STFT frame count uses only full windows',()=>{
  assert.equal(frameCount(10240,256,64),157);
  assert.equal(frameCount(100,256,64),0);
  assert.equal(frameCount(256,256,64),1);
});
test('complex tone has centered bin and Hann-normalized power',()=>{
  for(const N of [128,256,1024,4096]){
    const I=Float64Array.from({length:N},(_,i)=>.5*Math.cos(2*Math.PI*7*i/N));
    const Q=Float64Array.from({length:N},(_,i)=>.5*Math.sin(2*Math.PI*7*i/N));
    const out=new Float64Array(N);
    accumulateFrame(makePlan(N),I,Q,0,out,0);
    assert.ok(Math.abs(out[N/2+7]-.25)<1e-12);
    assert.ok(Math.abs(out[N/2+6]-.0625)<1e-12);
    assert.equal(out.indexOf(Math.max(...out)),N/2+7);
  }
});
test('max aggregation includes every computed frame',()=>{
  const N=128,I=new Float64Array(256),Q=new Float64Array(256),out=new Float64Array(N),plan=makePlan(N);
  for(let i=128;i<256;i++)I[i]=.5;
  accumulateFrame(plan,I,Q,0,out,0);accumulateFrame(plan,I,Q,128,out,0);
  assert.ok(Math.abs(out[N/2]-.25)<1e-12);
  accumulateFrame(plan,I,Q,0,out,0);assert.ok(Math.abs(out[N/2]-.25)<1e-12);
});
test('LoRa synthesis uses four symbol intervals and deterministic I/Q',()=>{
  const a=synthesize(7,125000),b=synthesize(7,125000);assert.equal(a.ts,0.001024);assert.equal(a.len,10240);assert.equal(a.fs,FS);assert.deepEqual(a.I,b.I);assert.deepEqual(a.Q,b.Q);
});
