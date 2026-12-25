import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const article = read('src/components/StftTheory.tsx');
const offline = read('public/spectra/Spectrogram_STFT.html');
const page = read('src/spectra/SpectraPage.tsx');
const capture = (source, pattern) => [...source.matchAll(pattern)].map(m => m[1]);

test('STFT is a standalone tutorial with sequential chapter numbers and valid links', () => {
  const chapters = capture(article, /<h2 id="stft-section-(\d+)">\d+\. /g);
  assert.deepEqual(chapters, Array.from({length: 12}, (_, i) => String(i+1)));
  assert.doesNotMatch(article + offline + page, /IQScope|Full Span|SpectrogramCanvas|TODO_007|GQRX|SX1278/i);
  for (const id of capture(article + page, /href="#(stft-[^"]+)"/g)) {
    assert.ok(article.includes('id="' + id + '"'), id);
  }
  assert.ok(page.includes('spectra/Spectrogram_STFT.html'));
  assert.match(article, /<h3 id="stft-lab-heading">12\.2\. Интерактивная лаборатория STFT<\/h3>/);
});

test('Offline STFT matches the article chapters, diagrams, models and mathematics', () => {
  const body = offline.slice(offline.indexOf('<article'), offline.indexOf('</article>'));
  for (const pattern of [
    /<h[23](?: [^>]*)?>([^<]+)<\/h[23]>/g,
    /data-stft-figure="([^"]+)"/g,
    /data-stft-demo="([^"]+)"/g,
    /Рисунок (\d+)\./g,
  ]) {
    assert.deepEqual(capture(body, pattern), capture(article, pattern));
  }
  const offlineTex = capture(body, /<annotation encoding="application\/x-tex">([\s\S]*?)<\/annotation>/g)
    .map(x => x.trim().replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
  const articleTex = capture(article, /tex=\{String\.raw`([\s\S]*?)`\}/g).map(x => x.trim());
  assert.deepEqual(offlineTex, articleTex);
  assert.deepEqual(capture(body, /data-stft-demo="([^"]+)"/g), ['window', 'contrast', 'max', 'lora']);
  assert.ok(body.includes('id="stft-lab"'));
  for (const id of capture(offline, /href="#(stft-[^"]+)"/g)) {
    assert.ok(body.includes('id="' + id + '"'), id);
  }
});
