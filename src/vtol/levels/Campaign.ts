import { PLATFORM_LEVEL } from './PlatformLevel.ts';
import { LANDING_LEVEL } from './LandingLevel.ts';
import { HOVERING_LEVEL } from './HoveringLevel.ts';
import type { LevelConfig } from './LevelConfig.ts';

export const CAMPAIGN_LEVELS: readonly LevelConfig[] = Object.freeze([HOVERING_LEVEL, LANDING_LEVEL]);
export function campaignLevel(id: unknown): LevelConfig | undefined {
    return CAMPAIGN_LEVELS.find(level => level.id === id) ?? (id === PLATFORM_LEVEL.id ? PLATFORM_LEVEL : undefined);
}
