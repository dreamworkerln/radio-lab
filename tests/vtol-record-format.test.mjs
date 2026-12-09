import test from 'node:test';
import assert from 'node:assert/strict';
import { HoveringDemo } from '../src/vtol/application/HoveringDemo.ts';
import { FlightRecorder } from '../src/vtol/recorder/FlightRecorder.ts';
import { RECORD_FORMAT, RECORD_VERSION, decodeRecord, encodeRecord, encodeCsv } from '../src/vtol/recorder/RecordFormat.ts';

function fixture() {
    const demo = new HoveringDemo();
    demo.setPaused(false);
    demo.update(0.01);
    demo.setGains({kp:1,ki:0,kd:0});
    demo.reset();
    return demo.recorder.read(1);
}
const raw = record => JSON.stringify({ format: RECORD_FORMAT, version: RECORD_VERSION, record });

test('JSON round trip preserves samples, metadata and events', () => {
    const record = fixture();
    const decoded = decodeRecord(encodeRecord(record));
    assert.deepEqual(decoded, JSON.parse(JSON.stringify(record)));
    assert.equal(decoded.samples[0].distances, null);
    assert.equal(decoded.samples[1].pid.time, 0);
});

test('unknown version, incomplete records and corrupt samples/events are rejected', () => {
    const record = fixture();
    assert.throws(() => decodeRecord(JSON.stringify({ format: RECORD_FORMAT, version: 999, record })), RangeError);
    assert.throws(() => encodeRecord({ ...record, summary: { ...record.summary, reason: null } }), RangeError);
    for (const corrupt of [r => { r.samples[1].clock.time = 0; }, r => { r.samples[1].plant.centerY = 'bad'; }, r => { r.samples[1].pid.time = 0.01; }, r => { r.events[1].tick = 50; }, r => { r.metadata.config.plant.radius = 0; }, r => { r.summary.samples = 999; }]) {
        const copy = structuredClone(record); corrupt(copy);
        assert.throws(() => decodeRecord(raw(copy)), RangeError);
    }
});

test('CSV preserves separate timestamps, blank fields and numeric zero', () => {
    const [header, initial, next] = encodeCsv(fixture()).trimEnd().split('\r\n').map(row => row.split(','));
    assert.equal(initial.length, header.length);
    assert.equal(next.length, header.length);
    assert.equal(initial[header.indexOf('lidar_clearance_m')], '');
    assert.ok(Math.abs(Number(next[header.indexOf('lidar_clearance_m')])+0.001)<1e-12);
    assert.equal(next[header.indexOf('time_s')], '0.01');
    assert.equal(next[header.indexOf('pid_time_s')], '0');
    assert.equal(next[header.indexOf('center_height_m')], '0.499');
    assert.equal(next[header.indexOf('pid_measured_height_m')], '0.5');
});

test('import creates independent local IDs without replacing active records', () => {
    const recorder = new FlightRecorder(3, 2);
    const record = decodeRecord(encodeRecord(fixture()));
    const active = recorder.start(record.samples[0], record.metadata);
    const imported = recorder.importCompleted(record);
    assert.notEqual(active, imported);
    assert.equal(recorder.activeId, active);
    assert.equal(recorder.importCompleted(record), null);
    assert.equal(recorder.rename(imported, '  Saved  '), true);
    assert.equal(recorder.read(imported).summary.name, 'Saved');
    record.samples[1].plant.centerY = 99;
    assert.equal(recorder.read(imported).samples[1].plant.centerY, 0.499);
    assert.equal(recorder.list().length, 2);
});

test('latest-only import replaces completed record but never active record; manual stop round trips', () => {
    const recorder = new FlightRecorder(3, 1, true);
    const record = fixture();
    const first = recorder.start(record.samples[0], record.metadata);
    assert.equal(recorder.importCompleted(record), null);
    recorder.finish('stopped');
    assert.equal(decodeRecord(encodeRecord(recorder.read(first))).summary.reason, 'stopped');
    const imported = recorder.importCompleted(record);
    assert.notEqual(imported, first);
    assert.equal(recorder.list().length, 1);
    assert.equal(recorder.read(first), null);
    const next = recorder.start(record.samples[0], record.metadata);
    assert.notEqual(next, imported);
    assert.equal(recorder.list().length, 1);
});

