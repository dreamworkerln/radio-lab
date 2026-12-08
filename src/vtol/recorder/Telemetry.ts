import { magnitude } from '../simulation/math/Vec2.ts';
import type { ActuationSample } from '../../lib/Actuator.ts';

/** Подготовка числовых рядов для графиков записанного учебного эксперимента. */
export interface TelemetrySample {
    readonly clock: { readonly time: number };
    readonly plant: { readonly centerY: number; readonly velocity: number };
    readonly distances: readonly [number] | null;
    readonly target: number;
    readonly acceleration?: number;
    readonly horizontal?: { readonly centerX: number; readonly velocity: number };
    readonly horAcceleration?: number;
    readonly targetX?: number;
    readonly horPid?: TelemetrySample['pid'];
    readonly pid: {
        readonly time: number;
        readonly actuation?: ActuationSample;
        readonly gains: { readonly kp: number; readonly ki: number; readonly kd: number };
        readonly state: { readonly error: number; readonly p: number; readonly i: number; readonly d: number; readonly output: number };
    } | null;
}

export type PlotData = [number[], ...(number | null)[][]];
export interface TelemetrySeries {
    readonly label: string;
    readonly color: string;
}
export interface TelemetryPlot {
    readonly id: string;
    readonly title: string;
    readonly series: readonly TelemetrySeries[];
    readonly data: PlotData;
}

export function buildTelemetryPlots(samples: readonly TelemetrySample[], geometry: { readonly radius: number; readonly groundY: number }, horizontal = false): TelemetryPlot[] {
    const time = samples.map(sample => sample.clock.time);
    // PID в снимке относится к началу предыдущего шага, а не к времени снимка.
    const pid = samples.map((sample, index) => {
        const next = samples[index + 1]?.pid;
        return next?.time === sample.clock.time ? next : null;
    });
    const make = (id: string, title: string, rows: [string, string, (number | null)[]][]): TelemetryPlot => ({
        id, title, series: rows.map(([label, color]) => ({ label, color })),
        data: [time, ...rows.map(row => row[2])],
    });
    const vertical = [
        make('distance', 'Высота, м', [
            ['Текущая', '#287ab9', samples.map(s => s.plant.centerY - geometry.groundY)],
            ['Цель', '#ad6c19', samples.map(s => s.target)],
        ]),
        make('velocity', 'Вертикальная скорость, м/с', [
            ['Скорость', '#27806a', samples.map(s => s.plant.velocity)],
        ]),
        make('acceleration', 'Ускорение, м/с²', [
            ['Ускорение', '#ae4860', samples.map(s => s.acceleration ?? null)],
        ]),
        make('error', 'Ошибка, м', [
            ['Ошибка', '#ae4860', pid.map(s => s?.state.error ?? null)],
        ]),
        make('pid', 'P / I / D, Н', [
            ['P', '#287ab9', pid.map(s => s?.state.p ?? null)],
            ['I', '#27806a', pid.map(s => s?.state.i ?? null)],
            ['D', '#ad6c19', pid.map(s => s?.state.d ?? null)],
            ['Выход', '#ae4860', pid.map(s => s?.state.output ?? null)],
        ]),
        make('gains', 'Коэффициенты', [
            ['Kp', '#287ab9', pid.map(s => s?.gains.kp ?? null)],
            ['Ki', '#27806a', pid.map(s => s?.gains.ki ?? null)],
            ['Kd', '#ad6c19', pid.map(s => s?.gains.kd ?? null)],
        ]),
        make('command', 'Command, %', [
            ['Raw Command', '#8995a3', pid.map(s => s?.actuation?.rawCommand ?? null)],
            ['Limited Command', '#287ab9', pid.map(s => s?.actuation?.command ?? null)],
        ]),
    ];
    if (!horizontal) return vertical;
    const hor = buildTelemetryPlots(samples.map(s => {
        if (!s.horizontal || s.targetX === undefined) throw new RangeError('Missing horizontal telemetry');
        return { clock: s.clock, plant: { centerY: s.horizontal.centerX, velocity: s.horizontal.velocity },
            target: s.targetX, distances: null, acceleration: s.horAcceleration, pid: s.horPid ?? null };
    }), { ...geometry, groundY: 0 });
    return [
        ...vertical.flatMap((plot, i) => [{ ...plot, title: 'Vert · ' + plot.title },
            { ...hor[i], id: 'hor-' + hor[i].id, title: 'Hor · ' + (i === 0 ? 'Координата X, м' : i === 1 ? 'Горизонтальная скорость, м/с' : hor[i].title) }]),
        make('acceleration-magnitude', 'Модуль ускорения |a|, м/с²', [
            ['|a|', '#ae4860', samples.map(s => s.acceleration === undefined || s.horAcceleration === undefined
                ? null : magnitude({ x: s.horAcceleration, y: s.acceleration }))],
        ]),
    ];
}
