import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTelemetryPlots } from '../src/vtol/recorder/Telemetry.ts';

const pid = (time, value) => ({ time, gains: { kp: value, ki: 0, kd: 0 }, state: { error: value, p: value, i: 0, d: 0, output: value } });
const geometry = { radius: 0.5, groundY: 0 };
const sample = (time, distances, previous) => ({ clock: { time }, plant: { velocity: time, centerY: 0.5 + time }, distances, target: 1, pid: previous });

test('all charts share exact recorded times; actual position is not the sensor reading', () => {
    const samples = [sample(0, null, null), sample(0.1, [0], pid(0, 1)), sample(0.2, [0.2], pid(0.1, 2))];
    const plots = buildTelemetryPlots(samples, geometry);
    assert.equal(plots.length, 7);
    for (const plot of plots) {
        assert.deepEqual(plot.data[0], [0, 0.1, 0.2]);
        assert.equal(plot.data.length, plot.series.length + 1);
        assert.ok(plot.data.every(row => row.length === 3));
    }
    assert.deepEqual(plots[0].series.map(s => s.label), ['Actual', 'Target']);
    assert.deepEqual(plots[0].data[1], samples.map(s => s.plant.centerY - 0.5));
    assert.deepEqual(plots[0].data[2], [1, 1, 1]);
    assert.deepEqual(plots[1].data[1], [0, 0.1, 0.2]);
    assert.deepEqual(plots[2].data[1], [1, 2, null]);
    assert.deepEqual(plots[3].data[4], [1, 2, null]);
    assert.deepEqual(plots[4].data[1], [1, 2, null]);
});

test('missing or mismatched controller timestamps are not invented', () => {
    const plots = buildTelemetryPlots([sample(0, null, null), sample(0.1, [0], pid(0.05, 2))], geometry);
    assert.deepEqual(plots[2].data[1], [null, null]);
    assert.deepEqual(buildTelemetryPlots([], geometry)[0].data, [[], [], []]);
    assert.deepEqual(buildTelemetryPlots([sample(0, null, null)], geometry)[2].data, [[0], [null]]);
});

test('command and force align with controller timestamps; missing legacy values remain blank', () => {
    const modern = {...pid(0, 1), actuation: {rawCommand: 150, command: 100, actualForce: 20, saturated: true}};
    const plots = buildTelemetryPlots([sample(0,null,null),sample(0.1,[0],modern),sample(0.2,[0],pid(0.1,2))], geometry);
    assert.deepEqual(plots.find(p=>p.id==='command').data, [[0,0.1,0.2],[150,null,null],[100,null,null]]);
    assert.deepEqual(plots.find(p=>p.id==='force').data, [[0,0.1,0.2],[20,null,null]]);
});
