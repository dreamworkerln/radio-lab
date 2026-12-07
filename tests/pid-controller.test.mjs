import test from 'node:test';
import assert from 'node:assert/strict';
import { PidController } from '../src/lib/PidController.ts';

test('parallel PID components and first-sample derivative', () => {
    const pid = new PidController({ kp: 2, ki: 3, kd: 4 });
    assert.equal(pid.getState(), null);
    const first = pid.update(0.5, 2);
    assert.deepEqual(first, { error: 2, integral: 1, derivative: 0, p: 4, i: 3, d: 0, output: 7 });
    assert.deepEqual(pid.update(0.5, 1), { error: 1, integral: 1.5, derivative: -2, p: 2, i: 4.5, d: -8, output: -1.5 });
    assert.equal(first.output, 7);
    assert.ok(Object.isFrozen(first));
});

test('gain edits preserve accumulated state; reset preserves gains', () => {
    const pid = new PidController({ kp: 0, ki: 1, kd: 0 });
    pid.update(1, 2);
    pid.setGains({ kp: 1, ki: 2, kd: 0 });
    assert.equal(pid.update(1, 1).output, 7);
    pid.reset();
    assert.equal(pid.getState(), null);
    assert.deepEqual(pid.getGains(), { kp: 1, ki: 2, kd: 0 });
    assert.equal(pid.update(1, 1).output, 3);
});

test('invalid input does not mutate controller state', () => {
    const pid = new PidController({ kp: 1, ki: 0, kd: 0 });
    const previous = pid.update(1, 1);
    assert.throws(() => pid.update(0, 1), RangeError);
    assert.throws(() => pid.update(1, NaN), RangeError);
    assert.throws(() => pid.setGains({ kp: -1, ki: 0, kd: 0 }), RangeError);
    assert.equal(pid.getState(), previous);
    assert.equal(pid.getGains().kp, 1);
});

test('independent instances and defensive configuration copy', () => {
    const gains = { kp: 1, ki: 1, kd: 0 };
    const a = new PidController(gains);
    const b = new PidController(gains);
    gains.kp = 10;
    a.update(1, 2);
    assert.equal(b.getState(), null);
    assert.equal(b.update(1, 1).output, 2);
});
