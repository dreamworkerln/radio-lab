import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import katex from 'katex';

for (const name of ['QpskTheory.tsx', 'TimingTheory.tsx', 'QpskTheoryPlots.tsx', 'OfdmTheory.tsx', 'PidTheory.tsx', 'VtolTheory.tsx', 'StftTheory.tsx']) {
  test('all TeX literals render: ' + name, () => {
    const source = readFileSync(new URL('../src/components/' + name, import.meta.url), 'utf8');
    const expressions = [...source.matchAll(/<(Formula|MathInline) tex=\{String\.raw`([^`]+)`\}/g)];
    assert.ok(expressions.length > 0, name);
    for (const [, component, tex] of expressions) {
      const html = katex.renderToString(tex, { displayMode: component === 'Formula', output: 'htmlAndMathml', throwOnError: true, trust: false, strict: 'ignore' });
      assert.match(html, /class="katex"/, tex);
      assert.match(html, /<math[ >]/, tex);
    }
    assert.equal(expressions.length, [...source.matchAll(/<(Formula|MathInline)\b/g)].length);
    assert.doesNotMatch(source, /<div className="theory-formula"/);
  });
}
