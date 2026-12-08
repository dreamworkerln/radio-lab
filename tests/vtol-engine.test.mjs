import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SimulationClock } from '../src/vtol/simulation/SimulationClock.ts';
import { VerticalPlant } from '../src/vtol/simulation/physics/VerticalPlant.ts';
import { SimulationEngine } from '../src/vtol/simulation/SimulationEngine.ts';

const config = {
    clock: { dt: 0.125 },
    plant: { mass: 2, gravity: 8, drag: 0, radius: 1, groundY: 3 },
};

test('clock: pause, fixed step, time scale and reset', () => {
    const clock = new SimulationClock(config.clock);
    clock.advance();
    assert.equal(clock.getState().time, 0);
    clock.setPaused(false);
    clock.setTimeScale(5);
    for (let i = 0; i < 8; i++) clock.advance();
    assert.deepEqual(clock.getState(), {
        time: 1, dt: 0.125, tick: 8, paused: false, timeScale: 5,
    });
    clock.reset();
    assert.equal(clock.getState().time, 0);
    assert.equal(clock.getState().timeScale, 5);
    assert.equal(clock.getState().paused, true);
    assert.throws(() => clock.setTimeScale(3), RangeError);
    assert.throws(() => new SimulationClock({ dt: 0 }), RangeError);
});

test('plant: support, vertical motion and inelastic contact', () => {
    const plant = new VerticalPlant(config.plant);
    plant.update(0.125, 0);
    assert.deepEqual(plant.getState(), { centerY: 4, velocity: 0, supported: true });
    plant.update(0.125, 32);
    assert.deepEqual(plant.getState(), { centerY: 4.125, velocity: 1, supported: false });
    for (let i = 0; i < 8; i++) plant.update(0.125, 0);
    assert.deepEqual(plant.getState(), { centerY: 4, velocity: 0, supported: true });
});

test('plant: quadratic resistance opposes motion', () => {
    const plant = new VerticalPlant({ ...config.plant, drag: 2 });
    plant.update(0.125, 32);
    plant.update(0.125, 32);
    assert.equal(plant.getState().velocity, 1.875);
    assert.throws(() => plant.update(NaN, 0), RangeError);
});

test('engine: synchronized measurement, pause, independent instances and reset', () => {
    const engine = new SimulationEngine(config);
    const other = new SimulationEngine(config);
    assert.equal(engine.getState().distances, null);
    engine.setForce(32);
    engine.update(0.125);
    assert.equal(engine.getState().clock.tick, 0);
    engine.setPaused(false);
    engine.update(0.125);
    const snapshot = engine.getState();
    assert.equal(snapshot.clock.time, 0.125);
    assert.deepEqual(snapshot.distances, [0.125]);
    assert.equal(other.getState().clock.tick, 0);
    engine.setTimeScale(10);
    engine.update(0.125);
    assert.equal(engine.getState().clock.time, 0.25);
    assert.deepEqual(snapshot.distances, [0.125]);
    assert.throws(() => engine.update(0.25), RangeError);
    engine.setPaused(true);
    engine.update(0.125);
    assert.equal(engine.getState().clock.tick, 2);
    engine.reset();
    assert.equal(engine.getState().distances, null);
    assert.equal(engine.getState().plant.centerY, 4);
    assert.equal(engine.getState().force, 0);
    assert.equal(engine.getState().clock.time, 0);
    assert.equal(engine.getState().clock.timeScale, 10);
});


test('engine: level-defined initial state and reset', () => {
    const engine = new SimulationEngine({ ...config, initial: { centerHeight: 5, velocity: -1 }, lidar: {kind:'single-beam'} });
    assert.deepEqual(engine.getState().plant, { centerY: 8, velocity: -1, supported: false });
    assert.equal(engine.getState().distances, null);
    engine.setPaused(false); engine.update(0.125);
    assert.notEqual(engine.getState().plant.centerY, 8);
    engine.reset();
    assert.deepEqual(engine.getState().plant, { centerY: 8, velocity: -1, supported: false });
    assert.throws(() => new VerticalPlant(config.plant,{centerHeight:0,velocity:0}), RangeError);
});
