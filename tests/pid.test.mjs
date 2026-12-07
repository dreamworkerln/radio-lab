import test from 'node:test';
import assert from 'node:assert/strict';
import {simulatePid,PID_DEFAULT,PID_DT} from '../src/lib/pid.ts';
const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
test('P-only steady state follows spring equilibrium',()=>{const p=simulatePid({...PID_DEFAULT,kp:4,ki:0,kd:2});close(p.at(-1).y,.8,1e-5);});
test('PI/PID eliminates constant-load steady-state error with stable gains',()=>{const p=simulatePid({...PID_DEFAULT,disturbance:-.5});assert.ok(Math.abs(p.at(-1).error)<.01);});
test('PID components and numerical plant updates are consistent',()=>{const p=simulatePid(PID_DEFAULT);close(p[0].d,0);for(let n=1;n<p.length;n++){const a=p[n-1],b=p[n];close(b.u,b.p+b.i+b.d);close(b.d,PID_DEFAULT.kd*(b.error-a.error)/PID_DT);close(b.i,a.i+PID_DEFAULT.ki*b.error*PID_DT);close(b.v,a.v+PID_DT*(a.u+a.load-.8*a.v-a.y));close(b.y,a.y+PID_DT*b.v);}});
test('zero gains without load leave the object at rest',()=>{assert.ok(simulatePid({...PID_DEFAULT,kp:0,ki:0,kd:0}).every(p=>p.y===0&&p.u===0));});
