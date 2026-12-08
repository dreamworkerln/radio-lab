import type { LidarConfig } from '../simulation/sensors/Lidar.ts';
import type { VerticalInitialState } from '../simulation/physics/VerticalPlant.ts';

/** Конфигурация учебного уровня, независимая от GUI и исполнения модели. */
export interface LevelConfig {
    readonly id: string;
    readonly number: number;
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
export type ObjectiveConfig = { readonly kind: 'hold-height'; readonly tolerance: number; readonly holdSeconds: number };
export type SceneElement = { readonly kind: 'hold-band' };
export interface MedalRules {
    readonly goldSeconds: number;
    readonly silverSeconds: number;
}
export interface HoldBand {
    readonly min: number;
    readonly max: number;
}
export function holdBand(target: number, tolerance: number): HoldBand {
    return { min: target - tolerance, max: target + tolerance };
}
export function levelBand(level: LevelConfig): HoldBand | undefined {
    return level.scene.some(element => element.kind === 'hold-band')
        ? holdBand(level.target, level.objective.tolerance) : undefined;
}

/** Включительные границы допустимой высоты центра над опорой. */
export function containsHeight(band: HoldBand, height: number): boolean {
    return height >= band.min && height <= band.max;
}
