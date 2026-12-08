import { useEffect, useId, useMemo, useRef, useState } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { buildTelemetryPlots } from '../recorder/Telemetry.ts';
import { fullWindow, panWindow, rollingWindow, visibleYRange, WINDOW_SECONDS, type PlotRange } from '../recorder/PlotWindow.ts';
import type { ExperimentRecord, EventKind } from '../recorder/FlightRecorder.ts';
import { DEMO_CONFIG, type HoveringDemoState, type RecordingMetadata } from '../application/HoveringDemo.ts';

export type HoveringRecord = ExperimentRecord<HoveringDemoState, RecordingMetadata>;
const EMPTY_PLOTS = buildTelemetryPlots([], DEMO_CONFIG.plant);
const WINDOW_KEY = 'radio-lab.vtol.plot-window.v1';
const eventLabels: Record<EventKind, string> = {
    start: 'Запуск', pause: 'Пауза', resume: 'Продолжение', settings: 'Изменение настроек', finish: 'Завершение',
};
function loadWindow(): number {
    try {
        const value = Number(localStorage.getItem(WINDOW_KEY));
        return WINDOW_SECONDS.some(item => item === value) ? value : 10;
    } catch { return 10; }
}

export default function TelemetryCharts({ record, playheadTime, onSeek }: {
    readonly record: HoveringRecord | null;
    readonly playheadTime?: number;
    readonly onSeek?: (time: number) => void;
}) {
    const syncKey = useId();
    const charts = useRef<uPlot[]>([]);
    const hosts = useRef<(HTMLDivElement | null)[]>([]);
    const [seconds, setSeconds] = useState(loadWindow);
    const [follow, setFollow] = useState(true);
    const [manualRange, setManualRange] = useState<PlotRange>({ min: 0, max: 10 });
    const definitions = useMemo(() => buildTelemetryPlots(record?.samples ?? [], record?.metadata.config.plant ?? DEMO_CONFIG.plant), [record]);
    const first = record?.samples[0]?.clock.time ?? 0;
    const last = record?.samples.at(-1)?.clock.time ?? first;
    const inReplay = onSeek !== undefined;
    const range = follow ? rollingWindow(playheadTime ?? last, seconds, first) : manualRange;
    const eventTimes = useMemo(() => [...new Set((record?.events ?? []).filter(event => event.kind === 'settings'
        || event.kind === 'pause' || event.kind === 'resume').map(event => event.time))], [record]);
    const inputs = useRef({ eventTimes, playheadTime, onSeek, first, last });
    const lastData = useRef<readonly unknown[]>([]);

    useEffect(() => {
        setFollow(true);
    }, [record?.summary.id, inReplay]);
    useEffect(() => {
        try { localStorage.setItem(WINDOW_KEY, String(seconds)); } catch { /* Хранилище недоступно. */ }
    }, [seconds]);

    useEffect(() => {
        const instances: uPlot[] = [];
        const observers: ResizeObserver[] = [];
        const cleanup: (() => void)[] = [];
        const drawMarkers = (plot: uPlot) => {
            const { min, max } = plot.scales.x;
            const { left, top, width, height } = plot.bbox;
            if (min == null || max == null) return;
            const ctx = plot.ctx;
            ctx.save();
            try {
                ctx.beginPath(); ctx.rect(left, top, width, height); ctx.clip();
                ctx.strokeStyle = '#9b6b28'; ctx.lineWidth = uPlot.pxRatio;
                ctx.setLineDash([4 * uPlot.pxRatio, 4 * uPlot.pxRatio]);
                for (const time of inputs.current.eventTimes) {
                    if (time < min || time > max) continue;
                    const x = plot.valToPos(time, 'x', true);
                    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + height); ctx.stroke();
                }
                const time = inputs.current.playheadTime;
                if (time !== undefined && time >= min && time <= max) {
                    const x = plot.valToPos(time, 'x', true);
                    ctx.strokeStyle = '#287ab9'; ctx.setLineDash([]);
                    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + height); ctx.stroke();
                }
            } finally { ctx.restore(); }
        };

        EMPTY_PLOTS.forEach((definition, index) => {
            const host = hosts.current[index];
            if (!host) return;
            const plot = new uPlot({
                width: Math.max(240, host.clientWidth), height: 190,
                scales: { x: { time: false, auto: false, range: [0, 10] }, y: { auto: false, range: [-1, 1] } },
                axes: [
                    { label: 'Модельное время, с', stroke: '#52657e' },
                    { size: 74, stroke: '#52657e' },
                ],
                series: [
                    { label: 'Время, с' },
                    ...definition.series.map(series => ({ label: series.label, stroke: series.color,
                        width: 1.5, points: { show: false } })),
                ],
                cursor: { y: false, drag: { x: true, y: false, setScale: false },
                    sync: { key: syncKey, scales: ['x', null], setSeries: false } },
                hooks: { draw: [drawMarkers] },
            }, definition.data, host);
            instances.push(plot);
            let origin: number | null = null;
            const down = (event: PointerEvent) => { origin = event.button === 0 ? event.clientX : null; };
            const up = (event: PointerEvent) => {
                if (origin === null) return;
                const startX = origin;
                origin = null;
                const left = plot.over.getBoundingClientRect().left;
                const a = plot.posToVal(startX - left, 'x');
                const b = plot.posToVal(event.clientX - left, 'x');
                if (!Number.isFinite(a) || !Number.isFinite(b)) return;
                if (Math.abs(event.clientX - startX) < 4) {
                    inputs.current.onSeek?.(b);
                } else {
                    const min = Math.max(inputs.current.first, Math.min(a, b));
                    const max = Math.max(min + 0.01, Math.max(a, b));
                    setManualRange({ min, max });
                    setFollow(false);
                }
            };
            const cancel = () => { origin = null; };
            const preventDoubleReset = (event: MouseEvent) => {
                event.stopImmediatePropagation();
                setFollow(true);
            };
            plot.over.addEventListener('pointerdown', down);
            plot.over.addEventListener('pointerup', up);
            plot.over.addEventListener('pointercancel', cancel);
            plot.over.addEventListener('pointerleave', cancel);
            plot.over.addEventListener('dblclick', preventDoubleReset, true);
            cleanup.push(() => {
                plot.over.removeEventListener('pointerdown', down);
                plot.over.removeEventListener('pointerup', up);
                plot.over.removeEventListener('pointercancel', cancel);
                plot.over.removeEventListener('pointerleave', cancel);
                plot.over.removeEventListener('dblclick', preventDoubleReset, true);
            });
            const observer = new ResizeObserver(() => {
                if (host.clientWidth > 0) plot.setSize({ width: Math.max(240, host.clientWidth), height: 190 });
            });
            observer.observe(host);
            observers.push(observer);
        });
        charts.current = instances;
        lastData.current = [];
        return () => {
            for (const remove of cleanup) remove();
            for (const observer of observers) observer.disconnect();
            for (const chart of instances) chart.destroy();
            charts.current = [];
            lastData.current = [];
        };
    }, [syncKey]);

    useEffect(() => {
        inputs.current = { eventTimes, playheadTime, onSeek, first, last };
        for (let index = 0; index < charts.current.length; index++) {
            const plot = charts.current[index];
            const data = definitions[index].data;
            plot.batch(() => {
                if (lastData.current[index] !== data) plot.setData(data, false);
                plot.setScale('x', range);
                const visibility = plot.series.slice(1).map(series => series.show !== false);
                plot.setScale('y', visibleYRange(data, range, visibility));
                plot.setSelect({ left: 0, top: 0, width: 0, height: 0 }, false);
            });
            plot.redraw(false);
        }
        lastData.current = definitions.map(definition => definition.data);
    }, [definitions, eventTimes, playheadTime, onSeek, first, last, range.min, range.max]);

    function pan(direction: number) {
        setManualRange(panWindow(range, direction, first, last));
        setFollow(false);
    }
    function full() {
        setManualRange(fullWindow(first, last));
        setFollow(false);
    }
    function changeWindow(value: number) {
        setSeconds(value);
        setFollow(true);
    }

    return <section className="vtol-telemetry" aria-label="Графики" data-x-min={range.min} data-x-max={range.max}>
        <h3>Графики</h3>
        <div className="vtol-telemetry-actions vtol-chart-tools">
            <label className="vtol-follow"><input type="checkbox" checked={follow} onChange={event => {
                if (!event.target.checked) setManualRange(range);
                setFollow(event.target.checked);
            }}/> Auto Follow</label>
            <label>Window <select aria-label="Временное окно" className="speed" value={seconds}
                onChange={event => changeWindow(Number(event.target.value))}>
                {WINDOW_SECONDS.map(value => <option key={value} value={value}>{value} с</option>)}
            </select></label>
            <button type="button" className="secondary-button" onClick={() => pan(-1)}>← Ранее</button>
            <button type="button" className="secondary-button" onClick={() => pan(1)}>Позднее →</button>
            <button type="button" className="secondary-button" onClick={full}>Full</button>
        </div>
        {EMPTY_PLOTS.map((definition, index) => <details className="vtol-plot" key={definition.id} open>
            <summary>{definition.title}</summary>
            <div className="vtol-plot-host" ref={element => { hosts.current[index] = element; }}/>
        </details>)}
        <details className="vtol-plot">
            <summary>События ({record?.events.length ?? 0})</summary>
            <ol className="vtol-event-list">
                {(record?.events ?? []).map((event, index) => <li key={index}>{event.time.toFixed(3)} с · {eventLabels[event.kind]}</li>)}
            </ol>
        </details>
        <p>Выделение интервала отключает Auto Follow. Пунктиром отмечены события. {inReplay && 'Щелчок по графику перематывает запись; синяя линия обозначает текущий отсчёт.'}</p>
    </section>;
}
