import type { LevelConfig } from './LevelConfig.ts';

export const HOVERING_LEVEL = Object.freeze({
    id: 'hovering-01',
    axes: ['vert'] as const,
    number: 1,
    title: 'Hovering',
    route: 'hovering/',
    description: 'Вертикальный PID. Удержание высоты центра 10 м с допуском ±0,5 м в течение 5 с.',
    subtitle: 'Стабилизация заданного значения',
    approach: 'raise',
    environment: Object.freeze({ groundY: 0 }),
    initial: Object.freeze({ centerHeight: 0.5, velocity: 0 }),
    lidar: Object.freeze({ kind: 'single-beam' }),
    target: 10,
    scene: Object.freeze([{ kind: 'hold-band' } as const]),
    objective: Object.freeze({ kind: 'hold-height', tolerance: 0.5, holdSeconds: 5 }),
    failure: Object.freeze({ impactLimit: 600 }),
    medals: Object.freeze({ goldSeconds: 9, silverSeconds: 14 }),
    durationSeconds: 30,
} as const satisfies LevelConfig);
