export interface ClockConfig {
    /** Фиксированный шаг модели, с. */
    readonly dt: number;
}

export interface ClockState {
    readonly time: number;
    readonly dt: number;
    readonly tick: number;
    readonly paused: boolean;
    readonly timeScale: number;
}

/** Часы без зависимости от браузерного времени. */
export class SimulationClock {
    readonly dt: number;
    private tick = 0;
    private paused = true;
    private timeScale = 1;

    constructor(config: ClockConfig) {
        if (!Number.isFinite(config.dt) || config.dt <= 0) {
            throw new RangeError('Invalid fixed time step');
        }
        this.dt = config.dt;
    }

    getState(): ClockState {
        return {
            time: this.tick * this.dt,
            dt: this.dt,
            tick: this.tick,
            paused: this.paused,
            timeScale: this.timeScale,
        };
    }

    setPaused(paused: boolean): void {
        this.paused = paused;
    }

    /** Множитель для внешнего цикла; не изменяет dt. */
    setTimeScale(value: number): void {
        if (![0.1, 0.25, 0.5, 1, 2, 5, 10].includes(value)) {
            throw new RangeError('Invalid time scale');
        }
        this.timeScale = value;
    }

    advance(): void {
        if (!this.paused) this.tick++;
    }

    reset(): void {
        this.tick = 0;
        this.paused = true;
    }
}
