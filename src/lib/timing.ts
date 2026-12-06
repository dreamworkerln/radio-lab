/** Educational QPSK timing recovery at the output of an ideal matched-filter pair.
 * Times are in symbol periods; all samples and noise are reproducible.
 * References: https://www.mathworks.com/help/comm/ref/symbolsynchronizer.html
 */
export type Complex = { i: number; q: number };
export type TimingConfig = {
  sps: 4 | 8;
  delay: number; // ADC phase offset, in symbol periods
  ppm: number;   // sampling interval error (receiver clock relative to transmitter)
  snrDb: number; // illustrative post-matched-filter sample SNR
  beta: number;  // equivalent raised-cosine rolloff
};
export type AdcSample = Complex & { n: number; t: number };
export type Decision = Complex & {
  symbol: number;
  sampleIndex: number;
  idealSampleIndex: number;
  errorTs: number;
  ted: number;
  bits: string;
  detected: string;
  midpoint: Complex | null;
};
export type TimingSimulation = {
  adc: AdcSample[];
  decisions: Decision[];
  symbols: Complex[];
  symbolBits: string[];
  sps: number;
};

const invSqrt2 = Math.SQRT1_2;
const bitsToPoint: Record<string, Complex> = {
  '00': { i: invSqrt2, q: invSqrt2 },
  '01': { i: -invSqrt2, q: invSqrt2 },
  '11': { i: -invSqrt2, q: -invSqrt2 },
  '10': { i: invSqrt2, q: -invSqrt2 },
};
const mapping = ['00', '01', '11', '10'];

function rng(seed: number) {
  let value = seed >>> 0;
  return () => {
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    return (value >>> 0) / 4294967296;
  };
}
function gauss(random: () => number) {
  return Math.sqrt(-2 * Math.log(Math.max(random(), 1e-10))) * Math.cos(2 * Math.PI * random());
}
function sinc(x: number) {
  return Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
}
/** Effective raised-cosine pulse after ideal transmit/receive RRC matched filtering. */
export function rcPulse(x: number, beta: number) {
  const d = 1 - (2 * beta * x) ** 2;
  if (Math.abs(d) < 1e-8) return sinc(x) * Math.PI / 4;
  return sinc(x) * Math.cos(Math.PI * beta * x) / d;
}
export function decideBits(value: Complex): string {
  if (value.i >= 0) return value.q >= 0 ? '00' : '10';
  return value.q >= 0 ? '01' : '11';
}
/** Cubic fractional-sample interpolator (Catmull-Rom); linear at boundaries. */
export function interpolate(samples: readonly Complex[], index: number): Complex {
  if (!(index >= 0 && index < samples.length - 1)) throw new RangeError('Outside ADC samples');
  const n = Math.floor(index), mu = index - n;
  if (n < 1 || n > samples.length - 3) {
    return {
      i: samples[n].i * (1 - mu) + samples[n + 1].i * mu,
      q: samples[n].q * (1 - mu) + samples[n + 1].q * mu,
    };
  }
  const calc = (key: keyof Complex) => {
    const a = samples[n - 1][key], b = samples[n][key], c = samples[n + 1][key], d = samples[n + 2][key];
    return b + 0.5 * mu * (c - a + mu * (2 * a - 5 * b + 4 * c - d + mu * (3 * (b - c) + d - a)));
  };
  return { i: calc('i'), q: calc('q') };
}
export function simulateTiming(cfg: TimingConfig, symbolCount = 156): TimingSimulation {
  if (!(cfg.sps >= 2 && cfg.beta > 0 && cfg.beta <= 1 && cfg.snrDb >= 0 &&
    Math.abs(cfg.ppm) < 10000 && cfg.delay >= 0 && cfg.delay < 1)) {
    throw new RangeError('Invalid timing simulation configuration');
  }
  const drawSymbol = rng(0x5EEDC0DE);
  const symbolBits: string[] = Array.from({ length: symbolCount }, () => mapping[Math.floor(drawSymbol() * 4)]);
  const symbols = symbolBits.map(b => bitsToPoint[b]);
  const dt = (1 + cfg.ppm / 1000000) / cfg.sps;
  const count = Math.floor((symbolCount - cfg.delay - 1) / dt);
  const random = rng(0x19BADA55);
  const sigma = Math.pow(10, -cfg.snrDb / 20) / Math.SQRT2;
  const adc: AdcSample[] = [];

  for (let n = 0; n < count; n++) {
    const t = cfg.delay + n * dt;
    const center = Math.floor(t - 0.5);
    let i = 0, q = 0;
    for (let k = Math.max(0, center - 10); k <= Math.min(symbolCount - 1, center + 10); k++) {
      const p = rcPulse(t - k - 0.5, cfg.beta);
      i += symbols[k].i * p;
      q += symbols[k].q * p;
    }
    adc.push({ n, t, i: i + gauss(random) * sigma, q: q + gauss(random) * sigma });
  }

  // This real Gardner PI feedback loop never consults true delay or transmitted bits.
  // The ideal sample index below is only for measuring accuracy in the educational UI.
  let correction = 0;
  let rateCorrection = 0;
  let previous: { position: number; z: Complex } | null = null;
  const decisions: Decision[] = [];
  for (let symbol = 8; symbol < symbolCount - 8; symbol++) {
    const sampleIndex = (symbol + 0.5) * cfg.sps + correction;
    if (sampleIndex < 2 || sampleIndex >= adc.length - 3) break;
    const z = interpolate(adc, sampleIndex);
    let midpoint: Complex | null = null;
    let ted = 0;
    if (previous) {
      midpoint = interpolate(adc, (previous.position + sampleIndex) / 2);
      ted = (previous.z.i - z.i) * midpoint.i + (previous.z.q - z.q) * midpoint.q;
    }
    const idealSampleIndex = (symbol + 0.5 - cfg.delay) / dt;
    decisions.push({
      ...z, symbol, sampleIndex, idealSampleIndex,
      errorTs: (sampleIndex - idealSampleIndex) / cfg.sps,
      ted, bits: symbolBits[symbol], detected: decideBits(z), midpoint,
    });
    // Simple normalized PI gains, chosen for this bounded educational model only.
    rateCorrection = Math.max(-0.06, Math.min(0.06, rateCorrection + 0.0025 * ted));
    correction += 0.42 * ted + rateCorrection;
    previous = { position: sampleIndex, z };
  }
  return { adc, decisions, symbols, symbolBits, sps: cfg.sps };
}


