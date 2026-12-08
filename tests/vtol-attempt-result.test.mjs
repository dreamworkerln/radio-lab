import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAttempt, impactExceeded, stepAcceleration } from '../src/vtol/application/AttemptResult.ts';
test('contact throughout the step can exceed the game threshold',()=>{
    const air={supported:false}, ground={supported:true};
    assert.equal(stepAcceleration(-1,0,0.01),100);
    assert.equal(impactExceeded(air,ground,100,100),true);
    assert.equal(impactExceeded(air,ground,99.9,100),false);
    assert.equal(impactExceeded(ground,ground,100,100),true);
    assert.equal(impactExceeded(ground,air,100,100),true);
    assert.equal(impactExceeded(air,air,100,100),false);
});


test('damage has priority over victory and deadline throughout the delay',()=>{
    assert.equal(evaluateAttempt(null,100,true,30,30),'won');
    assert.equal(evaluateAttempt(null,100,false,30,30),'timeout');
    assert.equal(evaluateAttempt(30,100,true,30,30),null);
    assert.equal(evaluateAttempt(30,100,true,129,30),null);
    assert.equal(evaluateAttempt(30,100,true,130,30),'crashed');
});
