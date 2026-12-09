import { TerrainGeometry, validTerrain } from '../simulation/physics/TerrainGeometry.ts';
import type { ExperimentRecord, EndReason } from './FlightRecorder.ts';
import { type HoveringDemoState, type RecordingMetadata } from '../application/HoveringDemo.ts';
import { evaluateAttempt, impactExceeded, stepAccelerationVector, type AttemptEnd } from '../application/AttemptResult.ts';
import { EMPTY_HOLD, observeHold } from '../application/HoldObjective.ts';
import { magnitude, ZERO_VEC2 } from '../simulation/math/Vec2.ts';
import { campaignLevel } from '../levels/Campaign.ts';

export type HoveringRecord = ExperimentRecord<HoveringDemoState, RecordingMetadata>;
export const RECORD_FORMAT = 'radio-lab.hovering';
export const RECORD_VERSION = 8;
export const MAX_RECORD_BYTES = 32 * 1024 * 1024;
const MAX_SAMPLES = 30_101;
const MAX_EVENTS = 100_000;

function requireValid(value: unknown, message: string): asserts value {
    if (!value) throw new RangeError(message);
}
function object(value: unknown): Record<string, unknown> {
    requireValid(value !== null && typeof value === 'object' && !Array.isArray(value), 'Ожидался объект JSON.');
    return value as Record<string, unknown>;
}
function numeric(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1e12;
}
function numbers(value: Record<string, unknown>, keys: readonly string[]): void {
    requireValid(keys.every(key => numeric(value[key])), 'Некорректное числовое поле записи.');
}
function speed(value: unknown): boolean {
    return [0.1, 0.25, 0.5, 1, 2, 5, 10].some(item => item === value);
}
function gains(value: unknown): void {
    const g = object(value);
    requireValid(['kp', 'ki', 'kd'].every(key => { const n = g[key]; return numeric(n) && n >= 0; }), 'Некорректные коэффициенты.');
}
function reason(value: unknown): value is EndReason {
    return value === 'completed' || value === 'reset' || value === 'sample-limit' || value === 'stopped' || value === 'won' || value === 'timeout' || value === 'crashed';
}

