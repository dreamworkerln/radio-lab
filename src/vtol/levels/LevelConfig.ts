/** Описание задания отдельно от физики и регулятора. */
export interface LevelConfig {
    readonly id: string;
    readonly number: number;
    readonly title: string;
    readonly target: number;
    readonly tolerance: number;
    readonly holdSeconds: number;
    readonly durationSeconds: number;
}
export interface HoldBand {
    readonly min: number;
    readonly max: number;
}
export function holdBand(target: number, tolerance: number): HoldBand {
    return { min: target - tolerance, max: target + tolerance };
}

/** Включительные границы допустимой высоты центра над опорой. */
export function containsHeight(band: HoldBand, height: number): boolean {
    return height >= band.min && height <= band.max;
}
