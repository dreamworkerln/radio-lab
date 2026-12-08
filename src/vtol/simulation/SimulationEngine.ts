import { SimulationClock, type ClockConfig, type ClockState } from './SimulationClock.ts';
import { VerticalPlant, type VerticalPlantConfig, type VerticalPlantState, type VerticalInitialState } from './physics/VerticalPlant.ts';
import { PlanarPlant } from './physics/PlanarPlant.ts';
import { createLidar, type ILidar, type LidarConfig, type LidarDistances } from './sensors/Lidar.ts';

export interface SimulationConfig {
    readonly clock: ClockConfig;
    readonly plant: VerticalPlantConfig;
    readonly initial?: VerticalInitialState;
    readonly horizontal?: { readonly centerX: number; readonly velocity: number };
    readonly lidar?: LidarConfig;
}

export interface SimulationState {
    readonly clock: ClockState;
    readonly plant: VerticalPlantState;
    readonly distances: LidarDistances | null;
    readonly force: number; // Н
    readonly horizontal?: { readonly centerX: number; readonly velocity: number; readonly force: number };
}

/** Изолированный учебный стенд Hovering; не содержит GUI и PID. */
export class SimulationEngine {
    private readonly clock: SimulationClock;
    private readonly plant: VerticalPlant | PlanarPlant;
    private readonly lidar: ILidar;
    private force = 0;
    private horizontalForce = 0;

    constructor(config: SimulationConfig) {
        this.clock = new SimulationClock(config.clock);
        this.plant = config.horizontal ? new PlanarPlant(config.plant, {
            centerX: config.horizontal.centerX, centerHeight: config.initial?.centerHeight ?? config.plant.radius,
            velocity: { x: config.horizontal.velocity, y: config.initial?.velocity ?? 0 },
        }) : new VerticalPlant(config.plant, config.initial);
        this.lidar = createLidar(config.lidar ?? { kind: 'single-beam' }, () => ({
            centerY: this.verticalState().centerY,
            radius: this.plant.config.radius,
            groundY: this.plant.config.groundY,
        }));
    }

    private verticalState(): VerticalPlantState {
        if (this.plant instanceof VerticalPlant) return this.plant.getState();
        const state = this.plant.getState();
        return { centerY: state.position.y, velocity: state.velocity.y, supported: state.supported };
    }

    getState(): SimulationState {
        const planar = this.plant instanceof PlanarPlant ? this.plant.getState() : null;
        return {
            clock: this.clock.getState(),
            plant: planar ? { centerY: planar.position.y, velocity: planar.velocity.y, supported: planar.supported } : this.verticalState(),
            distances: this.lidar.getDistances(),
            force: this.force,
            ...(planar ? { horizontal: { centerX: planar.position.x, velocity: planar.velocity.x, force: this.horizontalForce } } : {}),
        };
    }

    setPaused(paused: boolean): void {
        this.clock.setPaused(paused);
    }

    setTimeScale(value: number): void {
        this.clock.setTimeScale(value);
    }

    /** Внешнее воздействие для отладки учебной модели. */
    setForce(force: number): void {
        if (!Number.isFinite(force)) throw new RangeError('Invalid force');
        this.force = force;
    }

    setHorizontalForce(force: number): void {
        if (!(this.plant instanceof PlanarPlant) || !Number.isFinite(force)) throw new RangeError('Invalid horizontal force');
        this.horizontalForce = force;
    }

    /** Один фиксированный шаг; внешний цикл определяет число шагов на кадр. */
    update(dt: number): void {
        if (dt !== this.clock.dt) throw new RangeError('Expected fixed time step');
        if (this.clock.getState().paused) return;
        if (this.plant instanceof PlanarPlant) this.plant.update(dt, { x: this.horizontalForce, y: this.force });
        else this.plant.update(dt, this.force);
        this.lidar.update(dt);
        this.clock.advance();
    }

    reset(): void {
        this.plant.reset();
        this.lidar.reset();
        this.clock.reset();
        this.force = 0;
        this.horizontalForce = 0;
    }
}