/** Alpha V8: активные оси, двумерная телеметрия и записанный флаг разрушения. Старые версии не импортируются. */
export function decodeRecord(text: string): HoveringRecord {
    requireValid(new TextEncoder().encode(text).byteLength <= MAX_RECORD_BYTES, 'Файл превышает 32 МиБ.');
    const root = object(JSON.parse(text));
    requireValid(root.format === RECORD_FORMAT && root.version === RECORD_VERSION, 'Неподдерживаемый формат записи: Alpha принимает только JSON V8.');
    const record = object(root.record);
    const summary = object(record.summary);
    const metadata = object(record.metadata);
    const config = object(metadata.config);
    const clockConfig = object(config.clock);
    const plant = object(config.plant);
    requireValid(clockConfig.dt === 0.01 && plant.mass === 1 && plant.gravity === 10 && plant.drag === 0.1 && plant.radius === 0.5 && numeric(plant.groundY) && numeric(metadata.target),
        'Неподдерживаемая конфигурация учебного стенда.');
    requireValid(metadata.actuatorMaxForce === 15, 'Некорректный номинал исполнительного механизма.');
    const nominalForce = Number(metadata.actuatorMaxForce);
    const contact = object(plant.contact);
    requireValid(numeric(contact.stiffness) && contact.stiffness > 0 && numeric(contact.damping) && contact.damping >= 0, 'Некорректная конфигурация контакта.');
    requireValid(typeof metadata.destructionEnabled === 'boolean' && metadata.crashDelayTicks === 100, 'Некорректный режим разрушения.');
    const crashDelayTicks = Number(metadata.crashDelayTicks);
    const initial = object(config.initial);
    const initialHeight = initial.centerHeight, initialVelocity = initial.velocity;
    requireValid(numeric(initialHeight) && initialHeight >= Number(plant.radius) && numeric(initialVelocity)
        && (initialHeight > Number(plant.radius) || initialVelocity >= 0), 'Некорректное начальное состояние.');
    requireValid(object(config.lidar).kind === 'single-beam', 'Неподдерживаемый тип лидара.');
    requireValid(numeric(metadata.impactLimit) && metadata.impactLimit > 0, 'Некорректный порог удара.');
    requireValid(metadata.heightReference === 'center' && metadata.lidarReference === 'hitbox-bottom', 'Некорректная система отсчёта высоты или лидара.');
    requireValid(metadata.positionSource === undefined || metadata.positionSource === 'world', 'Неподдерживаемый источник координат PID.');
    const objective = object(metadata.objective);
    const recordedDuration = objective.durationSeconds;
    const duration = Number(recordedDuration);
    const level = campaignLevel(objective.id);
    requireValid(level && Array.isArray(metadata.axes) && metadata.axes.length === level.axes.length
        && metadata.axes.every((axis, i) => axis === level.axes[i]), 'Некорректный набор активных осей.');
    const horizontal = (level.axes.length === 2);
    requireValid((plant.terrain !== undefined) === (level.environment.terrain !== undefined), 'Некорректный тип поверхности.');
    requireValid(plant.terrain === undefined || (horizontal && metadata.positionSource === 'world' && validTerrain(plant.terrain)), 'Некорректная геометрия рельефа.');
    const terrain=validTerrain(plant.terrain) ? new TerrainGeometry(plant.terrain,Number(plant.groundY)) : null;
    requireValid(terrain !== null || Number(metadata.target)>=0, 'Некорректная высота цели.');
    // V8: старые записи без поля friction остаются корректными (поверхность без трения).
    if (plant.friction !== undefined) {
        requireValid(horizontal, 'Трение Hor не предусмотрено на одномерном уровне.');
        const friction = object(plant.friction);
        requireValid(numeric(friction.staticCoefficient) && numeric(friction.kineticCoefficient)
            && friction.kineticCoefficient >= 0 && friction.staticCoefficient >= friction.kineticCoefficient, 'Некорректные коэффициенты трения.');
    }
    const horInitial = horizontal ? object(config.horizontal) : null;
    const horRules = horizontal ? object(objective.horizontal) : null;
    if (horizontal) {
        numbers(horInitial!, ['centerX', 'velocity']);
        numbers(horRules!, ['target', 'tolerance']);
        requireValid(Number(horRules!.tolerance) >= 0, 'Некорректный горизонтальный допуск.');
        gains(metadata.initialHorGains);
    } else requireValid(config.horizontal === undefined && objective.horizontal === undefined && metadata.initialHorGains === undefined, 'Неактивная ось содержит настройки.');
    const rules = { kind: level.objective.kind, tolerance: Number(objective?.tolerance), holdTicks: Number(objective?.holdTicks),
        ...(horRules ? { horizontal: { target: Number(horRules.target), tolerance: Number(horRules.tolerance) } } : {}) };
    requireValid(campaignLevel(objective.id) !== undefined && objective.kind === level.objective.kind && numeric(objective.tolerance) && objective.tolerance >= 0
            && (terrain !== null || objective.tolerance <= Number(metadata.target)) && typeof objective.holdTicks === 'number'
            && Number.isSafeInteger(objective.holdTicks) && objective.holdTicks > 0
            && numeric(recordedDuration) && duration > 0 && duration <= 300
            && Math.round(duration / 0.01) * 0.01 === duration && rules.holdTicks <= Math.round(duration / 0.01),
            'Некорректное игровое задание.');
    if (rules.kind === 'hold-circle') requireValid(rules.tolerance > 0 && rules.horizontal?.tolerance === rules.tolerance, 'Некорректный радиальный допуск.');
    if (metadata.medals !== undefined) {
        const medals = object(metadata.medals);
        requireValid(numeric(medals.goldSeconds) && numeric(medals.silverSeconds) && medals.goldSeconds > 0
            && medals.goldSeconds <= medals.silverSeconds && medals.silverSeconds <= duration
            && (medals.exclusive === undefined || typeof medals.exclusive === 'boolean'), 'Некорректные правила медалей.');
    }
    if (metadata.scene !== undefined) {
        requireValid(Array.isArray(metadata.scene) && metadata.scene.length <= 1
            && metadata.scene.every(element => object(element).kind === (rules.kind === 'hold-circle' ? 'hold-circle' : horizontal ? 'hold-zone' : 'hold-band')), 'Неподдерживаемые элементы сцены.');
    }
    gains(metadata.initialGains);
    requireValid(typeof summary.id === 'number' && Number.isSafeInteger(summary.id) && summary.id > 0 && typeof summary.name === 'string' && summary.name.trim().length > 0 && summary.name.length <= 120 && reason(summary.reason), 'Некорректное имя или статус записи.');
    requireValid(summary.reason !== 'completed', 'Причина завершения не соответствует версии.');
    const samples = record.samples;
    const events = record.events;
    requireValid(Array.isArray(samples) && samples.length > 0 && samples.length <= MAX_SAMPLES && summary.samples === samples.length, 'Некорректное число отсчётов.');
    requireValid(Array.isArray(events) && events.length >= 2 && events.length <= MAX_EVENTS, 'Некорректное число событий.');
    const times: number[] = [];
    let progress = EMPTY_HOLD;
    let previousPlant: { velocity: number; supported: boolean } | null = null;
    let finalOutcome: AttemptEnd | null = null;
    let previousClearance = 0;
    let previousHeight = 0;
    let previousX = horInitial ? Number(horInitial.centerX) : 0;
    let previousVx = horInitial ? Number(horInitial.velocity) : 0;
    let crashTick: number | null = null;
    for (let i = 0; i < samples.length; i++) {
        const sample = object(samples[i]);
        const clock = object(sample.clock);
        requireValid(clock.tick === i && clock.dt === clockConfig.dt && clock.time === i * 0.01 && typeof clock.paused === 'boolean' && speed(clock.timeScale), 'Нарушена шкала времени.');
        times.push(i * 0.01);
        requireValid(sample.target === metadata.target && typeof sample.finished === 'boolean' && numeric(sample.force), 'Некорректное состояние эксперимента.');
        const state = object(sample.plant);
        numbers(state, ['centerY', 'velocity']);
        requireValid(typeof state.supported === 'boolean', 'Некорректное состояние опоры.');
        const hor = horizontal ? object(sample.horizontal) : null;
        if (hor) numbers(hor, ['centerX', 'velocity', 'force']);
        const acceleration = previousPlant ? stepAccelerationVector(
            { x: previousVx, y: previousPlant.velocity },
            { x: hor ? Number(hor.velocity) : 0, y: Number(state.velocity) }, 0.01) : ZERO_VEC2;
        requireValid(numeric(sample.acceleration) && sample.acceleration === acceleration.y, 'Несогласованное ускорение.');
        if (hor) {
            requireValid(sample.targetX === horRules!.target && sample.horAcceleration === acceleration.x, 'Несогласованное горизонтальное ускорение или цель.');
            if (i === 0) requireValid(hor.centerX === horInitial!.centerX && hor.velocity === horInitial!.velocity, 'Некорректное исходное положение X.');
        } else requireValid(sample.horizontal === undefined && sample.horPid === undefined && sample.horAcceleration === undefined && sample.targetX === undefined, 'Неактивная ось содержит отсчёт.');
        const impactAcceleration = magnitude(acceleration);
        {
            requireValid(!finalOutcome && !progress.passed, 'Отсчёт после завершения задания.');
            if (crashTick === null && metadata.destructionEnabled === true && previousPlant !== null
                && impactExceeded(previousPlant, { supported: state.supported as boolean }, impactAcceleration, Number(metadata.impactLimit))) crashTick = i;
            requireValid(sample.crashTick === crashTick, 'Несогласованный момент разрушения.');
            progress = crashTick === null ? observeHold(progress, i, Number(state.centerY) - Number(plant.groundY), Number(metadata.target), rules, hor ? Number(hor.centerX) : undefined) : EMPTY_HOLD;
            const observed = object(sample.objective);
            requireValid(observed.enteredTick === progress.enteredTick && observed.heldTicks === progress.heldTicks && observed.passed === progress.passed, 'Несогласованный прогресс задания.');
            finalOutcome = evaluateAttempt(crashTick, crashDelayTicks, progress.passed, i, Math.round(duration / 0.01));
            requireValid(sample.outcome === finalOutcome, 'Несогласованная причина завершения.');
            const finished = finalOutcome !== null;
            requireValid(sample.finished === finished && (!finished || (clock.paused === true && i === samples.length - 1)), 'Некорректное завершение задания.');
        }
        previousPlant = { velocity: Number(state.velocity), supported: state.supported as boolean };
        const position={x:hor?Number(hor.centerX):0,y:Number(state.centerY)};
        const clearance = terrain ? terrain.clearance(position,Number(plant.radius)) : Number(state.centerY) - Number(plant.groundY) - Number(plant.radius);
        const supported=terrain ? terrain.contacts(position,Number(plant.radius)).length>0 : clearance<=0;
        if (i > 0) requireValid(state.supported === supported, 'Несогласованный геометрический контакт.');
        requireValid(i === 0 ? sample.distances === null : Array.isArray(sample.distances) && sample.distances.length === 1 && numeric(sample.distances[0]) && sample.distances[0] === clearance, 'Несогласованное измерение зазора.');
        if (i === 0) requireValid(state.centerY === Number(plant.groundY) + initialHeight && state.velocity === initialVelocity
            && state.supported === (terrain ? supported : initialHeight === Number(plant.radius)), 'Некорректное исходное положение.');
        if (crashTick !== null && i > crashTick) requireValid(sample.pid === null && sample.force === 0, 'После разрушения тяга и PID должны быть отключены.');
        if (sample.pid !== null) {
            const pid = object(sample.pid);
            requireValid(i > 0 && pid.time === times[i - 1] && numeric(pid.measured), 'Некорректное время регулятора.');
            requireValid(pid.measured === (metadata.positionSource === 'world' ? previousHeight : i === 1 ? Number(plant.groundY) + initialHeight - Number(plant.groundY) : previousClearance + Number(plant.radius)), 'Несогласованная измеренная высота центра.');
            gains(pid.gains);
            const pidState = object(pid.state);
            numbers(pidState, ['error', 'integral', 'derivative', 'p', 'i', 'd', 'output']);
            requireValid(pidState.error === Number(metadata.target) - Number(pid.measured), 'Несогласованная ошибка регулирования.');
            {
                const actuation = object(pid.actuation);
                numbers(actuation, ['rawCommand', 'command', 'actualForce']);
                const raw = Number(actuation.rawCommand);
                const limited = Math.max(-100, Math.min(100, raw));
                requireValid(raw === Number(pidState.output) / nominalForce * 100 && actuation.command === limited && actuation.saturated === (raw !== limited) && actuation.actualForce === limited / 100 * nominalForce && sample.force === actuation.actualForce, 'Несогласованная телеметрия исполнительного механизма.');
            }
        } else requireValid((i === 0 || (crashTick !== null && i > crashTick)) && sample.force === 0, 'Нет отсчёта исполнительного механизма.');
        if (hor) {
            if (sample.horPid !== null) {
                requireValid(i > 0 && (crashTick === null || i <= crashTick), 'Некорректный момент отсчёта Hor.');
                const pid = object(sample.horPid);
                requireValid(pid.time === times[i - 1] && pid.measured === previousX, 'Несогласованное измерение X.');
                gains(pid.gains);
                const pidState = object(pid.state);
                numbers(pidState, ['error', 'integral', 'derivative', 'p', 'i', 'd', 'output']);
                requireValid(pidState.error === Number(horRules!.target) - previousX, 'Несогласованная ошибка Hor.');
                const actuation = object(pid.actuation);
                numbers(actuation, ['rawCommand', 'command', 'actualForce']);
                const raw = Number(actuation.rawCommand), limited = Math.max(-100, Math.min(100, raw));
                requireValid(raw === Number(pidState.output) / nominalForce * 100 && actuation.command === limited
                    && actuation.saturated === (raw !== limited) && actuation.actualForce === limited / 100 * nominalForce
                    && hor.force === actuation.actualForce, 'Несогласованная телеметрия Hor.');
            } else requireValid((i === 0 || (crashTick !== null && i > crashTick)) && hor.force === 0, 'Нет отсчёта Hor или не отключена тяга.');
            previousX = Number(hor.centerX);
            previousVx = Number(hor.velocity);
        }
        previousClearance = clearance;
        previousHeight = Number(state.centerY) - Number(plant.groundY);
    }
    requireValid(summary.duration === times[times.length - 1], 'Некорректная длительность записи.');
    requireValid(finalOutcome ? summary.reason === finalOutcome : ['stopped','reset','sample-limit'].includes(String(summary.reason)), 'Некорректный результат задания.');
    let previousTick = -1;
    let crashEvents = 0;
    for (let i = 0; i < events.length; i++) {
        const event = object(events[i]);
        const tick = event.tick;
        requireValid(typeof tick === 'number' && Number.isSafeInteger(tick) && tick >= previousTick && tick >= 0 && tick < times.length && event.time === times[tick], 'Некорректная отметка события.');
        previousTick = tick;
        if (i === 0) requireValid(event.kind === 'start' && tick === 0, 'Нет события запуска.');
        else if (i === events.length - 1) requireValid(event.kind === 'finish' && tick === times.length - 1 && event.detail === summary.reason, 'Нет корректного завершения.');
        else if (event.kind === 'settings') {
            const detail = object(event.detail);
            if ('gains' in detail) gains(detail.gains);
            else if ('horGains' in detail) { requireValid(horizontal, 'Неактивная ось Hor.'); gains(detail.horGains); }
            else requireValid(speed(detail.timeScale), 'Некорректное изменение настроек.');
        } else if (event.kind === 'crash') {
            requireValid(crashEvents++ === 0 && crashTick !== null && tick === crashTick, 'Несогласованное событие разрушения.');
            const detail = object(event.detail);
            const sample = object(samples[tick]);
            const state = object(sample.plant);
            requireValid(detail.acceleration === sample.acceleration && detail.impactLimit === metadata.impactLimit
                && detail.centerHeight === Number(state.centerY) - Number(plant.groundY) && detail.velocity === state.velocity, 'Несогласованные параметры удара.');
            if (horizontal) {
                const hor = object(sample.horizontal);
                requireValid(detail.centerX === hor.centerX && detail.velocityX === hor.velocity
                    && detail.horAcceleration === sample.horAcceleration && detail.impactAcceleration === magnitude({ x: Number(sample.horAcceleration), y: Number(sample.acceleration) }), 'Несогласованные параметры двумерного удара.');
            }
        } else requireValid(event.kind === 'pause' || event.kind === 'resume', 'Неизвестный тип события.');
    }
    requireValid(crashEvents === (crashTick === null ? 0 : 1), 'Отсутствует событие разрушения.');
    // Поля, используемые Replay и графиками, проверены; ID назначает хранилище.
    return record as unknown as HoveringRecord;
}

