import test from 'node:test';
import assert from 'node:assert/strict';
import { Actuator, OutputScaler, SaturationLimiter } from '../src/lib/Actuator.ts';

test('scaling preserves sign and permits an unbounded request; limiter alone clips', () => {
    const scaler = new OutputScaler(20);
    const limiter = new SaturationLimiter();
    const actuator = new Actuator(20);
    for (const [request, raw, command, force, saturated] of [[-30,-150,-100,-20,true],[-20,-100,-100,-20,false],[-10,-50,-50,-10,false],[0,0,0,0,false],[10,50,50,10,false],[20,100,100,20,false],[30,150,100,20,true]]) {
        assert.equal(scaler.toPercent(request), raw);
        assert.deepEqual(limiter.limit(raw), { command, saturated });
        assert.equal(actuator.output(command), force);
    }
});
test('invalid nominal values and nonfinite signals are rejected', () => {
    for (const n of [0,-1,Infinity,NaN]) {
        assert.throws(() => new OutputScaler(n), RangeError);
        assert.throws(() => new Actuator(n), RangeError);
    }
    for (const n of [NaN,Infinity,-Infinity]) {
        assert.throws(() => new OutputScaler(20).toPercent(n), RangeError);
        assert.throws(() => new SaturationLimiter().limit(n), RangeError);
        assert.throws(() => new Actuator(20).output(n), RangeError);
    }
    assert.throws(() => new Actuator(20).output(101), RangeError);
    assert.throws(() => new Actuator(20).output(-101), RangeError);
});