test('V8 preserves bounded actuator telemetry and separates height from clearance', () => {
    const demo = new HoveringDemo({kp:100,ki:0,kd:0});
    demo.setPaused(false);
    demo.update(0.01);
    demo.stop();
    const record = demo.recorder.read(demo.recorder.list()[0].id);
    const text = encodeRecord(record);
    assert.equal(JSON.parse(text).version, RECORD_VERSION);
    assert.equal(record.metadata.target, 10);
    assert.equal(record.metadata.objective.id, 'hovering-01');
    const badProgress = JSON.parse(text);
    badProgress.record.samples[1].objective.heldTicks = 500;
    assert.throws(()=>decodeRecord(JSON.stringify(badProgress)),RangeError);
    assert.deepEqual(decodeRecord(text), JSON.parse(JSON.stringify(record)));
    const invalid = JSON.parse(text);
    invalid.record.samples[1].pid.actuation.command = 101;
    assert.throws(()=>decodeRecord(JSON.stringify(invalid)),RangeError);
    assert.equal(record.metadata.heightReference,'center');
    assert.equal(record.metadata.lidarReference,'hitbox-bottom');
    assert.equal(record.metadata.positionSource,'world');
    assert.equal(record.samples[1].pid.measured,0.5);
    assert.equal(record.samples[1].pid.state.error,9.5);
    for(const version of [1,2,3,4,5,6,7]) {
        const old = JSON.parse(text);
        old.version=version;
        assert.throws(()=>decodeRecord(JSON.stringify(old)),/V8/);
    }
    for(const corrupt of [
        r=>{r.metadata.heightReference='clearance';},
        r=>{r.samples[1].distances[0]+=0.5;},
        r=>{r.samples[1].pid.measured=0;},
        r=>{r.samples[1].pid.state.error=10;}
    ]) {
        const invalid=JSON.parse(text);corrupt(invalid.record);
        assert.throws(()=>decodeRecord(JSON.stringify(invalid)),RangeError);
    }
    const [header,,row] = encodeCsv(record).trimEnd().split('\r\n').map(line=>line.split(','));
    assert.equal(row[header.indexOf('limited_command_pct')],'100');
    assert.equal(row[header.indexOf('saturated')],'1');
});

test('V8 uses recorded hold rules', () => {
    const encoded=JSON.parse(encodeRecord(fixture()));
    assert.equal(encoded.record.metadata.objective.durationSeconds,30);
    encoded.record.metadata.objective.tolerance=0.25;
    assert.equal(decodeRecord(JSON.stringify(encoded)).metadata.objective.tolerance,0.25);
    delete encoded.record.metadata.objective.durationSeconds;
    assert.throws(()=>decodeRecord(JSON.stringify(encoded)),RangeError);
});

test('V8 rejects nonnumeric duration instead of coercing it', () => {
    const demo = new HoveringDemo(); demo.setPaused(false); demo.update(0.01); demo.stop();
    const record = demo.recorder.read(demo.recorder.list()[0].id);
    for (const value of ['20', null, 0, 301]) {
        const encoded = JSON.parse(encodeRecord(record));
        encoded.record.metadata.objective.durationSeconds = value;
        assert.throws(() => decodeRecord(JSON.stringify(encoded)), RangeError);
    }
});

test('V8 round trips a delayed crash and rejects forged damage state or event',()=>{
    const demo=new HoveringDemo({kp:0,ki:10,kd:0}); demo.setPaused(false);
    for(let i=0;i<3100&&!demo.finished;i++)demo.update(0.01);
    const record=demo.recorder.read(demo.recorder.list()[0].id);
    const json=encodeRecord(record);
    const decoded=decodeRecord(json);
    assert.equal(decoded.summary.reason,'crashed');
    const event=decoded.events.find(event=>event.kind==='crash');
    assert.ok(event);
    assert.equal(decoded.samples.at(-1).clock.tick,event.tick+100);
    assert.equal(decoded.samples[event.tick].crashTick,event.tick);
    assert.equal(decoded.samples[event.tick+1].force,0);
    assert.equal(decoded.samples[event.tick+1].pid,null);
    for(const corrupt of [
        r=>{r.samples[event.tick].acceleration=0;},
        r=>{r.samples[event.tick+1].crashTick=null;},
        r=>{r.samples[event.tick+1].force=1;},
        r=>{r.events=r.events.filter(e=>e.kind!=='crash');},
        r=>{r.events.find(e=>e.kind==='crash').detail.velocity=999;},
        r=>{r.metadata.impactLimit=1e9;},
        r=>{r.metadata.crashDelayTicks=99;}
    ]){
        const invalid=JSON.parse(json);corrupt(invalid.record);
        assert.throws(()=>decodeRecord(JSON.stringify(invalid)),RangeError);
    }
});

test('V8 records include contact configuration and the destruction mode', () => {
    const record=fixture();
    assert.deepEqual(record.metadata.medals,{goldSeconds:9,silverSeconds:14});
    assert.deepEqual(record.metadata.config.initial,{centerHeight:0.5,velocity:0});
    assert.equal(record.metadata.config.lidar.kind,'single-beam');
    assert.deepEqual(record.metadata.config.plant.contact,{stiffness:2000,damping:60});
    assert.equal(record.metadata.destructionEnabled,true);
    assert.equal(record.metadata.crashDelayTicks,100);
    for(const corrupt of [
        r=>{delete r.metadata.config.plant.contact;},
        r=>{delete r.metadata.destructionEnabled;},
        r=>{r.metadata.config.plant.contact.stiffness=0;},
        r=>{r.metadata.medals.goldSeconds=15;}
    ]) {
        const invalid=JSON.parse(encodeRecord(record));corrupt(invalid.record);
        assert.throws(()=>decodeRecord(JSON.stringify(invalid)),RangeError);
    }
});