export function encodeRecord(record: HoveringRecord): string {
    requireValid(reason(record.summary.reason), 'Сначала завершите запись.');
    const text = JSON.stringify({ format: RECORD_FORMAT, version: RECORD_VERSION, record });
    decodeRecord(text);
    return text;
}

/** CSV сохраняет время снимка и отдельное время PID. Пропуски — пустые ячейки. */
export function encodeCsv(record: HoveringRecord): string {
    requireValid(reason(record.summary.reason), 'Сначала завершите запись.');
    const horizontal = (record.metadata.axes.length === 2);
    const header = 'tick,time_s,center_y_m,center_height_m,lidar_clearance_m,target_m,velocity_m_s,supported,force_n,time_scale,pid_time_s,pid_measured_height_m,error_m,integral_m_s,derivative_m_s,p_n,i_n,d_n,output_n,kp,ki,kd,raw_command_pct,limited_command_pct,actual_force_n,saturated,hold_seconds,hold_passed,acceleration_m_s2,attempt_outcome,crash_tick' + (horizontal ? ',center_x_m,target_x_m,velocity_x_m_s,acceleration_x_m_s2,force_x_n,pid_x_time_s,pid_measured_x_m,error_x_m,integral_x_m_s,derivative_x_m_s,p_x_n,i_x_n,d_x_n,output_x_n,kp_x,ki_x,kd_x,raw_command_x_pct,limited_command_x_pct,actual_force_x_n,saturated_x' : '');
    const rows = record.samples.map(sample => {
        const pid = sample.pid;
        const x = sample.horizontal, hp = sample.horPid;
        return [sample.clock.tick, sample.clock.time, sample.plant.centerY, sample.plant.centerY - record.metadata.config.plant.groundY, sample.distances?.[0], sample.target,
            sample.plant.velocity, Number(sample.plant.supported), sample.force, sample.clock.timeScale,
            pid?.time, pid?.measured, pid?.state.error, pid?.state.integral, pid?.state.derivative, pid?.state.p, pid?.state.i,
            pid?.state.d, pid?.state.output, pid?.gains.kp, pid?.gains.ki, pid?.gains.kd, pid?.actuation?.rawCommand, pid?.actuation?.command,
            pid?.actuation?.actualForce, pid?.actuation ? Number(pid.actuation.saturated) : undefined,
            sample.objective ? sample.objective.heldTicks * sample.clock.dt : undefined, sample.objective ? Number(sample.objective.passed) : undefined, sample.acceleration,
            sample.outcome ?? (sample === record.samples.at(-1) ? record.summary.reason : undefined), sample.crashTick,
            ...(horizontal ? [x?.centerX, sample.targetX, x?.velocity, sample.horAcceleration, x?.force, hp?.time, hp?.measured,
                hp?.state.error, hp?.state.integral, hp?.state.derivative, hp?.state.p, hp?.state.i, hp?.state.d, hp?.state.output,
                hp?.gains.kp, hp?.gains.ki, hp?.gains.kd, hp?.actuation.rawCommand, hp?.actuation.command, hp?.actuation.actualForce,
                hp ? Number(hp.actuation.saturated) : undefined] : [])].join(',');
    });
    return [header, ...rows].join('\r\n') + '\r\n';
}
