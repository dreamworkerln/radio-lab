import type { LevelConfig } from './LevelConfig.ts';

export const PLATFORM_LEVEL = Object.freeze({
    id: 'platform-03',
    number: 3,
    axes: ['vert', 'hor'] as const,
    title: 'Landing on Platform',
    route: 'platform/',
    description: 'Два PID-регулятора. Перемещение на 20 м вправо и посадка в зону 3 × 0,2 м.',
    subtitle: 'Стабилизация двух координат',
    approach: 'lower',
    environment: Object.freeze({ groundY: 0 }),
    initial: Object.freeze({ centerHeight: 10, velocity: 0 }),
    horizontal: Object.freeze({ initialX: -20, initialVelocity: 0, target: 0, tolerance: 1.5 }),
    lidar: Object.freeze({ kind: 'single-beam' }),
    target: 0.5,
    scene: Object.freeze([{ kind: 'hold-zone' } as const]),
    objective: Object.freeze({ kind: 'hold-position', tolerance: 0.1, holdSeconds: 5 }),
    failure: Object.freeze({ impactLimit: 600 }),
    // Временные пороги до пользовательской оценки сложности.
    medals: Object.freeze({ goldSeconds: 12, silverSeconds: 17 }),
    durationSeconds: 30,
} as const satisfies LevelConfig);
