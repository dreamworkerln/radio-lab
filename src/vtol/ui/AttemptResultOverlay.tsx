import type { AttemptEnd } from '../application/AttemptResult.ts';
import { MEDAL_LABELS, type Medal } from '../levels/Medals.ts';

export const ATTEMPT_LABELS: Record<AttemptEnd, { status: string; detail: string; style: string }> = {
    won: { status: 'WIN', detail: 'Задание выполнено', style: 'win' },
    timeout: { status: 'FAIL', detail: 'Время истекло', style: 'fail' },
    crashed: { status: 'FAIL', detail: 'Ховер разбился о поверхность', style: 'fail' },
    stopped: { status: 'STOP', detail: 'Попытка прервана', style: 'stop' },
};
export default function AttemptResultOverlay({ outcome, medal }: { outcome: Exclude<AttemptEnd, 'stopped'> | 'crashing'; medal?: Medal }) {
    const result = outcome === 'crashing' ? { status: 'CRASHED', detail: 'Превышен порог ускорения', style: 'crashing' } : ATTEMPT_LABELS[outcome];
    return <div className="vtol-attempt-overlay" data-result={result.style} data-testid="attempt-overlay" role="status">
        <strong>{result.status}</strong><span>{result.detail}</span>
        {outcome === 'won' && medal && <span className="vtol-win-medal" data-medal={medal} data-testid="win-medal">{MEDAL_LABELS[medal]}</span>}
    </div>;
}
