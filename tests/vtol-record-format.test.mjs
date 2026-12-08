import test from 'node:test';
import assert from 'node:assert/strict';
import { HoveringDemo } from '../src/vtol/application/HoveringDemo.ts';
import { FlightRecorder } from '../src/vtol/recorder/FlightRecorder.ts';
import { RECORD_FORMAT, RECORD_VERSION, decodeRecord, encodeRecord, encodeCsv } from '../src/vtol/recorder/RecordFormat.ts';

function fixture() {
    const gains = { kp: 0, ki: 0, kd: 0 };
    const metadata = { config: { clock: { dt: 0.01 }, plant: { mass: 1, gravity: 8, drag: 0.1, radius: 0.5, groundY: 0 } }, target: 1, initialGains: gains };
    const recorder = new FlightRecorder();
    const initial = { clock: { tick: 0, time: 0, dt: 0.01, paused: false, timeScale: 1 }, plant: { centerY: 0.5, velocity: 0, supported: true }, distances: null, target: 1, pid: null, finished: false, force: 0 };
    const id = recorder.start(initial, metadata);
    recorder.append({ ...initial, clock: { ...initial.clock, tick: 1, time: 0.01 }, distances: [0], pid: { time: 0, measured: 0, gains, state: { error: 1, integral: 0.01, derivative: 0, p: 0, i: 0, d: 0, output: 0 } } });
    recorder.event('settings', { gains });
    recorder.finish('reset');
    return recorder.read(id);
}
const raw = record => JSON.stringify({ format: RECORD_FORMAT, version: 1, record });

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
    assert.equal(initial[header.indexOf('measurement_m')], '');
    assert.equal(next[header.indexOf('measurement_m')], '0');
    assert.equal(next[header.indexOf('time_s')], '0.01');
    assert.equal(next[header.indexOf('pid_time_s')], '0');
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
    assert.equal(recorder.read(imported).samples[1].plant.centerY, 0.5);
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

test('V4 preserves bounded actuator telemetry and objective; V1/V2 do not invent it', () => {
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
    // Старый V2 с целью 1 м сохраняет исходные записанные данные.
    const legacyV2 = {format:RECORD_FORMAT,version:2,record:fixture()};
    legacyV2.record.metadata.actuatorMaxForce=12;
    legacyV2.record.samples[1].pid.actuation={rawCommand:0,command:0,actualForce:0,saturated:false};
    assert.equal(decodeRecord(JSON.stringify(legacyV2)).metadata.target, 1);
    const old = encodeRecord(fixture());
    assert.equal(JSON.parse(old).version,1);
    assert.equal(decodeRecord(old).samples[1].pid.actuation,undefined);
    const [header,,row] = encodeCsv(record).trimEnd().split('\r\n').map(line=>line.split(','));
    assert.equal(row[header.indexOf('limited_command_pct')],'100');
    assert.equal(row[header.indexOf('saturated')],'1');
});

test('V3 uses recorded hold rules and preserves historical V3 without duration', () => {
    const demo = new HoveringDemo();
    demo.setPaused(false); demo.update(0.01); demo.stop();
    const record = demo.recorder.read(demo.recorder.list()[0].id);
    const encoded = JSON.parse(encodeRecord(record));
    assert.equal(encoded.record.metadata.objective.durationSeconds,30);
    encoded.version=3;
    encoded.record.metadata.config.plant.gravity=8;
    encoded.record.metadata.actuatorMaxForce=12;
    delete encoded.record.metadata.impactLimit;
    for(const sample of encoded.record.samples){delete sample.acceleration;delete sample.outcome;}
    delete encoded.record.metadata.objective.durationSeconds;
    assert.equal(decodeRecord(JSON.stringify(encoded)).metadata.objective.durationSeconds,undefined);
    encoded.record.metadata.objective.tolerance=0.25;
    assert.equal(decodeRecord(JSON.stringify(encoded)).metadata.objective.tolerance,0.25);
});

test('V3 rejects nonnumeric duration instead of coercing it', () => {
    const demo = new HoveringDemo(); demo.setPaused(false); demo.update(0.01); demo.stop();
    const record = demo.recorder.read(demo.recorder.list()[0].id);
    for (const value of ['20', null, 0, 301]) {
        const encoded = JSON.parse(encodeRecord(record));
        encoded.record.metadata.objective.durationSeconds = value;
        assert.throws(() => decodeRecord(JSON.stringify(encoded)), RangeError);
    }
});

test('V4 preserves historical crash and rejects forged acceleration',()=>{
    const demo=new HoveringDemo({kp:0,ki:10,kd:0}); demo.setPaused(false);
    for(let i=0;i<3000&&!demo.finished;i++)demo.update(0.01);
    const record=demo.recorder.read(demo.recorder.list()[0].id);
    const json=JSON.parse(encodeRecord(record));
    // Reconstruct a historical V4 record with the former 100 m/s² threshold.
    const r=json.record;
    const index=r.samples.findIndex((sample,i)=>i>0&&!r.samples[i-1].plant.supported&&sample.plant.supported&&sample.acceleration>=100);
    assert.ok(index>0);
    r.metadata.impactLimit=100;
    r.samples=r.samples.slice(0,index+1);
    const last=r.samples.at(-1);
    last.outcome='crashed'; last.finished=true; last.clock.paused=true;
    r.summary={...r.summary,reason:'crashed',samples:r.samples.length,duration:last.clock.time};
    r.events=r.events.filter(event=>event.kind!=='finish'&&event.tick<=index);
    r.events.push({kind:'finish',tick:index,time:last.clock.time,detail:'crashed'});
    assert.equal(decodeRecord(JSON.stringify(json)).summary.reason,'crashed');
    last.acceleration=0;
    assert.throws(()=>decodeRecord(JSON.stringify(json)),RangeError);
});
