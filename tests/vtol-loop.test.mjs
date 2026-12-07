import test from 'node:test';
import assert from 'node:assert/strict';
import { SimulationLoop } from '../src/vtol/application/SimulationLoop.ts';
import { AnimationFrameDriver } from '../src/vtol/application/AnimationFrameDriver.ts';

function fixture(config) {
    let tick = 0, paused = false, timeScale = 1;
    const dt = 0.01;
    const engine = {
        getState: () => ({ clock: { dt, paused, timeScale }, tick }),
        update: step => { assert.equal(step, dt); tick++; },
        setPaused: value => { paused = value; },
        setTimeScale: value => { timeScale = value; },
        reset: () => { tick = 0; paused = true; },
    };
    const rendered = [];
    const loop = new SimulationLoop(engine, (state, seconds) => rendered.push({ state, seconds }), config);
    return { engine, loop, rendered };
}

test('fixed steps, fractional remainder and one render per frame', () => {
    const { loop, rendered } = fixture();
    assert.equal(loop.frame(0.016).steps, 1);
    assert.equal(loop.frame(0.014).steps, 2);
    assert.equal(loop.frame(0).steps, 0);
    assert.deepEqual(rendered.map(x => x.state.tick), [1, 3, 3]);
});

test('pause renders, resume and time scale preserve fixed dt', () => {
    const { loop, rendered } = fixture();
    loop.frame(0.005);
    loop.setPaused(true);
    assert.equal(loop.frame(0.2).steps, 0);
    loop.setTimeScale(2);
    loop.setPaused(false);
    assert.equal(loop.frame(0.0125).steps, 3);
    assert.equal(rendered.length, 3);
    loop.reset();
    assert.equal(loop.frame(0.1).remainderSeconds, 0);
    assert.equal(rendered.at(-1).state.tick, 0);
    assert.equal(rendered.at(-1).state.clock.timeScale, 2);
});

test('long intervals and step budget explicitly report discarded model time', () => {
    const { loop } = fixture({ maxFrameSeconds: 0.1, maxStepsPerFrame: 3 });
    const stats = loop.frame(1);
    assert.equal(stats.steps, 3);
    assert.ok(Math.abs(stats.discardedModelSeconds - 0.97) < 1e-10);
    assert.ok(stats.remainderSeconds < 1e-10);
    assert.equal(loop.frame(0.01).steps, 1);
    assert.throws(() => loop.frame(-1), RangeError);
});

test('model can pause during a step without further updates', () => {
    const { loop, engine } = fixture();
    const update = engine.update;
    engine.update = dt => { update(dt); engine.setPaused(true); };
    const stats = loop.frame(0.05);
    assert.equal(stats.steps, 1);
    assert.equal(stats.remainderSeconds, 0);
});

test('animation driver starts once, converts ms, cancels and restarts cleanly', () => {
    let next = 0;
    const pending = new Map();
    const scheduler = {
        request: callback => { pending.set(++next, callback); return next; },
        cancel: id => pending.delete(id),
    };
    const fire = ms => {
        const [id, callback] = pending.entries().next().value;
        pending.delete(id);
        callback(ms);
    };
    const frames = [];
    const driver = new AnimationFrameDriver(dt => frames.push(dt), scheduler);
    driver.start(); driver.start();
    assert.equal(pending.size, 1);
    fire(100); fire(116);
    driver.stop();
    assert.equal(pending.size, 0);
    driver.start(); fire(10000); driver.stop();
    assert.deepEqual(frames, [0, 0.016, 0]);
});

test('animation driver stops if rendering throws', () => {
    let callback;
    let requests = 0;
    const driver = new AnimationFrameDriver(() => { throw new Error('render'); }, {
        request: fn => { callback = fn; return ++requests; }, cancel: () => {},
    });
    driver.start();
    assert.throws(() => callback(0), /render/);
    assert.equal(requests, 1);
    driver.start();
    assert.equal(requests, 2);
    driver.stop();
});
