export interface LoopClockState {
    readonly dt: number;
    readonly paused: boolean;
    readonly timeScale: number;
}

export interface LoopEngine<State extends { readonly clock: LoopClockState }> {
    getState(): State;
    update(dt: number): void;
    setPaused(paused: boolean): void;
    setTimeScale(value: number): void;
    reset(): void;
}

export interface LoopConfig {
    readonly maxFrameSeconds: number;
    readonly maxStepsPerFrame: number;
}

export interface FrameStats {
    readonly steps: number;
    readonly remainderSeconds: number;
    readonly discardedModelSeconds: number;
}

/** Внешний цикл: реальные секунды на входе, фиксированные шаги модели на выходе. */
export class SimulationLoop<State extends { readonly clock: LoopClockState }> {
    private remainder = 0;
    private readonly config: Readonly<LoopConfig>;
    private readonly engine: LoopEngine<State>;
    private readonly render: (state: State, frameSeconds: number) => void;

    constructor(
        engine: LoopEngine<State>,
        render: (state: State, frameSeconds: number) => void,
        config: LoopConfig = { maxFrameSeconds: 0.25, maxStepsPerFrame: 240 },
    ) {
        if (!Number.isFinite(config.maxFrameSeconds) || config.maxFrameSeconds <= 0
            || !Number.isSafeInteger(config.maxStepsPerFrame) || config.maxStepsPerFrame <= 0) {
            throw new RangeError('Invalid loop configuration');
        }
        this.config = Object.freeze({ ...config });
        this.engine = engine;
        this.render = render;
    }

    frame(elapsedSeconds: number): FrameStats {
        if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) {
            throw new RangeError('Invalid frame interval');
        }
        const frameSeconds = Math.min(elapsedSeconds, this.config.maxFrameSeconds);
        let state = this.engine.getState();
        let steps = 0;
        let discardedModelSeconds = 0;
        if (!state.clock.paused) {
            const { dt, timeScale } = state.clock;
            if (!Number.isFinite(dt) || dt <= 0 || !Number.isFinite(timeScale) || timeScale <= 0) {
                throw new RangeError('Invalid model clock');
            }
            discardedModelSeconds = (elapsedSeconds - frameSeconds) * timeScale;
            this.remainder += frameSeconds * timeScale;
            const epsilon = dt * 1e-9;
            while (this.remainder + epsilon >= dt && steps < this.config.maxStepsPerFrame) {
                this.engine.update(dt);
                this.remainder = Math.max(0, this.remainder - dt);
                steps++;
                state = this.engine.getState();
                if (state.clock.paused) break;
            }
            // Не накапливать долг на следующих кадрах при перегрузке или остановке.
            if (state.clock.paused) {
                discardedModelSeconds += this.remainder;
                this.remainder = 0;
            } else if (this.remainder + epsilon >= dt) {
                const dropped = Math.floor((this.remainder + epsilon) / dt) * dt;
                discardedModelSeconds += dropped;
                this.remainder = Math.max(0, this.remainder - dropped);
            }
        }
        this.render(state, frameSeconds);
        return { steps, remainderSeconds: this.remainder, discardedModelSeconds };
    }

    setPaused(paused: boolean): void {
        this.engine.setPaused(paused);
    }

    setTimeScale(value: number): void {
        this.engine.setTimeScale(value);
    }

    reset(): void {
        this.engine.reset();
        this.remainder = 0;
    }
}
