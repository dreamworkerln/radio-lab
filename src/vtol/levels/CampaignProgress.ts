import { CAMPAIGN_LEVELS } from './Campaign.ts';
import { medalForVictory, MEDAL_RANK, type Medal } from './Medals.ts';
import type { LevelConfig } from './LevelConfig.ts';
export interface LevelProgress { readonly medal: Medal; readonly bestTime: number }
export type CampaignProgress = Readonly<Record<string, LevelProgress>>;
export const CAMPAIGN_PROGRESS_KEY = 'radio-lab.vtol.campaign-progress.v1';

export function normalizeCampaignProgress(value: unknown): CampaignProgress {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return {};
    const source = value as Record<string, unknown>;
    const result: Record<string, LevelProgress> = {};
    for (const level of CAMPAIGN_LEVELS) {
        const item = source[level.id];
        if (item === null || typeof item !== 'object') continue;
        const entry = item as Record<string, unknown>;
        if (typeof entry.bestTime !== 'number' || !Number.isFinite(entry.bestTime) || entry.bestTime < 0 || entry.bestTime > level.durationSeconds
            || (entry.medal !== 'gold' && entry.medal !== 'silver' && entry.medal !== 'bronze')) continue;
        // Медаль соответствует действующим порогам уровня после изменения сложности.
        result[level.id] = { medal: medalForVictory(entry.bestTime, level.medals), bestTime: entry.bestTime };
    }
    return result;
}
export function withVictory(progress: CampaignProgress, level: LevelConfig, seconds: number): CampaignProgress {
    if (!Number.isFinite(seconds) || seconds < 0 || seconds > level.durationSeconds) throw new RangeError('Invalid victory time');
    const medal = medalForVictory(seconds, level.medals);
    const previous = progress[level.id];
    const next = { medal: previous && MEDAL_RANK[previous.medal] > MEDAL_RANK[medal] ? previous.medal : medal,
        bestTime: previous ? Math.min(previous.bestTime, seconds) : seconds };
    if (previous?.medal === next.medal && previous.bestTime === next.bestTime) return progress;
    return { ...progress, [level.id]: next };
}
export function loadCampaignProgress(): CampaignProgress {
    try { return normalizeCampaignProgress(JSON.parse(localStorage.getItem(CAMPAIGN_PROGRESS_KEY) ?? 'null')); }
    catch { return {}; }
}
export function saveVictory(level: LevelConfig, seconds: number): boolean {
    try {
        const progress = loadCampaignProgress();
        const next = withVictory(progress, level, seconds);
        if (next !== progress) localStorage.setItem(CAMPAIGN_PROGRESS_KEY, JSON.stringify(next));
        return true;
    } catch { return false; }
}
export function resetCampaignProgress(): boolean {
    try { localStorage.removeItem(CAMPAIGN_PROGRESS_KEY); return true; }
    catch { return false; }
}
