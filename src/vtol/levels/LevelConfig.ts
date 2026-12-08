import type { LidarConfig } from '../simulation/sensors/Lidar.ts';
import type { VerticalInitialState } from '../simulation/physics/VerticalPlant.ts';

/** Конфигурация учебного уровня, независимая от GUI и исполнения модели. */
export interface LevelConfig {
    readonly id: string;
    readonly number: number;
    readonly axes: readonly ['vert'] | readonly ['vert', 'hor'];
    /** Горизонтальные параметры присутствуют только для активной оси Hor. */
    readonly horizontal?: { readonly initialX: number; readonly initialVelocity: number; readonly target: number; readonly tolerance: number };
    readonly title: string;
    readonly route: string;
    readonly description: string;
    readonly subtitle: string;
    /** Направление учебного перехода, используется только в формулировке задания. */
    readonly approach: 'raise' | 'lower';
    readonly environment: { readonly groundY: number };
    readonly initial: VerticalInitialState;
    readonly lidar: LidarConfig;
    readonly target: number;
    readonly scene: readonly SceneElement[];
    readonly objective: ObjectiveConfig;
    readonly failure: { readonly impactLimit: number };
    readonly medals: MedalRules;
    readonly durationSeconds: number;
}
export type ObjectiveConfig = { readonly kind: 'hold-height' | 'hold-position'; readonly tolerance: number; readonly holdSeconds: number };
export type SceneElement = { readonly kind: 'hold-band' | 'hold-zone' };
export interface MedalRules {
    readonly goldSeconds: number;
    readonly silverSeconds: number;
}
export interface HoldBand {
    readonly min: number;
    readonly max: number;
    readonly horizontal?: { readonly min: number; readonly max: number };
}
export function holdBand(target: number, tolerance: number): HoldBand {
    return { min: target - tolerance, max: target + tolerance };
}
export function levelBand(level: LevelConfig): HoldBand | undefined {
    return level.scene.some(element => element.kind === 'hold-band' || element.kind === 'hold-zone')
        ? { ...holdBand(level.target, level.objective.tolerance), ...(level.horizontal ? { horizontal: holdBand(level.horizontal.target, level.horizontal.tolerance) } : {}) } : undefined;
}

/** Включительные границы допустимой высоты центра над опорой. */
export function containsHeight(band: HoldBand, height: number): boolean {
    return height >= band.min && height <= band.max;
}
