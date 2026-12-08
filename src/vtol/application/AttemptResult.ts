/** Причина завершения учебной попытки; отдельно от физической модели. */
export type AttemptEnd = 'won' | 'timeout' | 'crashed' | 'stopped';

export function stepAcceleration(previous: number, current: number, dt: number): number {
    return (current - previous) / dt;
}

/** Удар — переход из свободного движения на опору, не постоянное стояние на ней. */
export function impactExceeded(previous: { supported: boolean }, current: { supported: boolean }, acceleration: number, limit: number): boolean {
    return !previous.supported && current.supported && Math.abs(acceleration) >= limit;
}

/** Приоритет результата одинаков в Simulation и при проверке записи. */
export function evaluateAttempt(crashed: boolean, passed: boolean, tick: number, deadlineTick: number): AttemptEnd | null {
    return crashed ? 'crashed' : passed ? 'won' : tick >= deadlineTick ? 'timeout' : null;
}
