import test from 'node:test';
import assert from 'node:assert/strict';
import { mountTeaching, teachingFigure } from '../src/spectra/stft-teaching.mjs';

test('All STFT illustrations are self contained finite SVGs',()=>{
  const keys=['01_spectrogram','02_tabs','03_stft','04_bins','05_comparison','06_hop','07_hann','hann_application','08_response','09_contrast','10_tiles','11_atomic','12_lod','13_sparse','14_architecture','15_lora','iq_band','memory','prefetch'];
  for(const key of keys){
    const svg=teachingFigure(key);
    assert.match(svg,/^<svg /,key);
    assert.doesNotMatch(svg,/NaN|Infinity|undefined/,key);
    assert.match(svg,/<\/svg>$/,key);
  }
  assert.match(teachingFigure('12_lod'),/MAX/);
  assert.match(teachingFigure('10_tiles'),/тайлы 3–6/);
});
function mock(name){
  const controls={},nodes={},listeners={};let html='';
  const el={dataset:{stftDemo:name},set innerHTML(value){html=value;
    for(const m of html.matchAll(/<select data-k="([^"]+)">[\s\S]*?<option value="([^"]+)"/g))controls[m[1]]={value:m[2]};
    for(const m of html.matchAll(/<input data-k="([^"]+)" type="range" min="([^"]+)" max="([^"]+)" value="([^"]+)"/g))controls[m[1]]={min:Number(m[2]),max:Number(m[3]),value:m[4]};
  },get innerHTML(){return html},querySelector(s){const m=s.match(/^\[data-k="([^"]+)"\]$/);if(m)return controls[m[1]];return nodes[s]??=( {innerHTML:'',textContent:''});},querySelectorAll(){return []},addEventListener(k,f){listeners[k]=f}};
  mountTeaching({querySelectorAll:s=>s==='[data-stft-demo]'?[el]:[]});
  return {change(k,v){controls[k].value=String(v);listeners.input({target:{dataset:{k}}})}, get plot(){return nodes['.stft-vector'].innerHTML},get metrics(){return nodes['.stft-teaching-metrics'].innerHTML}};
}
test('FFT/Hop visualisation and metrics change with control input',()=>{
  const d=mock('window'),before=d.plot;
  assert.match(before,/FFT 0 · 0–255/);
  assert.match(before,/FFT 1 · 64–319/);
  assert.match(before,/FFT 2 · 128–383/);
  assert.match(before,/Номер отсчёта I\/Q/);
  assert.doesNotMatch(d.metrics,/float32|Кадров\/с/);
  d.change('hop',128);
  assert.notEqual(d.plot,before);assert.match(d.metrics,/50%/);
  assert.match(d.plot,/FFT 1 · 128–383/);
  d.change('hop',1);
  assert.match(d.plot,/FFT 2 · 2–257/);
  d.change('hop',256);
  assert.match(d.metrics,/0%/);
  assert.match(d.plot,/FFT 2 · 512–767/);
});
test('contrast, averaging and LoRa controls update plots',()=>{
  const c=mock('contrast'),before=c.plot;c.change('low',-60);assert.notEqual(c.plot,before);
  const m=mock('max');m.change('g',16);m.change('p',16);assert.match(m.metrics,/100%/);assert.match(m.metrics,/Mean<\/small><strong>0 dB/);
  const l=mock('lora'),prior=l.plot;l.change('sf',7);assert.notEqual(l.plot,prior);assert.match(l.plot,/SF7/);
});

test('Original diagram details and article placement are preserved',()=>{
  assert.match(teachingFigure('01_spectrogram'),/Время, мс/);
  assert.match(teachingFigure('02_tabs'),/IIqDataSource/);
  assert.match(teachingFigure('memory'),/114,437 ГиБ/);
  assert.match(teachingFigure('memory'),/1,788 ГиБ/);
  assert.match(teachingFigure('13_sparse'),/Импульс попал в кадр между выборками/);
  assert.match(teachingFigure('14_architecture'),/StftLodEngine/);
  assert.match(teachingFigure('hann_application'),/× Hann/);
});
