import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePlotPreferences, migrateLegacyPlotPreferences, validFixedRange, clampPlotHeight } from '../src/vtol/recorder/PlotPreferences.ts';
import { AutoYRange } from '../src/vtol/recorder/PlotWindow.ts';

test('individual plot preferences validate saved values and remain independent', () => {
    const plots = [{ id: 'a', series: [1, 2] }, { id: 'b', series: [1] }];
    const saved = normalizePlotPreferences({ a: { mode: 'fixed', min: -2, max: 3, height: 500, collapsed: true, visible: [false, true] },
        b: { mode: 'invalid', min: 5, max: 1, height: 10000, visible: [0] } }, plots);
    assert.deepEqual(saved.a, { mode: 'fixed', min: -2, max: 3, height: 500, collapsed: true, visible: [false, true] });
    assert.deepEqual(saved.b, { mode: 'auto', min: -1, max: 1, height: 600, collapsed: false, visible: [true] });
    assert.equal(validFixedRange(3, 3), false);
    assert.equal(validFixedRange(-Infinity, 2), false);
    assert.equal(clampPlotHeight(0), 140);
});

test('auto Y expands immediately, waits before shrinking, and resets independently', () => {
    const axis = new AutoYRange(1.5);
    assert.deepEqual(axis.update({ min: -1, max: 1 }, 0), { min: -1, max: 1 });
    assert.deepEqual(axis.update({ min: -2, max: 1 }, 0.2), { min: -2, max: 1 });
    assert.deepEqual(axis.update({ min: -0.5, max: 0.5 }, 1), { min: -2, max: 1 });
    assert.deepEqual(axis.update({ min: -0.6, max: 0.6 }, 2.4), { min: -2, max: 1 });
    assert.deepEqual(axis.update({ min: -0.6, max: 0.6 }, 2.5), { min: -0.6, max: 0.6 });
    axis.reset();
    assert.deepEqual(axis.update({ min: 10, max: 11 }, 3), { min: 10, max: 11 });
});

test('legacy default height migrates while custom height is preserved',()=>{
    const plots=[{id:'a',series:[1]},{id:'b',series:[1]},{id:'acceleration',series:[1]}];
    const prefs=normalizePlotPreferences(migrateLegacyPlotPreferences({a:{height:190},b:{height:420}}),plots);
    assert.equal(prefs.a.height,300);assert.equal(prefs.b.height,420);assert.equal(prefs.acceleration.height,300);
});
