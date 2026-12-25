import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Article typography uses shared desktop and mobile size tokens', () => {
  const common = read('src/styles.css');
  const stft = read('src/spectra/stft.css');
  const timing = read('src/components/timing-theory.css');
  const qpsk = read('src/components/qpsk-theory.css');
  for (const [name, desktop, mobile] of [
    ['body',20,17], ['table',18,16], ['chapter',26,23], ['subchapter',21,19],
  ]) {
    const sizes = [...common.matchAll(new RegExp('--rl-font-theory-' + name + ':(\\d+)px;', 'g'))].map(m => Number(m[1]));
    assert.deepEqual(sizes, [desktop,mobile], name);
    assert.ok(timing.includes('var(--rl-font-theory-' + name + ')'), name);
    assert.ok(stft.includes('var(--rl-font-theory-' + name + ')'), name);
  }
  assert.ok(qpsk.includes('figcaption{font-size:var(--rl-font-theory-caption)'));
  // An article's larger base font must not leak into its STFT controls.
  assert.match(stft, /\.stft-theory \.stft-lab\{font-size:var\(--rl-font-body\);line-height:1\.35\}/);
  assert.match(stft, /\.stft-theory \.stft-teaching-card\{font-size:var\(--rl-font-body\);line-height:1\.75\}/);
});

test('Offline STFT includes the same theory token block and component styles', () => {
  const common = read('src/styles.css');
  const html = read('public/spectra/IQScope_Spectrogram_STFT.html');
  const start = common.indexOf('/* Shared educational article typography;');
  const end = common.indexOf('.masthead{gap:20px;flex-wrap:wrap}', start);
  assert.ok(start >= 0 && end > start);
  const vars = common.slice(start,end).trim();
  const css = html.slice(html.indexOf('<style>'),html.indexOf('</style>'));
  assert.ok(css.includes(vars));
  assert.ok(css.includes(read('src/spectra/stft.css').trim()));
});
