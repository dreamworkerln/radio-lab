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

test('plant: elastic contact settles at static deformation, permits lift-off', () => {
    const plant = new VerticalPlant(config.plant);
    const dt = 0.01;
    for (let i=0;i<200;i++) plant.update(dt,0);
    const resting = plant.getState();
    assert.ok(Math.abs(resting.centerY - (4-16/2000)) < 1e-8);
    assert.ok(Math.abs(resting.velocity) < 1e-8);
    assert.equal(resting.supported,true);
    for(let i=0;i<50;i++) plant.update(dt,32);
    assert.equal(plant.getState().supported,false);
    assert.ok(plant.getState().centerY>4);
    plant.reset();
    assert.deepEqual(plant.getState(),{centerY:4,velocity:0,supported:true});
});

test('plant: quadratic resistance opposes motion outside contact', () => {
    const plant = new VerticalPlant({...config.plant,drag:2},{centerHeight:5,velocity:1});
    plant.update(0.01,32);
    assert.ok(Math.abs(plant.getState().velocity-1.07)<1e-12);
    assert.throws(()=>plant.update(NaN,0),RangeError);
});

test('engine: synchronized measurement, pause, independent instances and reset', () => {
    const fixed = {...config,clock:{dt:0.01}};
    const engine = new SimulationEngine(fixed);
    const other = new SimulationEngine(fixed);
    assert.equal(engine.getState().distances,null);
    engine.setForce(32);
    engine.update(0.01);
    assert.equal(engine.getState().clock.tick,0);
    engine.setPaused(false);
    engine.update(0.01);
    const snapshot=engine.getState();
    assert.equal(snapshot.clock.time,0.01);
    assert.ok(Math.abs(snapshot.distances[0]-0.0008)<1e-12);
    assert.equal(other.getState().clock.tick,0);
    engine.setTimeScale(10);
    engine.update(0.01);
    assert.equal(engine.getState().clock.time,0.02);
    assert.ok(Math.abs(snapshot.distances[0]-0.0008)<1e-12);
    assert.throws(()=>engine.update(0.02),RangeError);
    engine.setPaused(true);
    engine.update(0.01);
    assert.equal(engine.getState().clock.tick,2);
    engine.reset();
    assert.equal(engine.getState().distances,null);
    assert.equal(engine.getState().plant.centerY,4);
    assert.equal(engine.getState().force,0);
    assert.equal(engine.getState().clock.time,0);
    assert.equal(engine.getState().clock.timeScale,10);
});

test('engine: level-defined initial state and reset', () => {
    const engine = new SimulationEngine({...config,clock:{dt:0.01},initial:{centerHeight:5,velocity:-1},lidar:{kind:'single-beam'}});
    assert.deepEqual(engine.getState().plant,{centerY:8,velocity:-1,supported:false});
    assert.equal(engine.getState().distances,null);
    engine.setPaused(false);engine.update(0.01);
    assert.notEqual(engine.getState().plant.centerY,8);
    engine.reset();
    assert.deepEqual(engine.getState().plant,{centerY:8,velocity:-1,supported:false});
    assert.throws(()=>new VerticalPlant(config.plant,{centerHeight:0,velocity:0}),RangeError);
});
