import { PidController, type PidGains, type PidState } from '../../lib/PidController.ts';
import { SimulationEngine, type SimulationState } from '../simulation/SimulationEngine.ts';
import { FlightRecorder } from '../recorder/FlightRecorder.ts';
import { HOVER_OBJECT_CONFIG } from '../simulation/physics/HoverObjectConfig.ts';
import { impactExceeded, stepAcceleration, type AttemptEnd } from './AttemptResult.ts';
import { HOVERING_LEVEL } from '../levels/HoveringLevel.ts';
import { EMPTY_HOLD, observeHold, type HoldRules, type HoldProgress } from './HoldObjective.ts';
import { Actuator, OutputScaler, SaturationLimiter, type ActuationSample } from '../../lib/Actuator.ts';

/** Параметры стационарной учебной модели; игровые правила заданы отдельно. */
export const DEMO_CONFIG = Object.freeze({
    clock: Object.freeze({ dt: 0.01 }),
    plant: Object.freeze({ mass: HOVER_OBJECT_CONFIG.mass, gravity: HOVER_OBJECT_CONFIG.gravity, drag: HOVER_OBJECT_CONFIG.drag, radius: HOVER_OBJECT_CONFIG.radius, groundY: HOVER_OBJECT_CONFIG.groundY }),
});
export const DEMO_MAX_FORCE = HOVER_OBJECT_CONFIG.effortRatio * DEMO_CONFIG.plant.mass * DEMO_CONFIG.plant.gravity;
// Совместимые имена для существующих потребителей; источник значений — уровень.
export const DEMO_TARGET = HOVERING_LEVEL.target;
export const DEMO_DURATION_SECONDS = HOVERING_LEVEL.durationSeconds;
const DEMO_TICKS = Math.round(DEMO_DURATION_SECONDS / DEMO_CONFIG.clock.dt);
export const HOVERING_OBJECTIVE = Object.freeze({ id: HOVERING_LEVEL.id, tolerance: HOVERING_LEVEL.tolerance, holdTicks: Math.round(HOVERING_LEVEL.holdSeconds / DEMO_CONFIG.clock.dt), durationSeconds: HOVERING_LEVEL.durationSeconds });

export interface PidSample {
    readonly time: number;
    /** Высота центра над опорой, восстановленная из измеренного зазора. */
    readonly measured: number;
    readonly gains: PidGains;
    readonly state: PidState;
    /** Телеметрия исполнительного механизма. */
    readonly actuation: ActuationSample;
}

export interface RecordingMetadata {
    readonly config: typeof DEMO_CONFIG;
    readonly target: number;
    readonly initialGains: PidGains;
    readonly heightReference: 'center';
    readonly lidarReference: 'hitbox-bottom';
    readonly actuatorMaxForce: number;
    readonly impactLimit: number;
    readonly objective: HoldRules & { readonly id: 'hovering-01'; readonly durationSeconds: number };
}

export interface HoveringDemoState extends SimulationState {
    readonly target: number;
    readonly pid: PidSample | null;
    readonly finished: boolean;
    /** Ускорение за завершённый шаг модели, включая контакт. */
    readonly acceleration: number;
    readonly outcome: AttemptEnd | null;
    readonly objective: HoldProgress;
}

/** Учебный эксперимент с одной вертикальной координатой над плоской опорой. */
export class HoveringDemo {
    private readonly engine = new SimulationEngine(DEMO_CONFIG);
    private readonly controller: PidController;
    private readonly scaler = new OutputScaler(DEMO_MAX_FORCE);
    private readonly limiter = new SaturationLimiter();
    private readonly actuator = new Actuator(DEMO_MAX_FORCE);
    private sample: PidSample | null = null;
    private objective = EMPTY_HOLD;
    readonly recorder = new FlightRecorder<HoveringDemoState, RecordingMetadata>(30_001, 1, true);
    private outcome: AttemptEnd | null = null;
    private acceleration = 0;
    private recordingStarted = false;

