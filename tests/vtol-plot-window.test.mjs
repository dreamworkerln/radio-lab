import test from 'node:test';
import assert from 'node:assert/strict';
import { includeReferenceRange, rollingWindow, fullWindow, panWindow, visibleYRange } from '../src/vtol/recorder/PlotWindow.ts';

test('rolling window has constant width and does not compress early data', () => {
    assert.deepEqual(rollingWindow(0, 10), { min: 0, max: 10 });
    assert.deepEqual(rollingWindow(5, 10), { min: 0, max: 10 });
    assert.deepEqual(rollingWindow(17, 10), { min: 7, max: 17 });
    assert.deepEqual(rollingWindow(25, 5), { min: 20, max: 25 });
    assert.throws(() => rollingWindow(0, 0), RangeError);
});

test('manual pan is bounded and full window handles a single sample', () => {
    assert.deepEqual(panWindow({ min: 0, max: 10 }, -1, 0, 20), { min: 0, max: 10 });
    assert.deepEqual(panWindow({ min: 9, max: 19 }, 1, 0, 20), { min: 10, max: 20 });
    assert.deepEqual(fullWindow(0, 0), { min: 0, max: 0.01 });
});

test('visible Y ignores nulls, out-of-window samples and hidden series', () => {
    const data = [[0, 1, 2], [100, 1, 2], [null, 100, 100]];
    const range = visibleYRange(data, { min: 1, max: 2 }, [true, false]);
    assert.ok(range.min < 1 && range.min > 0);
    assert.ok(range.max > 2 && range.max < 3);
    assert.deepEqual(visibleYRange([[], []], { min: 0, max: 10 }), { min: -1, max: 1 });
});

test('reference range remains visible even without data and expands for larger values', () => {
    const reference = {min:-110,max:110};
    assert.deepEqual(includeReferenceRange({min:-1,max:1},reference),reference);
    assert.deepEqual(includeReferenceRange({min:-20,max:250},reference),{min:-110,max:250});
});
