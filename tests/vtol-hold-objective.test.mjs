import test from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_HOLD, observeHold } from '../src/vtol/application/HoldObjective.ts';
const rules = {tolerance:0.5,holdTicks:500};
test('hold is measured in consecutive model ticks, with inclusive boundaries',()=>{
    let p=observeHold(EMPTY_HOLD,10,9.5,10,rules);
    assert.deepEqual(p,{enteredTick:10,heldTicks:0,passed:false});
    for(let i=11;i<510;i++)p=observeHold(p,i,10.5,10,rules);
    assert.equal(p.heldTicks,499);
    assert.equal(p.passed,false);
    p=observeHold(p,510,10,10,rules);
    assert.equal(p.passed,true);
    assert.equal(p.heldTicks,500);
});
test('leaving tolerance resets the observation timer; a new entry begins from zero',()=>{
    let p=observeHold(EMPTY_HOLD,1,10,10,rules);
    p=observeHold(p,2,10.1,10,rules);
    assert.equal(p.heldTicks,1);
    p=observeHold(p,3,10.51,10,rules);
    assert.deepEqual(p,EMPTY_HOLD);
    p=observeHold(p,4,10,10,rules);
    assert.deepEqual(p,{enteredTick:4,heldTicks:0,passed:false});
    assert.throws(()=>observeHold(p,5,NaN,10,rules),RangeError);
});