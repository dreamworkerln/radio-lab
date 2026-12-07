import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import './math.css';

type Props = { tex: string };
function MathMarkup({ tex, displayMode }: Props & { displayMode: boolean }) {
  const html = useMemo(() => katex.renderToString(tex, {
    displayMode,
    output: 'htmlAndMathml',
    throwOnError: true,
    trust: false,
    strict: 'ignore',
  }), [tex, displayMode]);
  // Only developer-authored TeX is passed here. KaTeX trust is disabled.
  return <span className="radio-math" dangerouslySetInnerHTML={{ __html: html }} />;
}
export function MathInline({ tex }: Props) {
  return <MathMarkup tex={tex} displayMode={false} />;
}
export function Formula({ tex }: Props) {
  return <div className="theory-formula radio-math-block" tabIndex={0} role="region" aria-label="Математическая формула">
    <MathMarkup tex={tex} displayMode />
  </div>;
}
