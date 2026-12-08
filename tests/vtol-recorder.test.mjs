import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightRecorder } from '../src/vtol/recorder/FlightRecorder.ts';
import { HoveringDemo, DEMO_CONFIG, DEMO_DURATION_SECONDS } from '../src/vtol/application/HoveringDemo.ts';

const sample = tick => ({ clock: { tick, time: tick / 10 }, value: [tick] });

test('recorder captures immutable independent copies and ordered same-tick events', () => {
    const recorder = new FlightRecorder();
    const first = sample(0);
    const meta = { label: 'a' };
    const id = recorder.start(first, meta);
    first.value[0] = 9; meta.label = 'b';
    recorder.append(sample(1));
    const detail = { gain: 2 };
    recorder.event('settings', detail); detail.gain = 7;
    recorder.event('pause'); recorder.event('resume');
    recorder.append(sample(2)); recorder.finish('completed');
    const record = recorder.read(id);
    assert.deepEqual(record.samples.map(s => s.value[0]), [0, 1, 2]);
    assert.equal(record.metadata.label, 'a');
    assert.deepEqual(record.events.map(e => [e.tick, e.kind]), [[0, 'start'], [1, 'settings'], [1, 'pause'], [1, 'resume'], [2, 'finish']]);
    assert.equal(record.events[1].detail.gain, 2);
    record.samples[0].value[0] = 99;
    assert.equal(recorder.read(id).samples[0].value[0], 0);
    assert.equal(record.summary.duration, 0.2);
});

test('capacity is explicit; records are not silently replaced', () => {
    const recorder = new FlightRecorder(3, 1);
    const id = recorder.start(sample(0), {});
    assert.equal(recorder.delete(id), false);
    assert.throws(() => recorder.append(sample(2)), RangeError);
    recorder.append(sample(1)); recorder.append(sample(2));
    assert.equal(recorder.activeId, null);
    assert.equal(recorder.list()[0].reason, 'sample-limit');
    assert.equal(recorder.start(sample(0), {}), null);
    assert.equal(recorder.rename(id, '  Test  '), true);
    assert.equal(recorder.list()[0].name, 'Test');
    assert.equal(recorder.delete(id), true);
    assert.notEqual(recorder.start(sample(0), {}), id);
});

test('demo records every model step, no pause samples, and preserves only the latest run', () => {
    const demo = new HoveringDemo();
    const dt = DEMO_CONFIG.clock.dt;
    demo.setPaused(false);
    demo.update(dt); demo.update(dt);
    demo.setPaused(true);
    demo.setGains({ kp: 1, ki: 0, kd: 0 });
    demo.setTimeScale(2);
    demo.update(dt);
    assert.equal(demo.recorder.list()[0].samples, 3);
    demo.setPaused(false); demo.update(dt);
    demo.reset();
    const first = demo.recorder.read(1);
    assert.equal(first.summary.reason, 'reset');
    assert.deepEqual(first.samples.map(s => s.clock.tick), [0, 1, 2, 3]);
    assert.deepEqual(first.events.map(e => e.kind), ['start', 'pause', 'settings', 'settings', 'resume', 'finish']);
    assert.equal(first.metadata.initialGains.kp, 0);
    assert.equal(first.samples[3].pid.gains.kp, 1);
    demo.setPaused(false);
    for (let i = 0; i < Math.round(DEMO_DURATION_SECONDS / dt); i++) demo.update(dt);
    assert.equal(demo.recorder.list().length, 1);
    assert.equal(demo.recorder.read(2).summary.reason, 'completed');
    assert.equal(demo.recorder.read(2).summary.samples, 2001);
    assert.equal(demo.recorder.read(2).samples.at(-1).finished, true);
    assert.equal(demo.recorder.read(1), null);
});

test('manual stop freezes the state and preserves the last completed recording until next start', () => {
    const demo = new HoveringDemo();
    const dt = DEMO_CONFIG.clock.dt;
    demo.stop();
    assert.equal(demo.finished, false);
    demo.setPaused(false);
    demo.update(dt);
    demo.setPaused(true);
    demo.stop();
    assert.equal(demo.finished, true);
    assert.equal(demo.getState().clock.paused, true);
    assert.equal(demo.recorder.list()[0].reason, 'stopped');
    demo.setPaused(false);
    demo.update(dt);
    assert.equal(demo.getState().clock.tick, 1);
    demo.reset();
    assert.equal(demo.recorder.list()[0].samples, 2);
    assert.equal(demo.finished, false);
    demo.setPaused(false);
    assert.equal(demo.recorder.list().length, 1);
    assert.equal(demo.recorder.list()[0].samples, 1);
});

test('delta reader returns only new independent samples and events', () => {
    const recorder = new FlightRecorder();
    const id = recorder.start(sample(0), {});
    const first = recorder.readDelta(id, 0, 0);
    recorder.append(sample(1)); recorder.event('pause');
    const next = recorder.readDelta(id, first.samples.length, first.events.length);
    assert.equal(next.summary.samples, 2);
    assert.equal(next.samples.length, 1);
    assert.equal(next.events.length, 1);
    next.samples[0].value[0] = 50;
    assert.equal(recorder.read(id).samples[1].value[0], 1);
    assert.throws(() => recorder.readDelta(id, 3, 0), RangeError);
});
