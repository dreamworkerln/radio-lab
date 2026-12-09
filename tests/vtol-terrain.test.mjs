import { medalForVictory } from '../src/vtol/levels/Medals.ts';
import { TAKEOFF_LEVEL } from '../src/vtol/levels/TakeoffLevel.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { TerrainGeometry, validTerrain } from '../src/vtol/simulation/physics/TerrainGeometry.ts';
import { SHAFT_LEVEL } from '../src/vtol/levels/ShaftLevel.ts';
import { HoverSimulator } from '../src/vtol/application/HoverSimulator.ts';
import { encodeRecord, decodeRecord } from '../src/vtol/recorder/RecordFormat.ts';

const terrain=new TerrainGeometry(SHAFT_LEVEL.environment.terrain,0);
test('shaft surface and visual clearance share world geometry',()=>{
    assert.equal(terrain.surfaceY(0),0);
    assert.equal(terrain.surfaceY(10),-10);
    assert.equal(terrain.surfaceY(12),0);
    assert.equal(terrain.clearance({x:10,y:2},.5),11.5);
    assert.equal(terrain.clearance({x:0,y:2},.5),1.5);
    assert.equal(validTerrain({points:[{x:2,y:0},{x:1,y:0}]}),false);
});
test('shaft walls, floor, concave corner and rounded lip contacts',()=>{
    assert.deepEqual(terrain.contacts({x:10,y:-5},.5),[]);
    assert.ok(terrain.contacts({x:9.25,y:-5},.5).some(c=>c.normal.x===1&&c.normal.y===0&&c.gap===-.25));
    assert.ok(terrain.contacts({x:10.75,y:-5},.5).some(c=>c.normal.x===-1&&c.normal.y===0&&c.gap===-.25));
    const both=terrain.contacts({x:9.25,y:-9.75},.5);
    assert.equal(both.length,2);
    assert.ok(both.some(c=>c.normal.x===1&&c.gap===-.25));
    assert.ok(both.some(c=>c.normal.y===1&&c.gap===-.25));
    const lip=terrain.contacts({x:9.25,y:.25},.5);
    assert.equal(lip.length,1);
    assert.ok(lip[0].normal.x>0&&lip[0].normal.y>0&&lip[0].gap<0);
});
test('shaft is winnable and records terrain and world-coordinate PID',()=>{
    const demo=new HoverSimulator(SHAFT_LEVEL,{kp:1,ki:0,kd:3},{kp:8,ki:0,kd:3});
    assert.equal(demo.getState().target,-9.5);
    demo.setPaused(false);
    for(let i=0;i<3000&&!demo.getState().finished;i++)demo.update(.01);
    assert.equal(demo.getState().outcome,'won');
    const json=encodeRecord(demo.recorder.read(1));
    const record=decodeRecord(json);
    assert.deepEqual(record.metadata.config.plant.terrain,SHAFT_LEVEL.environment.terrain);
    assert.equal(record.metadata.positionSource,'world');
    assert.ok(record.samples.some(s=>s.plant.centerY<0));
    const bad=JSON.parse(json);delete bad.record.metadata.config.plant.terrain;
    assert.throws(()=>decodeRecord(JSON.stringify(bad)),RangeError);
});


test('Shaft uses the same strict medal thresholds as Takeoff',()=>{
    assert.deepEqual(SHAFT_LEVEL.medals,TAKEOFF_LEVEL.medals);
    assert.equal(SHAFT_LEVEL.durationSeconds,TAKEOFF_LEVEL.durationSeconds);
    for(const [seconds,medal] of [[8.49,'gold'],[8.5,'silver'],[9.99,'silver'],[10,'bronze'],[30,'bronze']]) {
        assert.equal(medalForVictory(seconds,SHAFT_LEVEL.medals),medal);
    }
});
