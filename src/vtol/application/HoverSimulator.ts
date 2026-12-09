import { PidController, type PidGains, type PidState } from '../../lib/PidController.ts';
import { SimulationEngine, type SimulationConfig, type SimulationState } from '../simulation/SimulationEngine.ts';
import { FlightRecorder } from '../recorder/FlightRecorder.ts';
import { HOVER_OBJECT_CONFIG } from '../simulation/physics/HoverObjectConfig.ts';
import { evaluateAttempt, impactExceeded, stepAccelerationVector, type AttemptEnd } from './AttemptResult.ts';
import { magnitude, ZERO_VEC2, type Vec2 } from '../simulation/math/Vec2.ts';
import { HOVERING_LEVEL } from '../levels/HoveringLevel.ts';
import type { LevelConfig, MedalRules, SceneElement } from '../levels/LevelConfig.ts';
import { EMPTY_HOLD, observeHold, type HoldRules, type HoldProgress } from './HoldObjective.ts';
import { Actuator, OutputScaler, SaturationLimiter, type ActuationSample } from '../../lib/Actuator.ts';

/** Сборка общей физики и отдельно заданной среды уровня. */
export function simulationConfig(level: LevelConfig): SimulationConfig {
    return Object.freeze({
        clock: Object.freeze({ dt: 0.01 }),
        plant: Object.freeze({ mass: HOVER_OBJECT_CONFIG.mass, gravity: HOVER_OBJECT_CONFIG.gravity, drag: HOVER_OBJECT_CONFIG.drag, radius: HOVER_OBJECT_CONFIG.radius, groundY: level.environment.groundY, contact: HOVER_OBJECT_CONFIG.contact,
            ...(level.environment.terrain ? { terrain: level.environment.terrain } : {}),
            ...(level.axes.length === 2 ? { friction: HOVER_OBJECT_CONFIG.friction } : {}) }),
        initial: level.initial,
        ...((level.axes.length === 2) && level.horizontal ? { horizontal: Object.freeze({ centerX: level.horizontal.initialX, velocity: level.horizontal.initialVelocity }) } : {}),
        lidar: level.lidar,
    });
}
export type RecordedObjective = HoldRules & { readonly id: string; readonly kind?: 'hold-height' | 'hold-position' | 'hold-circle'; readonly durationSeconds: number };
export function objectiveRules(level: LevelConfig, dt: number): RecordedObjective {
    return Object.freeze({ id: level.id, kind: level.objective.kind, tolerance: level.objective.tolerance,
        holdTicks: Math.round(level.objective.holdSeconds / dt), durationSeconds: level.durationSeconds,
        ...((level.axes.length === 2) && level.horizontal ? { horizontal: { target: level.horizontal.target, tolerance: level.horizontal.tolerance } } : {}) });
}
// Совместимые имена для первого уровня и существующих проверок.
export const DEMO_CONFIG = simulationConfig(HOVERING_LEVEL);
export const DEMO_MAX_FORCE = HOVER_OBJECT_CONFIG.effortRatio * DEMO_CONFIG.plant.mass * DEMO_CONFIG.plant.gravity;
export const DEMO_TARGET = HOVERING_LEVEL.target;
export const DEMO_DURATION_SECONDS = HOVERING_LEVEL.durationSeconds;
export const HOVERING_OBJECTIVE = objectiveRules(HOVERING_LEVEL, DEMO_CONFIG.clock.dt);

export interface PidSample {
    readonly time: number;
    /** Измеренная высота центра или мировая координата X активной оси. */
    readonly measured: number;
    readonly gains: PidGains;
    readonly state: PidState;
    /** Телеметрия исполнительного механизма. */
    readonly actuation: ActuationSample;
}

export interface RecordingMetadata {
    readonly config: SimulationConfig;
    readonly target: number;
    readonly initialGains: PidGains;
    readonly axes: LevelConfig['axes'];
    readonly initialHorGains?: PidGains;
    readonly heightReference: 'center';
    readonly lidarReference: 'hitbox-bottom';
    /** Отсутствие поля у старых V8 означает прежний источник Y из лидара. */
    readonly positionSource?: 'world';
    readonly actuatorMaxForce: number;
    readonly impactLimit: number;
    readonly destructionEnabled: boolean;
    readonly crashDelayTicks: number;
    readonly objective: RecordedObjective;
    readonly medals?: MedalRules;
    readonly scene?: readonly SceneElement[];
}