export type EyeAlignment = 'nominal' | 'recovered';
export type EyeSample = Complex & { phase: number };
export type EyeSegment = {
  symbol: number;
  centerIndex: number;
  samples: EyeSample[];
};

/** Overlay 2 Ts windows of the same received stream, in nominal symbol-period units.
 * The true symbol timing and transmitted bits are not used to align the eye.
 * The current window includes up to one symbol of look-ahead for visualization.
 */
export function makeEyeSegments(
  adc: readonly Complex[],
  decisions: readonly Pick<Decision, 'symbol' | 'sampleIndex'>[],
  sps: number,
  alignment: EyeAlignment,
  maxSegments = 34,
  pointsPerSymbol = 32,
): EyeSegment[] {
  if (!Number.isFinite(sps) || sps < 2 ||
      !Number.isInteger(maxSegments) || maxSegments < 1 ||
      !Number.isInteger(pointsPerSymbol) || pointsPerSymbol < 1) {
    throw new RangeError('Invalid eye diagram configuration');
  }

  return decisions.slice(-maxSegments).flatMap(decision => {
    const centerIndex = alignment === 'nominal'
      ? (decision.symbol + 0.5) * sps
      : decision.sampleIndex;
    if (centerIndex - sps < 0 || centerIndex + sps >= adc.length - 1) return [];
    const samples = Array.from({ length: 2 * pointsPerSymbol + 1 }, (_, index) => {
      const phase = (index - pointsPerSymbol) / pointsPerSymbol;
      return { phase, ...interpolate(adc, centerIndex + phase * sps) };
    });
    return [{ symbol: decision.symbol, centerIndex, samples }];
  });
}
