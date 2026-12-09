import type { LevelConfig } from './LevelConfig.ts';

export const SHAFT_LEVEL = Object.freeze({
    id: 'shaft-05',
    number: 5,
    axes: ['vert','hor'] as const,
    title: 'Landing in Shaft',
    route: 'shaft/',
    description: 'Перемещение на 10 м вправо и посадка на дно шахты шириной 2 м и глубиной 10 м.',
    subtitle: 'Посадка в шахту с физическими стенками',
    approach: 'lower',
    environment: Object.freeze({ groundY: 0, terrain: Object.freeze({ points: Object.freeze([
        Object.freeze({x:9,y:0}),Object.freeze({x:9,y:-10}),
        Object.freeze({x:11,y:-10}),Object.freeze({x:11,y:0}),
    ]) }) }),
    initial: Object.freeze({ centerHeight:10, velocity:0 }),
    horizontal: Object.freeze({ initialX:0, initialVelocity:0, target:10, tolerance:0.5 }),
    lidar: Object.freeze({ kind:'single-beam' }),
    target: -9.5,
    scene: Object.freeze([{kind:'hold-zone'} as const]),
    objective: Object.freeze({kind:'hold-position',tolerance:0.1,holdSeconds:5}),
    failure: Object.freeze({impactLimit:600}),
    // Временные пороги до пользовательской оценки.
    medals: Object.freeze({goldSeconds:12,silverSeconds:20}),
    durationSeconds:30,
} as const satisfies LevelConfig);
