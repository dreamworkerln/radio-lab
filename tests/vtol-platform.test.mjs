import test from 'node:test';
import assert from 'node:assert/strict';
import { medalForVictory } from '../src/vtol/levels/Medals.ts';
import { PLATFORM_LEVEL } from '../src/vtol/levels/PlatformLevel.ts';
import { HOVERING_LEVEL } from '../src/vtol/levels/HoveringLevel.ts';
import { LANDING_LEVEL } from '../src/vtol/levels/LandingLevel.ts';
import { HoverSimulator, objectiveRules } from '../src/vtol/application/HoverSimulator.ts';
import { EMPTY_HOLD, observeHold } from '../src/vtol/application/HoldObjective.ts';
import { buildTelemetryPlots } from '../src/vtol/recorder/Telemetry.ts';
import { encodeRecord, decodeRecord, encodeCsv } from '../src/vtol/recorder/RecordFormat.ts';

test('active axes define state and independent regulator instances', () => {
    for (const level of [HOVERING_LEVEL, LANDING_LEVEL]) {
        const demo = new HoverSimulator(level);
        assert.equal(demo.getHorGains(), null);
        assert.equal('horizontal' in demo.getState(), false);
        assert.equal('horPid' in demo.getState(), false);
    }
    const demo = new HoverSimulator(PLATFORM_LEVEL, {kp:10,ki:0,kd:0}, {kp:10,ki:0,kd:0});
    assert.deepEqual(demo.getState().horizontal, {centerX:-20,velocity:0,force:0});
    demo.setPaused(false); demo.update(.01);
    const s = demo.getState();
    assert.equal(s.force,-15); assert.equal(s.horizontal.force,15);
    assert.equal(s.horPid.measured,-20); assert.equal(s.horPid.state.error,20);
    assert.equal(s.horPid.state.derivative,0);
    assert.ok(s.horizontal.centerX>-20 && s.plant.centerY<10);
    demo.setPaused(true); demo.setHorGains({kp:1,ki:0,kd:2});
    demo.reset();
    assert.deepEqual(demo.getState().horizontal,{centerX:-20,velocity:0,force:0});
    assert.equal(demo.getState().horPid,null);
    assert.deepEqual(demo.getHorGains(),{kp:1,ki:0,kd:2});
    assert.equal(demo.getGains().kp,10);
});
test('both inclusive bands are required for a single continuous hold', () => {
    const rules=objectiveRules(PLATFORM_LEVEL,.01);
    const enter=observeHold(EMPTY_HOLD,12,.4,.5,rules,-1.5);
    assert.equal(enter.enteredTick,12);
    assert.deepEqual(observeHold(enter,511,.5,.5,rules,1.501),EMPTY_HOLD);
    assert.deepEqual(observeHold(enter,511,.601,.5,rules,0),EMPTY_HOLD);
    assert.equal(observeHold(enter,512,.6,.5,rules,1.5).passed,true);
});
test('V8 round trips both axes, including passive crash, and rejects corrupt horizontal data', () => {
    const demo = new HoverSimulator(PLATFORM_LEVEL);
    demo.setPaused(false); demo.update(.01); demo.setHorGains({kp:1,ki:0,kd:0}); demo.update(.01);
    demo.stop();
    const record = demo.recorder.read(1);
    const json=encodeRecord(record);
    assert.deepEqual(decodeRecord(json),JSON.parse(JSON.stringify(record)));
    assert.deepEqual(record.metadata.axes,['vert','hor']);
    assert.deepEqual(record.metadata.config.plant.friction,{staticCoefficient:2.5,kineticCoefficient:2});
    const historical=JSON.parse(json);delete historical.record.metadata.config.plant.friction;
    assert.equal(decodeRecord(JSON.stringify(historical)).metadata.config.plant.friction,undefined);
    const csv=encodeCsv(record).trimEnd().split('\r\n').map(s=>s.split(','));
    assert.equal(csv[0].length,csv[2].length);
    assert.equal(csv[2][csv[0].indexOf('pid_measured_x_m')],'-20');
    for(const corrupt of [
        r=>{r.samples[1].horAcceleration=2;},
        r=>{r.samples[1].horPid.measured=99;},
        r=>{r.samples[1].horizontal.force=99;},
        r=>{r.metadata.axes=['vert'];},
        r=>{r.metadata.config.plant.friction.kineticCoefficient=3;}
    ]) {
        const bad=JSON.parse(json);corrupt(bad.record);
        assert.throws(()=>decodeRecord(JSON.stringify(bad)),RangeError);
    }
    const crash = new HoverSimulator(PLATFORM_LEVEL);
    crash.setPaused(false);
    for(let i=0;i<3100&&!crash.finished;i++)crash.update(.01);
    const saved=decodeRecord(encodeRecord(crash.recorder.read(1)));
    assert.equal(saved.summary.reason,'crashed');
    const event=saved.events.find(e=>e.kind==='crash');
    assert.ok(event.detail.impactAcceleration>=600);
    assert.equal(saved.samples.at(-1).clock.tick,event.tick+100);
    assert.equal(saved.samples[event.tick+1].horizontal.force,0);
    assert.equal(saved.samples[event.tick+1].horPid,null);
});


