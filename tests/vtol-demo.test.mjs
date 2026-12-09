import test from 'node:test';
import assert from 'node:assert/strict';
import { HoveringDemo, DEMO_CONFIG, DEMO_DURATION_SECONDS, DEMO_TARGET } from '../src/vtol/application/HoveringDemo.ts';

const dt = DEMO_CONFIG.clock.dt;

test('zero gains leave the stationary object on its support; model time is bounded', () => {
    const demo = new HoveringDemo();
    assert.equal(demo.getState().target, 10);
    assert.deepEqual(demo.getGains(), { kp: 0, ki: 0, kd: 0 });
    assert.equal(demo.getState().distances, null);
    assert.equal(demo.getState().pid, null);
    demo.update(dt);
    assert.equal(demo.getState().clock.tick, 0);
    demo.setPaused(false);
    for (let i = 0; i < Math.round(DEMO_DURATION_SECONDS / dt); i++) demo.update(dt);
    const state = demo.getState();
    assert.equal(state.clock.time, DEMO_DURATION_SECONDS);
    assert.equal(state.clock.paused, true);
    assert.equal(state.plant.supported, true);
    assert.equal(state.force, 0);
    assert.equal(state.finished, true);
    assert.equal(state.outcome,'timeout');
    assert.ok(Math.abs(state.acceleration)<1e-8);
    assert.ok(Math.abs(state.plant.centerY-0.495)<1e-8);
    assert.equal(state.clock.time,30);
    assert.deepEqual(state.objective,{enteredTick:null,heldTicks:0,passed:false});
    demo.setPaused(false);
    demo.update(dt);
    assert.equal(demo.getState().clock.tick, state.clock.tick);
});

test('PID samples correspond to the start of the fixed model step', () => {
    const demo = new HoveringDemo({ kp: 1.2, ki: 0, kd: 0 });
    demo.setPaused(false);
    demo.update(dt);
    const first = demo.getState();
    assert.equal(first.pid.time, 0);
    assert.equal(first.pid.measured, DEMO_CONFIG.plant.radius);
    assert.equal(first.pid.state.error, DEMO_TARGET - DEMO_CONFIG.plant.radius);
    assert.equal(first.pid.state.d, 0);
    assert.ok(Math.abs(first.force - first.pid.state.output) < 1e-12);
    assert.ok(first.distances[0] > 0);
    demo.update(dt);
    const second = demo.getState();
    assert.equal(second.pid.time, first.clock.time);
    assert.equal(second.pid.measured, first.plant.centerY - DEMO_CONFIG.plant.groundY);
    assert.equal(second.pid.state.error, DEMO_TARGET - second.pid.measured);
    assert.ok(Math.abs(second.force - second.pid.state.output) < 1e-12);
    assert.equal(first.pid.time, 0);
});

test('gain edits preserve controller history; pause and reset behave independently', () => {
    const demo = new HoveringDemo({ kp: 0, ki: 1, kd: 0 });
    demo.setPaused(false);
    demo.update(dt);
    const before = demo.getState();
    demo.setPaused(true);
    demo.setGains({ kp: 1, ki: 2, kd: 0 });
    demo.setTimeScale(2);
    demo.update(dt);
    assert.equal(demo.getState().pid, before.pid);
    assert.equal(demo.getState().clock.tick, 1);
    demo.setPaused(false);
    assert.throws(() => demo.update(dt * 2), RangeError);
    assert.equal(demo.getState().pid, before.pid);
    demo.update(dt);
    const after = demo.getState();
    assert.equal(after.pid.state.integral, before.pid.state.integral + (DEMO_TARGET - (before.plant.centerY - DEMO_CONFIG.plant.groundY)) * dt);
    assert.equal(after.pid.gains.ki, 2);
    assert.equal(after.clock.time, dt * 2);
    demo.reset();
    assert.equal(demo.getState().pid, null);
    assert.equal(demo.getState().objective.heldTicks,0);
    assert.equal(demo.getState().distances, null);
    assert.equal(demo.getState().clock.time, 0);
    assert.equal(demo.getState().clock.timeScale, 2);
    assert.deepEqual(demo.getGains(), { kp: 1, ki: 2, kd: 0 });
});