    constructor(gains: PidGains = { kp: 0, ki: 0, kd: 0 }) {
        this.controller = new PidController(gains);
    }

    getState(): HoveringDemoState {
        const state = this.engine.getState();
        return { ...state, target: DEMO_TARGET, pid: this.sample, objective: this.objective, acceleration: this.acceleration, outcome: this.outcome, finished: this.outcome !== null };
    }

    get finished(): boolean {
        return this.getState().finished;
    }

    setGains(gains: PidGains): void {
        const before = this.controller.getGains();
        this.controller.setGains(gains);
        const after = this.controller.getGains();
        if (before.kp !== after.kp || before.ki !== after.ki || before.kd !== after.kd) {
            this.recorder.event('settings', { gains: after });
        }
    }

    getGains(): PidGains {
        return this.controller.getGains();
    }

    update(dt: number): void {
        const state = this.getState();
        if (state.clock.paused || state.finished) return;
        if (dt !== state.clock.dt) throw new RangeError('Expected fixed time step');
        // Лидар измеряет зазор от нижней точки; регулятор использует высоту центра.
        // До первого измерения известна начальная геометрия стоящего на опоре объекта.
        const measured = (state.distances?.[0] ?? 0) + DEMO_CONFIG.plant.radius;
        const pid = this.controller.update(dt, state.target - measured);
        const rawCommand = this.scaler.toPercent(pid.output);
        const limited = this.limiter.limit(rawCommand);
        const actualForce = this.actuator.output(limited.command);
        const actuation = Object.freeze({ rawCommand, ...limited, actualForce });
        this.sample = Object.freeze({ time: state.clock.time, measured, gains: this.getGains(), state: pid, actuation });
        this.engine.setForce(actualForce);
        this.engine.update(dt);
        const observation = this.engine.getState();
        const actual = observation.plant.centerY - DEMO_CONFIG.plant.groundY;
        this.acceleration = stepAcceleration(state.plant.velocity, observation.plant.velocity, dt);
        this.objective = observeHold(this.objective, observation.clock.tick, actual, DEMO_TARGET, HOVERING_OBJECTIVE);
        this.outcome = impactExceeded(state.plant, observation.plant, this.acceleration, HOVER_OBJECT_CONFIG.impactLimit)
            ? 'crashed' : this.objective.passed ? 'won' : observation.clock.tick >= DEMO_TICKS ? 'timeout' : null;
        if (this.outcome) this.engine.setPaused(true);
        this.recorder.append(this.getState());
        if (this.outcome) this.recorder.finish(this.outcome);
    }

    setPaused(paused: boolean): void {
        const before = this.getState();
        if (before.finished || before.clock.paused === paused) return;
        this.engine.setPaused(paused);
        if (!paused && !this.recordingStarted) {
            this.recordingStarted = true;
            this.recorder.start(this.getState(), { config: DEMO_CONFIG, target: DEMO_TARGET, initialGains: this.getGains(), heightReference: 'center', lidarReference: 'hitbox-bottom', actuatorMaxForce: DEMO_MAX_FORCE, impactLimit: HOVER_OBJECT_CONFIG.impactLimit, objective: HOVERING_OBJECTIVE });
        } else {
            this.recorder.event(paused ? 'pause' : 'resume');
        }
    }

    setTimeScale(value: number): void {
        const before = this.getState().clock.timeScale;
        this.engine.setTimeScale(value);
        if (before !== value) this.recorder.event('settings', { timeScale: value });
    }

    stop(): void {
        if (!this.recordingStarted || this.finished) return;
        this.engine.setPaused(true);
        this.outcome = 'stopped';
        this.recorder.finish('stopped');
    }

    reset(): void {
        this.recorder.finish('reset');
        this.outcome = null;
        this.acceleration = 0;
        this.recordingStarted = false;
        this.engine.reset();
        this.controller.reset();
        this.sample = null;
        this.objective = EMPTY_HOLD;
    }
}
