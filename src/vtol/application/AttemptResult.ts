import { divide, sub, type Vec2 } from '../simulation/math/Vec2.ts';

/** Причина завершения учебной попытки; отдельно от физической модели. */
export type AttemptEnd = 'won' | 'timeout' | 'crashed' | 'stopped';

export function stepAcceleration(previous: number, current: number, dt: number): number {
    return (current - previous) / dt;
}

/** Фактическое ускорение за шаг, включая контакт и касательный импульс. */
export function stepAccelerationVector(previous: Vec2, current: Vec2, dt: number): Vec2 {
    return divide(sub(current, previous), dt);
}

/** Порог проверяется на протяжении всего контакта, включая шаг отрыва. */
export function impactExceeded(previous: { supported: boolean }, current: { supported: boolean }, acceleration: number, limit: number): boolean {
    return (previous.supported || current.supported) && Math.abs(acceleration) >= limit;
}

/** Приоритет результата одинаков в Simulation и при проверке записи. */
export function evaluateAttempt(crashTick: number | null, crashDelayTicks: number, passed: boolean, tick: number, deadlineTick: number): AttemptEnd | null {
    // Разрушение исключает WIN и обычный тайм-аут, пока продолжается отскок.
    if (crashTick !== null) return tick - crashTick >= crashDelayTicks ? 'crashed' : null;
    return passed ? 'won' : tick >= deadlineTick ? 'timeout' : null;
}
