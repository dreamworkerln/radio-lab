import test from 'node:test';
import assert from 'node:assert/strict';
import { medalForVictory } from '../src/vtol/levels/Medals.ts';
import { TAKEOFF_LEVEL } from '../src/vtol/levels/TakeoffLevel.ts';
import { levelBand, containsTarget, targetDistance } from '../src/vtol/levels/LevelConfig.ts';
import { HoverSimulator, objectiveRules } from '../src/vtol/application/HoverSimulator.ts';
import { EMPTY_HOLD, observeHold } from '../src/vtol/application/HoldObjective.ts';
import { encodeRecord, decodeRecord } from '../src/vtol/recorder/RecordFormat.ts';

test('Takeoff starts on the surface, targets position (10,15) and holds a radial zone', () => {
    const demo=new HoverSimulator(TAKEOFF_LEVEL);
    const s=demo.getState();
    assert.equal(s.plant.supported,true);
    assert.equal(s.plant.centerY,.5);
    assert.equal(s.horizontal.centerX,0);
    assert.equal(s.targetX,10);
    assert.equal(s.target,15);
    assert.equal(targetDistance({x:0,y:.5},{x:10,y:15}),Math.hypot(10,14.5));
    const band=levelBand(TAKEOFF_LEVEL);
    assert.equal(band.circle.radius,1);
    assert.equal(containsTarget(band,16,10),true);
    assert.equal(containsTarget(band,15,11),true);
    assert.equal(containsTarget(band,16,11),false);
    const rules=objectiveRules(TAKEOFF_LEVEL,.01);
    const enter=observeHold(EMPTY_HOLD,1,15,15,rules,11);
    assert.equal(enter.enteredTick,1);
    assert.deepEqual(observeHold(enter,500,16,15,rules,11),EMPTY_HOLD);
    assert.equal(observeHold(enter,501,16,15,rules,10).passed,true);
});
test('Takeoff is winnable and V8 validates the circular goal', () => {
    const demo=new HoverSimulator(TAKEOFF_LEVEL,{kp:10,ki:0.03,kd:2},{kp:10,ki:0,kd:5});
    demo.setPaused(false);
    for(let i=0;i<3000&&!demo.finished;i++)demo.update(.01);
    assert.equal(demo.getState().outcome,'won');
    assert.ok(demo.getState().clock.time<=TAKEOFF_LEVEL.durationSeconds);
    const json=encodeRecord(demo.recorder.read(1));
    const record=decodeRecord(json);
    assert.equal(record.metadata.objective.kind,'hold-circle');
    assert.equal(record.metadata.scene[0].kind,'hold-circle');
    assert.deepEqual(record.metadata.medals, TAKEOFF_LEVEL.medals);
    assert.equal(record.summary.reason,'won');
    const invalid=JSON.parse(json);invalid.record.metadata.objective.kind='hold-position';
    assert.throws(()=>decodeRecord(JSON.stringify(invalid)),RangeError);
});


test('Takeoff uses strict gold and silver boundaries', () => {
    assert.deepEqual(TAKEOFF_LEVEL.medals, {goldSeconds:8.5,silverSeconds:10,exclusive:true});
    for (const [seconds, medal] of [[8.49,'gold'],[8.5,'silver'],[9.99,'silver'],[10,'bronze'],[30,'bronze']]) {
        assert.equal(medalForVictory(seconds, TAKEOFF_LEVEL.medals), medal);
    }
    assert.equal(TAKEOFF_LEVEL.durationSeconds,30);
});
