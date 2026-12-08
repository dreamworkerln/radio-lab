import { PlanarPlant, type PlanarPlantConfig } from './PlanarPlant.ts';

/** Параметры одномерного учебного объекта над плоской опорой. */
export type VerticalPlantConfig = PlanarPlantConfig;
export interface VerticalInitialState {
    readonly centerHeight: number; // м над опорой
    readonly velocity: number; // м/с
}
export interface VerticalPlantState {
    readonly centerY: number; // м, центр кругового хитбокса и центр масс
    readonly velocity: number; // м/с
    readonly supported: boolean;
}

/** Одномерный адаптер общей физики; горизонтальная ось неподвижна. */
export class VerticalPlant {
    readonly config: Readonly<VerticalPlantConfig>;
    private readonly plant: PlanarPlant;

    constructor(config: VerticalPlantConfig, initial: VerticalInitialState = { centerHeight: config.radius, velocity: 0 }) {
        this.plant = new PlanarPlant(config, { centerX: 0, centerHeight: initial.centerHeight, velocity: { x: 0, y: initial.velocity } }, false);
        this.config = this.plant.config;
    }
    getState(): VerticalPlantState {
        const state = this.plant.getState();
        return { centerY: state.position.y, velocity: state.velocity.y, supported: state.supported };
    }
    /** dt — с; force — внешняя учебная сила, Н, положительная вверх. */
    update(dt: number, force: number): void { this.plant.update(dt, { x: 0, y: force }); }
    reset(): void { this.plant.reset(); }
}
