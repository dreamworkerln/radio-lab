import test from 'node:test';
import assert from 'node:assert/strict';
import { CONSTELLATION, INITIAL_SEQUENCE, flipBit, raisedCosine, raisedCosineResponse, finitePulseContributions, sampleIQ, parseSharedParams } from '../src/lib/qpsk.ts';

const close = (a, b, error = 0.0001) => assert.ok(Math.abs(a - b) < error, `${a} != ${b}`);

test('Gray-mapped symbol coordinates have unit magnitude', () => {
  for (const value of Object.values(CONSTELLATION)) close(Math.hypot(value.i, value.q), 1);
});

test('RC pulse has Nyquist zeros at integer symbol offsets', () => {
  close(raisedCosine(0, 0.35), 1);
  for (const n of [-3, -2, -1, 1, 2, 3]) close(raisedCosine(n, 0.35), 0);
  close(raisedCosine(0.5, 1), Math.PI / 4 * (2 / Math.PI));
});

test('RC waveform interpolates the QPSK symbols at their centers', () => {
  INITIAL_SEQUENCE.forEach((bits, n) => {
    const actual = sampleIQ(n + 0.5, INITIAL_SEQUENCE, 0.35, 'rc');
    close(actual.i, CONSTELLATION[bits].i);
    close(actual.q, CONSTELLATION[bits].q);
  });
});

test('RC waveform repeats seamlessly across the four-symbol boundary', () => {
  for (const t of [0, 0.17, 1.25, 3.87]) {
    const a = sampleIQ(t, INITIAL_SEQUENCE, 0.35, 'rc');
    const b = sampleIQ(t + 4, INITIAL_SEQUENCE, 0.35, 'rc');
    close(a.i, b.i);
    close(a.q, b.q);
  }
});

test('bit editing changes the requested bit only', () => {
  assert.equal(flipBit('00', 0), '10');
  assert.equal(flipBit('11', 1), '10');
});

test('OQPSK delays Q by half a symbol, leaving I untouched', () => {
  for (const mode of ['rect', 'rc']) {
    for (const t of [0.02, 0.25, 0.48, 0.75, 1.02, 2.45, 3.99]) {
      const oqpsk = sampleIQ(t, INITIAL_SEQUENCE, 0.35, mode, 'oqpsk');
      const qpsk = sampleIQ(t, INITIAL_SEQUENCE, 0.35, mode, 'qpsk');
      const delayed = sampleIQ(t - 0.5, INITIAL_SEQUENCE, 0.35, mode, 'qpsk');
      close(oqpsk.i, qpsk.i);
      close(oqpsk.q, delayed.q);
    }
  }
});

test('Rectangular OQPSK changes only one branch on any half-symbol boundary', () => {
  const epsilon = 0.00001;
  for (let n = 0; n < 8; n++) {
    const boundary = n / 2;
    const before = sampleIQ(boundary - epsilon, INITIAL_SEQUENCE, 0.35, 'rect', 'oqpsk');
    const after = sampleIQ(boundary + epsilon, INITIAL_SEQUENCE, 0.35, 'rect', 'oqpsk');
    const iChanged = Math.abs(before.i - after.i) > 0.01;
    const qChanged = Math.abs(before.q - after.q) > 0.01;
    assert.ok(!(iChanged && qChanged), 'Both branches changed at t=' + boundary);
    const dot = before.i * after.i + before.q * after.q;
    assert.ok(dot > -epsilon, 'Phase jump exceeds 90 degrees at t=' + boundary);
  }
});

test('OQPSK loop is periodic for both pulse shapes', () => {
  for (const mode of ['rect', 'rc']) {
    for (const t of [0, 0.25, 0.6, 1.75, 3.999]) {
      const first = sampleIQ(t, INITIAL_SEQUENCE, 0.35, mode, 'oqpsk');
      const next = sampleIQ(t + INITIAL_SEQUENCE.length, INITIAL_SEQUENCE, 0.35, mode, 'oqpsk');
      close(first.i, next.i);
      close(first.q, next.q);
    }
  }
});

test('shared configuration validates input', () => {
  const saved = parseSharedParams('?bits=00110110&beta=0.5&mode=rect&t=1.5');
  assert.deepEqual(saved.symbols, ['00', '11', '01', '10']);
  assert.equal(saved.mode, 'rect');
  assert.equal(saved.modulation, 'qpsk');
  assert.equal(saved.t, 1.5);
  assert.equal(parseSharedParams('?bits=abc&beta=9&t=NaN').beta, 0.35);
  assert.equal(parseSharedParams('?mod=oqpsk').modulation, 'oqpsk');
  assert.equal(parseSharedParams('?mod=unknown').modulation, 'qpsk');
});

test('ideal RC response has the expected passband, transition and stopband', () => {
  for (const beta of [0.1, 0.35, 0.5, 1]) {
    const pass = (1 - beta) / 2;
    const stop = (1 + beta) / 2;
    close(raisedCosineResponse(0, beta), 1);
    close(raisedCosineResponse(pass, beta), 1);
    close(raisedCosineResponse(0.5, beta), 0.5);
    close(raisedCosineResponse(stop, beta), 0);
    close(raisedCosineResponse(stop + 0.01, beta), 0);
    for (const f of [0, 0.2, 0.5, 0.7, 1]) {
      close(raisedCosineResponse(f, beta), raisedCosineResponse(-f, beta));
      close(raisedCosineResponse(f, beta) + raisedCosineResponse(1-f, beta), 1);
    }
  }
  assert.throws(() => raisedCosineResponse(0, 0), RangeError);
  assert.throws(() => raisedCosineResponse(Infinity, 0.35), RangeError);
});

test('finite four-symbol example has zero ISI at each center and overlapping contributions between centers', () => {
  const values = [1,-1,1,1];
  for (const beta of [0.1,0.35,1]) {
    values.forEach((value,k)=>{
      const parts=finitePulseContributions(k+0.5,values,beta);
      parts.forEach((p,n)=>close(p,n===k?value:0));
      close(parts.reduce((a,b)=>a+b,0),value);
    });
  }
  const between=finitePulseContributions(1,values,0.35);
  assert.ok(Math.abs(between[0])>0.1 && Math.abs(between[1])>0.1);
  close(between[0],-between[1]);
});
