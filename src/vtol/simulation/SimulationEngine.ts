import { SimulationClock, type ClockConfig, type ClockState } from './SimulationClock.ts';
import { VerticalPlant, type VerticalPlantConfig, type VerticalPlantState, type VerticalInitialState } from './physics/VerticalPlant.ts';
import { createLidar, type ILidar, type LidarConfig, type LidarDistances } from './sensors/Lidar.ts';

export interface SimulationConfig {
    readonly clock: ClockConfig;
    readonly plant: VerticalPlantConfig;
    readonly initial?: VerticalInitialState;
    readonly lidar?: LidarConfig;
}

export interface SimulationState {
    readonly clock: ClockState;
    readonly plant: VerticalPlantState;
    readonly distances: LidarDistances | null;
    readonly force: number; // Н
}

/** Изолированный учебный стенд Hovering; не содержит GUI и PID. */
export class SimulationEngine {
    private readonly clock: SimulationClock;
    private readonly plant: VerticalPlant;
    private readonly lidar: ILidar;
    private force = 0;

    constructor(config: SimulationConfig) {
        this.clock = new SimulationClock(config.clock);
        this.plant = new VerticalPlant(config.plant, config.initial);
        this.lidar = createLidar(config.lidar ?? { kind: 'single-beam' }, () => ({
            centerY: this.plant.getState().centerY,
            radius: this.plant.config.radius,
            groundY: this.plant.config.groundY,
        }));
    }

    getState(): SimulationState {
        return {
            clock: this.clock.getState(),
            plant: this.plant.getState(),
            distances: this.lidar.getDistances(),
            force: this.force,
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

    /** Один фиксированный шаг; внешний цикл определяет число шагов на кадр. */
    update(dt: number): void {
        if (dt !== this.clock.dt) throw new RangeError('Expected fixed time step');
        if (this.clock.getState().paused) return;
        this.plant.update(dt, this.force);
        this.lidar.update(dt);
        this.clock.advance();
    }

    reset(): void {
        this.plant.reset();
        this.lidar.reset();
        this.clock.reset();
        this.force = 0;
    }
}