test('stationary educational stand records the bounded effect separately from the request', () => {
    const demo = new HoveringDemo({kp: 100, ki: 0, kd: 0});
    demo.setPaused(false);
    demo.update(dt);
    const sample = demo.getState();
    assert.equal(sample.pid.state.output, 100 * (DEMO_TARGET - DEMO_CONFIG.plant.radius));
    assert.equal(sample.pid.actuation.command, 100);
    assert.equal(sample.pid.actuation.saturated, true);
    assert.equal(sample.force, sample.pid.actuation.actualForce);
    assert.equal(sample.force, 1.5 * DEMO_CONFIG.plant.mass * DEMO_CONFIG.plant.gravity);
    demo.stop();
    const record = demo.recorder.read(demo.recorder.list()[0].id);
    assert.deepEqual(record.samples[1].pid.actuation, sample.pid.actuation);
});

test('crash is latched once and stops after exactly one second of passive physics', () => {
    const demo=new HoveringDemo({kp:0,ki:10,kd:0});
    demo.setPaused(false);
    for(let i=0;i<3100&&!demo.finished&&demo.getState().crashTick===null;i++)demo.update(dt);
    const impact=demo.getState();
    assert.notEqual(impact.crashTick,null);
    assert.equal(impact.crashTick,impact.clock.tick);
    assert.ok(Math.abs(impact.acceleration)>=600);
    assert.equal(impact.finished,false);
    assert.equal(impact.outcome,null);
    demo.setPaused(true);
    demo.update(dt);
    assert.equal(demo.getState().clock.tick,impact.clock.tick);
    demo.setTimeScale(10);
    demo.setPaused(false);
    for(let i=1;i<=100;i++){
        demo.update(dt);
        const state=demo.getState();
        assert.equal(state.crashTick,impact.crashTick);
        assert.equal(state.pid,null);
        assert.equal(state.force,0);
        assert.equal(state.objective.passed,false);
        assert.equal(state.finished,i===100);
    }
    const state=demo.getState();
    const record=demo.recorder.read(demo.recorder.list()[0].id);
    assert.equal(record.metadata.impactLimit,600);
    assert.equal(record.metadata.destructionEnabled,true);
    assert.equal(record.metadata.crashDelayTicks,100);
    const crashes=record.events.filter(event=>event.kind==='crash');
    assert.equal(crashes.length,1);
    assert.equal(crashes[0].tick,impact.clock.tick);
    assert.equal(crashes[0].detail.acceleration,impact.acceleration);
    assert.equal(state.clock.tick,impact.clock.tick+100);
    assert.equal(state.outcome,'crashed');
    assert.equal(state.clock.paused,true);
    assert.equal(record.summary.reason,'crashed');
    assert.deepEqual(record.samples.at(-1),state);
    demo.update(dt);
    assert.equal(demo.getState().clock.tick,state.clock.tick);
    demo.reset();
    assert.equal(demo.getState().crashTick,null);
    assert.equal(demo.getState().outcome,null);
    assert.equal(demo.getState().acceleration,0);
    assert.equal(demo.getGains().ki,10);
});

test('hold progress follows actual center height on every model step, not lidar clearance', () => {
    const demo = new HoveringDemo({kp:10,ki:0.3,kd:3.2});
    demo.setPaused(false);
    let entered = null;
    let observedEntry = false;
    for (let i=0;i<3000&&!demo.finished;i++) {
        demo.update(dt);
        const state = demo.getState();
        const height = state.plant.centerY - DEMO_CONFIG.plant.groundY;
        if (height >= 9.5 && height <= 10.5) {
            observedEntry = true;
            entered ??= state.clock.tick;
        } else entered = null;
        assert.equal(state.objective.enteredTick,entered);
        assert.equal(state.objective.heldTicks,entered === null ? 0 : Math.min(500,state.clock.tick-entered));
    }
    assert.ok(observedEntry);
});


test('generic simulator reads level parameters rather than the Hovering constants', async () => {
    const {HoverSimulator} = await import('../src/vtol/application/HoverSimulator.ts');
    const {HOVERING_LEVEL} = await import('../src/vtol/levels/HoveringLevel.ts');
    const level = {...HOVERING_LEVEL, environment:{groundY:2}, initial:{centerHeight:4,velocity:0}, target:4,
        scene:[], objective:{kind:'hold-height',tolerance:0.5,holdSeconds:0.1}};
    const demo = new HoverSimulator(level);
    assert.equal(demo.getState().plant.centerY,6);
    assert.equal(demo.getState().objective.enteredTick,0);
    demo.setPaused(false);demo.update(dt);
    assert.equal(demo.getState().pid.measured,4);
    assert.equal(demo.getState().target,4);
    demo.reset();assert.equal(demo.getState().plant.centerY,6);
});
