import { PidController, type PidGains, type PidState } from '../../lib/PidController.ts';
import { SimulationEngine, type SimulationState } from '../simulation/SimulationEngine.ts';

/** Временные параметры стационарного учебного стенда, не параметры уровня. */
export const DEMO_CONFIG = Object.freeze({
    clock: Object.freeze({ dt: 0.01 }),
    plant: Object.freeze({ mass: 1, gravity: 8, drag: 0.1, radius: 0.5, groundY: 0 }),
});
export const DEMO_TARGET = 1;
export const DEMO_DURATION_SECONDS = 20;
const DEMO_TICKS = Math.round(DEMO_DURATION_SECONDS / DEMO_CONFIG.clock.dt);

export interface PidSample {
    readonly time: number;
    readonly measured: number;
    readonly gains: PidGains;
    readonly state: PidState;
}

export interface HoveringDemoState extends SimulationState {
    readonly target: number;
    readonly pid: PidSample | null;
    readonly finished: boolean;
}

/** Учебный эксперимент с одной вертикальной координатой над плоской опорой. */
export class HoveringDemo {
    private readonly engine = new SimulationEngine(DEMO_CONFIG);
    private readonly controller: PidController;
    private sample: PidSample | null = null;

    constructor(gains: PidGains = { kp: 0, ki: 0, kd: 0 }) {
        this.controller = new PidController(gains);
    }

    getState(): HoveringDemoState {
        const state = this.engine.getState();
        return { ...state, target: DEMO_TARGET, pid: this.sample, finished: state.clock.tick >= DEMO_TICKS };
    }

    get finished(): boolean {
        return this.getState().finished;
    }

    setGains(gains: PidGains): void {
        this.controller.setGains(gains);
    }

    getGains(): PidGains {
        return this.controller.getGains();
    }

    update(dt: number): void {
        const state = this.getState();
        if (state.clock.paused || state.finished) return;
        if (dt !== state.clock.dt) throw new RangeError('Expected fixed time step');
        // В начальной геометрии объект находится на опоре; первый зазор равен нулю.
        const measured = state.distances?.[0] ?? 0;
        const pid = this.controller.update(dt, state.target - measured);
        this.sample = Object.freeze({ time: state.clock.time, measured, gains: this.getGains(), state: pid });
        this.engine.setForce(pid.output);
        this.engine.update(dt);
        if (this.finished) this.engine.setPaused(true);
    }

    setPaused(paused: boolean): void {
        if (paused || !this.finished) this.engine.setPaused(paused);
    }

    setTimeScale(value: number): void {
        this.engine.setTimeScale(value);
    }

    reset(): void {
        this.engine.reset();
        this.controller.reset();
        this.sample = null;
    }
}