export interface HoveringDemoState extends SimulationState {
    readonly target: number;
    readonly pid: PidSample | null;
    readonly finished: boolean;
    /** Первый разрушительный контакт; null до разрушения. */
    readonly crashTick: number | null;
    /** Вертикальная компонента фактического ускорения за шаг, включая контакт. */
    readonly acceleration: number;
    readonly horAcceleration?: number;
    readonly horPid?: PidSample | null;
    readonly targetX?: number;
    readonly outcome: AttemptEnd | null;
    readonly objective: HoldProgress;
}

/** Учебный эксперимент с конфигурируемыми осями над плоской опорой. */
export class HoverSimulator {
    readonly config: SimulationConfig;
    readonly rules: RecordedObjective;
    readonly maxForce: number;
    readonly destructionEnabled = HOVER_OBJECT_CONFIG.destructionEnabled;
    readonly crashDelayTicks: number;
    readonly level: LevelConfig;
    private readonly engine: SimulationEngine;
    private readonly controller: PidController;
    private readonly horController: PidController | null;
    private horSample: PidSample | null = null;
    private readonly scaler: OutputScaler;
    private readonly limiter = new SaturationLimiter();
    private readonly actuator: Actuator;
    private sample: PidSample | null = null;
    private objective = EMPTY_HOLD;
    readonly recorder = new FlightRecorder<HoveringDemoState, RecordingMetadata>(30_101, 1, true);
    private outcome: AttemptEnd | null = null;
    private crashTick: number | null = null;
    private acceleration: Vec2 = ZERO_VEC2;
    private recordingStarted = false;

    constructor(level: LevelConfig, gains: PidGains = { kp: 0, ki: 0, kd: 0 }, horGains: PidGains = { kp: 0, ki: 0, kd: 0 }) {
        if ((level.axes.length === 2) !== (level.horizontal !== undefined)
            || (level.objective.kind !== 'hold-height') !== (level.axes.length === 2)) throw new RangeError('Inconsistent level axes');
        this.level = level;
        this.config = simulationConfig(level);
        this.rules = objectiveRules(level, this.config.clock.dt);
        this.crashDelayTicks = Math.round(HOVER_OBJECT_CONFIG.crashDelaySeconds / this.config.clock.dt);
        this.maxForce = HOVER_OBJECT_CONFIG.effortRatio * this.config.plant.mass * this.config.plant.gravity;
        this.engine = new SimulationEngine(this.config);
        this.scaler = new OutputScaler(this.maxForce);
        this.actuator = new Actuator(this.maxForce);
        this.controller = new PidController(gains);
        this.horController = this.config.horizontal ? new PidController(horGains) : null;
        this.objective = this.initialObjective();
    }

    private initialObjective(): HoldProgress {
        const state = this.engine.getState();
        return observeHold(EMPTY_HOLD, 0, state.plant.centerY - this.config.plant.groundY, this.level.target, this.rules, state.horizontal?.centerX);
    }

    getState(): HoveringDemoState {
        const state = this.engine.getState();
        return { ...state, target: this.level.target, pid: this.sample, objective: this.objective, acceleration: this.acceleration.y, outcome: this.outcome, crashTick: this.crashTick, finished: this.outcome !== null,
            ...(this.horController && this.rules.horizontal ? { horPid: this.horSample, horAcceleration: this.acceleration.x, targetX: this.rules.horizontal.target } : {}) };
    }

    get finished(): boolean {
        return this.getState().finished;
    }

