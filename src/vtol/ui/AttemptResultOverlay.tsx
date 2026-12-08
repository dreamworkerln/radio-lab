import type { AttemptEnd } from '../application/AttemptResult.ts';

export const ATTEMPT_LABELS: Record<AttemptEnd, { status: string; detail: string; style: string }> = {
    won: { status: 'WIN', detail: 'Задание выполнено', style: 'win' },
    timeout: { status: 'FAIL', detail: 'Время истекло', style: 'fail' },
    crashed: { status: 'FAIL', detail: 'Ховер разбился о поверхность', style: 'fail' },
    stopped: { status: 'STOP', detail: 'Попытка прервана', style: 'stop' },
};
export default function AttemptResultOverlay({ outcome }: { outcome: Exclude<AttemptEnd, 'stopped'> }) {
    const result = ATTEMPT_LABELS[outcome];
    return <div className="vtol-attempt-overlay" data-result={result.style} data-testid="attempt-overlay" role="status">
        <strong>{result.status}</strong><span>{result.detail}</span>
    </div>;
}
