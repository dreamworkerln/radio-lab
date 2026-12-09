import type { MedalRules } from './LevelConfig.ts';
export type Medal = 'gold' | 'silver' | 'bronze';
export const MEDAL_LABELS: Record<Medal, string> = { gold: 'Золото', silver: 'Серебро', bronze: 'Бронза' };
export const MEDAL_RANK: Record<Medal, number> = { gold: 3, silver: 2, bronze: 1 };

/** Только после WIN; сравнивается полное модельное время, без округления для GUI. */
export function medalForVictory(seconds: number, rules: MedalRules): Medal {
    if (!Number.isFinite(seconds) || seconds < 0 || !Number.isFinite(rules.goldSeconds)
        || !Number.isFinite(rules.silverSeconds) || rules.goldSeconds <= 0 || rules.goldSeconds > rules.silverSeconds) {
        throw new RangeError('Invalid medal time or rules');
    }
    if (rules.exclusive) return seconds < rules.goldSeconds ? 'gold' : seconds < rules.silverSeconds ? 'silver' : 'bronze';
    return seconds <= rules.goldSeconds ? 'gold' : seconds <= rules.silverSeconds ? 'silver' : 'bronze';
}
