import { magnitude, sub, type Vec2 } from '../simulation/math/Vec2.ts';
import type { TerrainConfig } from '../simulation/physics/TerrainGeometry.ts';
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
    readonly environment: { readonly groundY: number; readonly terrain?: TerrainConfig };
    readonly initial: VerticalInitialState;
    readonly lidar: LidarConfig;
    readonly target: number;
    readonly scene: readonly SceneElement[];
    readonly objective: ObjectiveConfig;
    readonly failure: { readonly impactLimit: number };
    readonly medals: MedalRules;
    readonly durationSeconds: number;
}
export type ObjectiveConfig = { readonly kind: 'hold-height' | 'hold-position' | 'hold-circle'; readonly tolerance: number; readonly holdSeconds: number };
export type SceneElement = { readonly kind: 'hold-band' | 'hold-zone' | 'hold-circle' };
export interface MedalRules {
    readonly goldSeconds: number;
    readonly silverSeconds: number;
    /** Строгие пороги золота и серебра; по умолчанию границы включительны. */
    readonly exclusive?: boolean;
}
export interface HoldBand {
    readonly min: number;
    readonly max: number;
    readonly horizontal?: { readonly min: number; readonly max: number };
    /** Центр в координатах X и высоты над опорой; радиальный допуск. */
    readonly circle?: { readonly center: Vec2; readonly radius: number };
}
export function holdBand(target: number, tolerance: number): HoldBand {
    return { min: target - tolerance, max: target + tolerance };
}
/** Расстояние от центра ховера до центра цели, а не до границы допуска. */
export function targetDistance(position: Vec2, target: Vec2): number {
    return magnitude(sub(target, position));
}
export function holdRegion(target: number, tolerance: number,
    horizontal?: { readonly target: number; readonly tolerance: number }, kind?: ObjectiveConfig['kind']): HoldBand {
    const band = { ...holdBand(target, tolerance), ...(horizontal ? { horizontal: holdBand(horizontal.target, horizontal.tolerance) } : {}) };
    if (kind !== 'hold-circle') return band;
    if (!horizontal || tolerance <= 0 || horizontal.tolerance !== tolerance) throw new RangeError('Invalid circular objective');
    return { ...band, circle: { center: { x: horizontal.target, y: target }, radius: tolerance } };
}
export function levelBand(level: LevelConfig): HoldBand | undefined {
    return level.scene.some(element => element.kind === 'hold-band' || element.kind === 'hold-zone' || element.kind === 'hold-circle')
        ? holdRegion(level.target, level.objective.tolerance, level.horizontal, level.objective.kind) : undefined;
}
export function containsTarget(band: HoldBand, height: number, x?: number): boolean {
    if (band.circle) return x !== undefined && targetDistance({ x, y: height }, band.circle.center) <= band.circle.radius;
    return containsHeight(band, height) && (!band.horizontal || (x !== undefined && containsHeight(band.horizontal, x)));
}

/** Включительные границы допустимой высоты центра над опорой. */
export function containsHeight(band: HoldBand, height: number): boolean {
    return height >= band.min && height <= band.max;
}
