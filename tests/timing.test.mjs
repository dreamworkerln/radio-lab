import test from 'node:test';
import assert from 'node:assert/strict';
import { rcPulse, interpolate, simulateTiming, decideBits } from '../src/lib/timing.ts';

const near = (a, b, tol = 1e-5) => assert.ok(Math.abs(a - b) < tol, String(a) + ' ≉ ' + String(b));
test('effective raised-cosine Nyquist samples', () => {
  near(rcPulse(0, 0.35), 1);
  for (const n of [-4, -3, -2, -1, 1, 2, 3, 4]) near(rcPulse(n, 0.35), 0);
});
test('fractional-delay interpolator reproduces exact ADC samples', () => {
  const points = Array.from({ length: 10 }, (_, n) => ({ i: n * n / 30, q: -n / 3 }));
  for (let n = 1; n < 8; n++) {
    near(interpolate(points, n).i, points[n].i);
    near(interpolate(points, n).q, points[n].q);
  }
  assert.throws(() => interpolate(points, -0.5), RangeError);
});
test('QPSK hard decisions use signs with Gray mapping', () => {
  assert.equal(decideBits({ i: 0.7, q: 0.8 }), '00');
  assert.equal(decideBits({ i: -0.7, q: 0.8 }), '01');
  assert.equal(decideBits({ i: -0.7, q: -0.8 }), '11');
  assert.equal(decideBits({ i: 0.7, q: -0.8 }), '10');
});
test('simulation is deterministic', () => {
  const config = { sps: 4, delay: 0.32, ppm: 500, snrDb: 20, beta: 0.35 };
  const a = simulateTiming(config), b = simulateTiming(config);
  assert.deepEqual(a.adc.slice(60, 75), b.adc.slice(60, 75));
  assert.deepEqual(a.decisions, b.decisions);
});
test('Gardner PI loop converges for moderate offset and clock mismatch', () => {
  for (const sps of [4, 8]) {
    for (const ppm of [-500, 0, 500]) {
      const data = simulateTiming({ sps, delay: 0.32, ppm, snrDb: 26, beta: 0.35 });
      assert.ok(data.decisions.length > 120);
      const initialError = data.decisions.slice(0, 15).reduce((sum, d) => sum + Math.abs(d.errorTs), 0) / 15;
      const finalError = data.decisions.slice(-25).reduce((sum, d) => sum + Math.abs(d.errorTs), 0) / 25;
      assert.ok(finalError < 0.08, 'expected lock, got ' + finalError);
      assert.ok(finalError < initialError, 'timing did not improve');
      assert.ok(data.decisions.slice(-25).every(d => d.detected === d.bits));
    }
  }
});
