import type { LevelConfig } from './LevelConfig.ts';

/** Инверсия первого скалярного задания на общей игровой модели. */
export const LANDING_LEVEL = Object.freeze({
    id: 'landing-02',
    axes: ['vert'] as const,
    number: 2,
    title: 'Landing',
    route: 'landing/',
    description: 'Вертикальный PID. Переход с высоты 10 м к коридору 0,4–0,6 м и удержание центра в течение 5 с.',
    subtitle: 'Удержание высоты у поверхности',
    approach: 'lower',
    environment: Object.freeze({ groundY: 0 }),
    initial: Object.freeze({ centerHeight: 10, velocity: 0 }),
    lidar: Object.freeze({ kind: 'single-beam' }),
    target: 0.5,
    scene: Object.freeze([{ kind: 'hold-band' } as const]),
    objective: Object.freeze({ kind: 'hold-height', tolerance: 0.1, holdSeconds: 5 }),
    failure: Object.freeze({ impactLimit: 600 }),
    medals: Object.freeze({ goldSeconds: 7, silverSeconds: 12 }),
    durationSeconds: 30,
} as const satisfies LevelConfig);
