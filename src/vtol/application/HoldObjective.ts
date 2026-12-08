import { containsTarget, holdRegion, type ObjectiveConfig } from '../levels/LevelConfig.ts';

/** Игровая оценка удержания центра в заданной области. Не управляет физикой или PID. */
export interface HoldRules {
    readonly kind?: ObjectiveConfig['kind'];
    readonly tolerance: number;
    readonly holdTicks: number;
    readonly horizontal?: { readonly target: number; readonly tolerance: number };
}
export interface HoldProgress {
    readonly enteredTick: number | null;
    readonly heldTicks: number;
    readonly passed: boolean;
}
export const EMPTY_HOLD: HoldProgress = Object.freeze({ enteredTick: null, heldTicks: 0, passed: false });

/** Отсчёт начинается с первого наблюдения внутри допуска; выход сбрасывает счётчик. */
export function observeHold(previous: HoldProgress, tick: number, value: number, target: number, rules: HoldRules, actualX?: number): HoldProgress {
    if (!Number.isSafeInteger(tick) || tick < 0 || !Number.isFinite(value) || !Number.isFinite(target)
        || !Number.isFinite(rules.tolerance) || rules.tolerance < 0 || !Number.isSafeInteger(rules.holdTicks) || rules.holdTicks <= 0) {
        throw new RangeError('Invalid hold observation');
    }
    if (rules.horizontal && (!Number.isFinite(actualX) || !Number.isFinite(rules.horizontal.target)
        || !Number.isFinite(rules.horizontal.tolerance) || rules.horizontal.tolerance < 0)) throw new RangeError('Invalid horizontal hold observation');
    const region = holdRegion(target, rules.tolerance, rules.horizontal, rules.kind);
    if (previous.passed) return previous;
    if (!containsTarget(region, value, actualX)) return EMPTY_HOLD;
    const enteredTick = previous.enteredTick ?? tick;
    const heldTicks = Math.min(rules.holdTicks, tick - enteredTick);
    return Object.freeze({ enteredTick, heldTicks, passed: heldTicks === rules.holdTicks });
}