    setGains(gains: PidGains): void {
        if (this.crashTick !== null) return;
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

    getHorGains(): PidGains | null { return this.horController?.getGains() ?? null; }

    setHorGains(gains: PidGains): void {
        if (!this.horController) throw new RangeError('Horizontal axis is disabled');
        if (this.crashTick !== null) return;
        const before = this.horController.getGains();
        this.horController.setGains(gains);
        const after = this.horController.getGains();
        if (before.kp !== after.kp || before.ki !== after.ki || before.kd !== after.kd) this.recorder.event('settings', { horGains: after });
    }

    private control(controller: PidController, measured: number, target: number, dt: number, time: number): PidSample {
        const pid = controller.update(dt, target - measured);
        const rawCommand = this.scaler.toPercent(pid.output);
        const limited = this.limiter.limit(rawCommand);
        const actualForce = this.actuator.output(limited.command);
        return Object.freeze({ time, measured, gains: controller.getGains(), state: pid, actuation: Object.freeze({ rawCommand, ...limited, actualForce }) });
    }

    update(dt: number): void {
        const state = this.getState();
        if (state.clock.paused || state.finished) return;
        if (dt !== state.clock.dt) throw new RangeError('Expected fixed time step');
        if (this.crashTick === null) {
            // Лидар измеряет зазор от нижней точки; регулятор использует высоту центра.
            // До первого измерения используется заданная начальная высота центра.
            // Идеальная координата Y относительно фиксированного мирового нуля, не локальной поверхности.
            const measured = state.plant.centerY - this.config.plant.groundY;
            this.sample = this.control(this.controller, measured, state.target, dt, state.clock.time);
            this.engine.setForce(this.sample.actuation.actualForce);
            if (this.horController && state.horizontal && this.rules.horizontal) {
                this.horSample = this.control(this.horController, state.horizontal.centerX, this.rules.horizontal.target, dt, state.clock.time);
                this.engine.setHorizontalForce(this.horSample.actuation.actualForce);
            }
        } else {
            // После разрушения остаётся только пассивная игровая физика.
            this.sample = null;
            this.engine.setForce(0);
            this.horSample = null;
            if (this.horController) this.engine.setHorizontalForce(0);
        }
        this.engine.update(dt);
        const observation = this.engine.getState();
        const actual = observation.plant.centerY - this.config.plant.groundY;
        this.acceleration = stepAccelerationVector(
            { x: state.horizontal?.velocity ?? 0, y: state.plant.velocity },
            { x: observation.horizontal?.velocity ?? 0, y: observation.plant.velocity }, dt);
        const impactAcceleration = magnitude(this.acceleration);
        const tick = observation.clock.tick;
        const justCrashed = this.crashTick === null && this.destructionEnabled
            && impactExceeded(state.plant, observation.plant, impactAcceleration, this.level.failure.impactLimit);
        if (justCrashed) this.crashTick = tick;
        this.objective = this.crashTick === null
            ? observeHold(this.objective, tick, actual, this.level.target, this.rules, observation.horizontal?.centerX)
            : EMPTY_HOLD;
        this.outcome = evaluateAttempt(this.crashTick, this.crashDelayTicks,
            this.objective.passed, tick, Math.round(this.level.durationSeconds / dt));
        if (this.outcome) this.engine.setPaused(true);
        this.recorder.append(this.getState());
        // Событие относится к только что сохранённому отсчёту удара.
        if (justCrashed) this.recorder.event('crash', {
            acceleration: this.acceleration.y, impactLimit: this.level.failure.impactLimit,
            centerHeight: actual, velocity: observation.plant.velocity,
            ...(observation.horizontal ? { centerX: observation.horizontal.centerX, velocityX: observation.horizontal.velocity, horAcceleration: this.acceleration.x, impactAcceleration } : {}),
        });
        if (this.outcome) this.recorder.finish(this.outcome);
    }

    setPaused(paused: boolean): void {
        const before = this.getState();
        if (before.finished || before.clock.paused === paused) return;
        this.engine.setPaused(paused);
        if (!paused && !this.recordingStarted) {
            this.recordingStarted = true;
            this.recorder.start(this.getState(), { config: this.config, target: this.level.target, initialGains: this.getGains(), axes: this.level.axes, ...(this.horController ? { initialHorGains: this.horController.getGains() } : {}), heightReference: 'center', lidarReference: 'hitbox-bottom', positionSource: 'world', actuatorMaxForce: this.maxForce, impactLimit: this.level.failure.impactLimit, destructionEnabled: this.destructionEnabled, crashDelayTicks: this.crashDelayTicks, objective: this.rules, medals: this.level.medals, scene: this.level.scene });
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
        this.crashTick = null;
        this.acceleration = ZERO_VEC2;
        this.recordingStarted = false;
        this.engine.reset();
        this.controller.reset();
        this.horController?.reset();
        this.horSample = null;
        this.sample = null;
        this.objective = this.initialObjective();
    }
}

/** Совместимый конструктор первого уровня. Новые страницы используют HoverSimulator. */
export class HoveringDemo extends HoverSimulator {
    constructor(gains: PidGains = { kp: 0, ki: 0, kd: 0 }) { super(HOVERING_LEVEL, gains); }
}
