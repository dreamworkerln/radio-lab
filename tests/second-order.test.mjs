import test from 'node:test';
import assert from 'node:assert/strict';
import {secondOrderStep,secondOrderMetrics} from '../src/lib/secondOrder.ts';
const close=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol);
test('canonical responses start at zero and stable cases converge',()=>{for(const z of [0,.15,.5,1,2])close(secondOrderStep(0,z,1),0);for(const z of [.1,.5,1,2])close(secondOrderStep(100,z,1),1,.001);});
test('critical response and undamped oscillations',()=>{close(secondOrderStep(1,1,1),1-2/Math.E);close(secondOrderStep(Math.PI,0,1),2);assert.equal(secondOrderMetrics(0,1).settle,null);});
test('overshoot and time scaling',()=>{const z=.5,peak=Math.PI/Math.sqrt(1-z*z);close(100*(secondOrderStep(peak,z,1)-1),secondOrderMetrics(z,1).overshoot);const a=secondOrderMetrics(z,1),b=secondOrderMetrics(z,2);close(a.rise,2*b.rise);close(a.settle,2*b.settle);assert.equal(secondOrderMetrics(1,1).overshoot,0);});
