
import test from 'node:test';
import assert from 'node:assert/strict';
import { OFDM_AMPLITUDES, projectCarrier, normalizedSinc } from '../src/lib/ofdm.ts';
test('real cosine projection recovers each amplitude from the actual sum',()=>{
  for(const a of [OFDM_AMPLITUDES,[0,-1,.3],[.2,.3,.9]]){
    a.forEach((value,i)=>assert.ok(Math.abs(projectCarrier(a,i+1)-value)<1e-12));
    assert.ok(Math.abs(projectCarrier(a,4))<1e-12);
  }
});
test('orthogonal carrier spectra have zeros at other integer bins',()=>{
  assert.equal(normalizedSinc(0),1);
  for(const n of [-4,-3,-2,-1,1,2,3,4])assert.ok(Math.abs(normalizedSinc(n))<1e-12);
});
