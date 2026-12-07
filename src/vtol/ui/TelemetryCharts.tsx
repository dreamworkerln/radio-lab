import { useEffect, useId, useMemo, useRef } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { buildTelemetryPlots } from '../recorder/Telemetry.ts';
import type { ExperimentRecord, EventKind } from '../recorder/FlightRecorder.ts';
import type { HoveringDemoState, RecordingMetadata } from '../application/HoveringDemo.ts';

export type HoveringRecord = ExperimentRecord<HoveringDemoState, RecordingMetadata>;

const eventLabels: Record<EventKind, string> = {
    start: 'Запуск', pause: 'Пауза', resume: 'Продолжение', settings: 'Изменение настроек', finish: 'Завершение',
};

export default function TelemetryCharts({ record, playheadTime, onSeek }: {
    readonly record: HoveringRecord;
    readonly playheadTime?: number;
    readonly onSeek?: (time: number) => void;
}) {
    const syncKey = useId();
    const charts = useRef<uPlot[]>([]);
    const playhead = useRef(playheadTime);
    const hosts = useRef<(HTMLDivElement | null)[]>([]);
    const definitions = useMemo(() => buildTelemetryPlots(record.samples), [record]);
    const first = record.samples[0]?.clock.time ?? 0;
    const last = record.samples.at(-1)?.clock.time ?? first;
    const end = last > first ? last : first + 0.01;

    useEffect(() => {
        if (record.samples.length < 2) return;
        const instances: uPlot[] = [];
        const observers: ResizeObserver[] = [];
        const cleanup: (() => void)[] = [];
        let synchronizing = false;
        const eventTimes = [...new Set(record.events.filter(event => event.kind === 'settings'
            || event.kind === 'pause' || event.kind === 'resume').map(event => event.time))];

        const syncScale = (source: uPlot, key: string) => {
            if (key !== 'x' || synchronizing) return;
            const { min, max } = source.scales.x;
            if (min == null || max == null || max <= min) return;
            synchronizing = true;
            try {
                for (const plot of instances) {
                    if (plot !== source && (plot.scales.x.min !== min || plot.scales.x.max !== max)) {
                        plot.setScale('x', { min, max });
                    }
                }
            } finally { synchronizing = false; }
        };
        const drawEvents = (plot: uPlot) => {
            const { min, max } = plot.scales.x;
            const { left, top, width, height } = plot.bbox;
            const ctx = plot.ctx;
            ctx.save();
            try {
                ctx.beginPath();
                ctx.rect(left, top, width, height);
                ctx.clip();
                ctx.strokeStyle = '#9b6b28';
                ctx.lineWidth = uPlot.pxRatio;
                ctx.setLineDash([4 * uPlot.pxRatio, 4 * uPlot.pxRatio]);
                for (const time of eventTimes) {
                    if (min == null || max == null || time < min || time > max) continue;
                    const x = plot.valToPos(time, 'x', true);
                    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + height); ctx.stroke();
                }
                const time = playhead.current;
                if (time !== undefined && min != null && max != null && time >= min && time <= max) {
                    const x = plot.valToPos(time, 'x', true);
                    ctx.strokeStyle = '#287ab9';
                    ctx.setLineDash([]);
                    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + height); ctx.stroke();
                }
            } finally { ctx.restore(); }
        };

        definitions.forEach((definition, index) => {
            const host = hosts.current[index];
            if (!host) return;
            const plot = new uPlot({
                width: Math.max(240, host.clientWidth), height: 190,
                scales: { x: { time: false, range: [first, end] } },
                axes: [
                    { label: 'Модельное время, с', stroke: '#52657e' },
                    { size: 74, stroke: '#52657e' },
                ],
                series: [
                    { label: 'Время, с' },
                    ...definition.series.map(series => ({ label: series.label, stroke: series.color,
                        width: 1.5, points: { show: false } })),
                ],
                cursor: { y: false, drag: { x: true, y: false, setScale: true },
                    sync: { key: syncKey, scales: ['x', null], setSeries: false } },
                hooks: { setScale: [syncScale], draw: [drawEvents] },
            }, definition.data, host);
            instances.push(plot);
            if (onSeek) {
                let origin: number | null = null;
                const down = (event: PointerEvent) => { origin = event.button === 0 ? event.clientX : null; };
                const up = (event: PointerEvent) => {
                    if (origin !== null && Math.abs(event.clientX - origin) < 4) {
                        onSeek(plot.posToVal(event.clientX - plot.over.getBoundingClientRect().left, 'x'));
                    }
                    origin = null;
                };
                const cancel = () => { origin = null; };
                plot.over.addEventListener('pointerdown', down);
                plot.over.addEventListener('pointerup', up);
                plot.over.addEventListener('pointercancel', cancel);
                plot.over.addEventListener('pointerleave', cancel);
                cleanup.push(() => {
                    plot.over.removeEventListener('pointerdown', down);
                    plot.over.removeEventListener('pointerup', up);
                    plot.over.removeEventListener('pointercancel', cancel);
                    plot.over.removeEventListener('pointerleave', cancel);
                });
            }
            const observer = new ResizeObserver(() => {
                if (host.clientWidth > 0) plot.setSize({ width: Math.max(240, host.clientWidth), height: 190 });
            });
            observer.observe(host);
            observers.push(observer);
        });
        charts.current = instances;
        return () => {
            for (const remove of cleanup) remove();
            for (const observer of observers) observer.disconnect();
            for (const chart of instances) chart.destroy();
            charts.current = [];
        };
    }, [record, definitions, first, end, syncKey, onSeek]);

    useEffect(() => {
        playhead.current = playheadTime;
        for (const plot of charts.current) plot.redraw(false);
    }, [playheadTime]);

    function setWindow(min: number, max: number) {
        // setScale hook synchronizes the remaining charts.
        charts.current[0]?.setScale('x', { min, max });
    }

    function pan(direction: number) {
        const x = charts.current[0]?.scales.x;
        if (x?.min == null || x.max == null) return;
        const width = Math.min(end - first, x.max - x.min);
        const min = Math.max(first, Math.min(end - width, x.min + direction * width / 2));
        setWindow(min, min + width);
    }

    if (record.samples.length < 2) {
        return <p>Недостаточно отсчётов для графиков.</p>;
    }

    return <section className="vtol-telemetry" aria-label="Графики записи">
        <h3>{record.summary.name} · телеметрия</h3>
        <p>Выделите интервал на любом графике для увеличения. Временная шкала и курсор общие. Пунктиром отмечены паузы и изменения настроек. {onSeek && 'Щёлкните по графику для перемотки записи. Синяя линия обозначает текущий отсчёт Replay.'}</p>
        <div className="vtol-telemetry-actions">
            <button type="button" className="secondary-button" onClick={() => pan(-1)}>← Ранее</button>
            <button type="button" className="secondary-button" onClick={() => pan(1)}>Позднее →</button>
            <button type="button" className="secondary-button" onClick={() => setWindow(first, end)}>Вся запись</button>
        </div>
        {definitions.map((definition, index) => <details className="vtol-plot" key={definition.id} open>
            <summary>{definition.title}</summary>
            <div className="vtol-plot-host" ref={element => { hosts.current[index] = element; }}/>
        </details>)}
        <details className="vtol-plot">
            <summary>События ({record.events.length})</summary>
            <ol className="vtol-event-list">
                {record.events.map((event, index) => <li key={index}>{event.time.toFixed(3)} с · {eventLabels[event.kind]}</li>)}
            </ol>
        </details>
        <p>Графики построены по записанным отсчётам без повторного запуска модели. Выход PID отмечен временем начала шага.</p>
    </section>;
}
