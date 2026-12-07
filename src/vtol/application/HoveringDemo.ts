import { SimulationEngine, type SimulationState } from '../simulation/SimulationEngine.ts';

/** Временные параметры изолированной графической демонстрации, не параметры уровня. */
export const DEMO_CONFIG = Object.freeze({
    clock: Object.freeze({ dt: 0.01 }),
    plant: Object.freeze({ mass: 1, gravity: 8, drag: 0.1, radius: 0.5, groundY: 0 }),
});
const DEMO_TICKS = 500;

/** Одна короткая демонстрация движения учебного объекта; без регулятора. */
export class HoveringDemo {
    private readonly engine = new SimulationEngine(DEMO_CONFIG);

    getState(): SimulationState {
        return this.engine.getState();
    }

    get finished(): boolean {
        return this.getState().clock.tick >= DEMO_TICKS;
    }

    update(dt: number): void {
        const state = this.getState();
        if (state.clock.paused || this.finished) return;
        // Короткое фиксированное тестовое воздействие, затем свободное движение.
        this.engine.setForce(state.clock.tick < 50 ? 16 : 0);
        this.engine.update(dt);
        if (this.finished) {
            this.engine.setForce(0);
            this.engine.setPaused(true);
        }
    }

    setPaused(paused: boolean): void {
        if (paused || !this.finished) this.engine.setPaused(paused);
    }

    setTimeScale(value: number): void {
        this.engine.setTimeScale(value);
    }

    reset(): void {
        this.engine.reset();
    }
}
