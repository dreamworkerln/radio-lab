import type { PlotData } from './Telemetry.ts';

export interface PlotRange { readonly min: number; readonly max: number; }
export const WINDOW_SECONDS = [1, 2, 5, 10, 20, 30, 60] as const;

/** Окно сохраняет ширину с нулевого отсчёта, а затем движется вправо. */
export function rollingWindow(time: number, seconds: number, first = 0): PlotRange {
    if (![time, seconds, first].every(Number.isFinite) || seconds <= 0) throw new RangeError('Invalid plot window');
    const min = Math.max(first, time - seconds);
    return { min, max: min + seconds };
}

export function fullWindow(first: number, last: number): PlotRange {
    return { min: first, max: Math.max(first + 0.01, last) };
}

export function panWindow(range: PlotRange, direction: number, first: number, last: number): PlotRange {
    const width = range.max - range.min;
    const min = Math.max(first, Math.min(Math.max(first, last - width), range.min + direction * width / 2));
    return { min, max: min + width };
}

/** Диапазон видимых числовых рядов; пропуски не трактуются как нули. */
export function visibleYRange(data: PlotData, window: PlotRange, visible?: readonly boolean[]): PlotRange {
    let min = Infinity, max = -Infinity;
    for (let i = 0; i < data[0].length; i++) {
        const time = data[0][i];
        if (time < window.min || time > window.max) continue;
        for (let j = 1; j < data.length; j++) {
            if (visible && !visible[j - 1]) continue;
            const value = data[j][i];
            if (value === null || !Number.isFinite(value)) continue;
            min = Math.min(min, value);
            max = Math.max(max, value);
        }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: -1, max: 1 };
    const pad = min === max ? Math.max(0.1, Math.abs(min) * 0.1) : (max - min) * 0.08;
    return { min: min - pad, max: max + pad };
}

/** Стабилизация визуального диапазона: расширение сразу, сужение после выдержки. */
export class AutoYRange {
    private current: PlotRange | null = null;
    private shrinkSince: number | null = null;
    private readonly delay: number;
    constructor(delay = 1.5) {
        if (!Number.isFinite(delay) || delay < 0) throw new RangeError('Invalid range delay');
        this.delay = delay;
    }

    reset(): void { this.current = null; this.shrinkSince = null; }

    update(target: PlotRange, seconds: number): PlotRange {
        if (![target.min, target.max, seconds].every(Number.isFinite) || target.min >= target.max) throw new RangeError('Invalid auto range');
        const previous = this.current;
        if (!previous) {
            this.current = { ...target };
            return this.current;
        }
        if (target.min < previous.min || target.max > previous.max) {
            this.current = { min: Math.min(previous.min, target.min), max: Math.max(previous.max, target.max) };
            this.shrinkSince = null;
        } else if (target.max - target.min <= 0.8 * (previous.max - previous.min)) {
            if (this.shrinkSince === null) this.shrinkSince = seconds;
            if (seconds - this.shrinkSince >= this.delay) {
                this.current = { ...target };
                this.shrinkSince = null;
            }
        } else this.shrinkSince = null;
        return this.current!;
    }
}

/** Auto Y сохраняет видимость фиксированных ориентиров с запасом. */
export function includeReferenceRange(range: PlotRange, reference: PlotRange): PlotRange {
    return { min: Math.min(range.min, reference.min), max: Math.max(range.max, reference.max) };
}
