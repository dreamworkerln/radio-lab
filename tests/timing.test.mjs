import test from 'node:test';
import assert from 'node:assert/strict';
import { rcPulse, interpolate, simulateTiming, decideBits, makeEyeSegments } from '../src/lib/timing.ts';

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


test('eye windows overlay exactly two nominal symbol periods of the same I/Q samples', () => {
  const adc = Array.from({ length: 100 }, (_, n) => ({ i: n, q: -2 * n }));
  const decisions = [{ symbol: 3, sampleIndex: 12.75 }, { symbol: 4, sampleIndex: 16.4 }];
  for (const alignment of ['nominal', 'recovered']) {
    const segments = makeEyeSegments(adc, decisions, 4, alignment, 1, 8);
    assert.equal(segments.length, 1);
    const segment = segments[0];
    assert.equal(segment.symbol, 4);
    const center = alignment === 'nominal' ? 18 : 16.4;
    near(segment.centerIndex, center);
    assert.equal(segment.samples.length, 17);
    for (const p of segment.samples) {
      near(p.i, center + p.phase * 4);
      near(p.q, -2 * (center + p.phase * 4));
    }
    near(segment.samples[0].phase, -1);
    near(segment.samples[8].phase, 0);
    near(segment.samples[16].phase, 1);
  }
});
test('recovered eye center equals actual Gardner output for both SPS values', () => {
  for (const sps of [4, 8]) {
    const data = simulateTiming({ sps, delay: 0.35, ppm: 500, snrDb: 23, beta: 0.35 });
    const decisions = data.decisions.slice(0, 60);
    const eye = makeEyeSegments(data.adc, decisions, sps, 'recovered', 34);
    assert.equal(eye.length, 34);
    for (const [j, segment] of eye.entries()) {
      const decision = decisions[j + 26];
      assert.equal(segment.symbol, decision.symbol);
      near(segment.centerIndex, decision.sampleIndex);
      near(segment.samples[32].i, decision.i);
      near(segment.samples[32].q, decision.q);
    }
    const nominal = makeEyeSegments(data.adc, decisions, sps, 'nominal', 34);
    assert.deepEqual(nominal.map(s => s.symbol), eye.map(s => s.symbol));
    near(nominal[33].centerIndex, (decisions[59].symbol + 0.5) * sps);
  }
});
test('eye windows avoid out-of-range interpolation and exclude future decisions', () => {
  const adc = Array.from({ length: 25 }, (_, n) => ({ i: n, q: 0 }));
  const decisions = [
    { symbol: 0, sampleIndex: 0 },
    { symbol: 2, sampleIndex: 10 },
    { symbol: 4, sampleIndex: 23 },
  ];
  assert.deepEqual(makeEyeSegments(adc, decisions, 4, 'recovered').map(s => s.symbol), [2]);
  assert.deepEqual(makeEyeSegments(adc, decisions.slice(0, 1), 4, 'recovered'), []);
  assert.throws(() => makeEyeSegments(adc, decisions, 4, 'nominal', 0), RangeError);
});