test('constant two-axis coefficients can complete Platform with ground friction', () => {
    const demo=new HoverSimulator(PLATFORM_LEVEL,{kp:10,ki:0,kd:8},{kp:10,ki:0,kd:2});
    demo.setPaused(false);
    for(let i=0;i<3000&&!demo.finished;i++)demo.update(.01);
    const state=demo.getState();
    assert.equal(state.outcome,'won');
    assert.ok(state.clock.time<=PLATFORM_LEVEL.medals.goldSeconds);
    assert.equal(state.objective.heldTicks,500);
    assert.ok(state.horizontal.centerX>=-1.5 && state.horizontal.centerX<=1.5);
    assert.ok(state.plant.centerY>=.4 && state.plant.centerY<=.6);
    assert.equal(decodeRecord(encodeRecord(demo.recorder.read(1))).summary.reason,'won');
});


test('telemetry graphs are created for active axes only and use actual recorded X', () => {
    const demo=new HoverSimulator(PLATFORM_LEVEL);
    demo.setPaused(false);demo.update(.01);demo.stop();
    const record=demo.recorder.read(1);
    const plots=buildTelemetryPlots(record.samples,demo.config.plant,true);
    assert.equal(plots.length,15);
    assert.equal(new Set(plots.map(p=>p.id)).size,15);
    assert.equal(plots.at(-1).id,'acceleration-magnitude');
    assert.deepEqual(plots.at(-1).data,[[0,.01],[0,Math.hypot(record.samples[1].horAcceleration,record.samples[1].acceleration)]]);
    const example={...record.samples[1],acceleration:550,horAcceleration:300};
    assert.deepEqual(buildTelemetryPlots([example],demo.config.plant,true).at(-1).data,[[.01],[Math.hypot(300,550)]]);
    assert.deepEqual(plots.find(p=>p.id==='hor-distance').data,[[0,.01],[-20,-20],[0,0]]);
    assert.equal(buildTelemetryPlots([],demo.config.plant).length,7);
});


test('Platform medals use inclusive 8/13-second thresholds and 30-second deadline', () => {
    assert.deepEqual(PLATFORM_LEVEL.medals, {goldSeconds:8,silverSeconds:13});
    assert.equal(PLATFORM_LEVEL.durationSeconds,30);
    for (const [seconds, medal] of [[8,'gold'],[8.01,'silver'],[13,'silver'],[13.01,'bronze'],[30,'bronze']]) {
        assert.equal(medalForVictory(seconds, PLATFORM_LEVEL.medals), medal);
    }
});
