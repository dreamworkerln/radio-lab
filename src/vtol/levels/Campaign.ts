import { SHAFT_LEVEL } from './ShaftLevel.ts';
import { TAKEOFF_LEVEL } from './TakeoffLevel.ts';
import { PLATFORM_LEVEL } from './PlatformLevel.ts';
import { LANDING_LEVEL } from './LandingLevel.ts';
import { HOVERING_LEVEL } from './HoveringLevel.ts';
import type { LevelConfig } from './LevelConfig.ts';

export const CAMPAIGN_LEVELS: readonly LevelConfig[] = Object.freeze([HOVERING_LEVEL, LANDING_LEVEL, PLATFORM_LEVEL, TAKEOFF_LEVEL, SHAFT_LEVEL]);
export function campaignLevel(id: unknown): LevelConfig | undefined {
    return CAMPAIGN_LEVELS.find(level => level.id === id);
}
