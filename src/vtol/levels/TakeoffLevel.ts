import type { LevelConfig } from './LevelConfig.ts';

export const TAKEOFF_LEVEL = Object.freeze({
    id: 'takeoff-04',
    number: 4,
    axes: ['vert', 'hor'] as const,
    title: 'Takeoff and Hover',
    route: 'takeoff/',
    description: 'Взлёт с поверхности, перемещение на 30 м вправо и на 50 м вверх, удержание центра в круге радиусом 2 м.',
    subtitle: 'Взлёт и радиальное удержание позиции',
    approach: 'raise',
    environment: Object.freeze({ groundY: 0 }),
    initial: Object.freeze({ centerHeight: 0.5, velocity: 0 }),
    horizontal: Object.freeze({ initialX: 0, initialVelocity: 0, target: 30, tolerance: 2 }),
    lidar: Object.freeze({ kind: 'single-beam' }),
    target: 50.5,
    scene: Object.freeze([{ kind: 'hold-circle' } as const]),
    objective: Object.freeze({ kind: 'hold-circle', tolerance: 2, holdSeconds: 5 }),
    failure: Object.freeze({ impactLimit: 600 }),
    // Предварительные медали до оценки пользователем.
    medals: Object.freeze({ goldSeconds: 15, silverSeconds: 20 }),
    durationSeconds: 30,
} as const satisfies LevelConfig);
