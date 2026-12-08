/** Геометрия неподвижной плоской учебной сцены Hovering, в метрах. */
export interface HoveringGeometry {
    readonly centerY: number;
    readonly radius: number;
    readonly groundY: number;
}

/** Единственное измерение направлено вертикально вниз (0°). */
export type LidarDistances = readonly [number];

/** Идеализированный однолучевой датчик для учебной сцены Hovering. */
export interface LidarConfig { readonly kind: 'single-beam' }
export interface ILidar {
    update(dt: number): void;
    getDistances(): LidarDistances | null;
    reset(): void;
}

export class Lidar implements ILidar {
    private distances: LidarDistances | null = null;
    private readonly readGeometry: () => HoveringGeometry;

    constructor(readGeometry: () => HoveringGeometry) {
        this.readGeometry = readGeometry;
    }

    /** dt — шаг модельного времени в секундах. Измерение пока мгновенное. */
    update(dt: number): void {
        if (!Number.isFinite(dt) || dt < 0) {
            throw new RangeError('Invalid model time step');
        }
        if (dt === 0) return;

        const { centerY, radius, groundY } = this.readGeometry();
        if (![centerY, radius, groundY].every(Number.isFinite) || radius <= 0) {
            throw new RangeError('Invalid hovering geometry');
        }

        // Начало луча — нижняя точка хитбокса. Измеряется зазор, не высота центра.
        // Отрицательное значение означает пересечение плоскости хитбоксом.
        this.distances = Object.freeze([centerY - groundY - radius] as const);
    }

    getDistances(): LidarDistances | null {
        return this.distances;
    }

    reset(): void {
        this.distances = null;
    }
}

/** Только реализованный однолучевой тип; новые реализации добавляются здесь. */
export function createLidar(config: LidarConfig, readGeometry: () => HoveringGeometry): ILidar {
    if (config.kind !== 'single-beam') throw new RangeError('Unsupported lidar type');
    return new Lidar(readGeometry);
}
