import type { LevelConfig } from './LevelConfig.ts';

export const HOVERING_LEVEL = Object.freeze({
    id: 'hovering-01',
    number: 1,
    title: 'Hovering',
    target: 10,
    tolerance: 0.5,
    holdSeconds: 5,
    durationSeconds: 30,
} as const satisfies LevelConfig);
