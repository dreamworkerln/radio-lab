import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { buildTelemetryPlots } from '../recorder/Telemetry.ts';
import { AutoYRange, fullWindow, includeReferenceRange, panWindow, rollingWindow, visibleYRange, WINDOW_SECONDS, type PlotRange } from '../recorder/PlotWindow.ts';
import { clampPlotHeight, migrateLegacyPlotPreferences, normalizePlotPreferences, MIN_PLOT_HEIGHT, MAX_PLOT_HEIGHT, type PlotPreference } from '../recorder/PlotPreferences.ts';
import type { VerticalPlantConfig } from '../simulation/physics/VerticalPlant.ts';
import PlotSettingsPanel from './PlotSettingsPanel.tsx';
import type { ExperimentRecord, EventKind } from '../recorder/FlightRecorder.ts';
import { DEMO_CONFIG, type HoveringDemoState, type RecordingMetadata } from '../application/HoveringDemo.ts';

export type HoveringRecord = ExperimentRecord<HoveringDemoState, RecordingMetadata>;
const EMPTY_PLOTS = buildTelemetryPlots([], DEMO_CONFIG.plant);
const PLANAR_PLOTS = buildTelemetryPlots([], DEMO_CONFIG.plant, true);
const COMMAND_LIMITS = [-100, 100] as const;
const COMMAND_REFERENCE_RANGE = { min: -110, max: 110 };
const WINDOW_KEY = 'radio-lab.vtol.plot-window.v1';
const PLOT_KEY = 'radio-lab.vtol.plot-preferences.v2';
const LEGACY_PLOT_KEY = 'radio-lab.vtol.plot-preferences.v1';
function loadPlotPreferences() {
    try {
        const stored = localStorage.getItem(PLOT_KEY);
        const value = stored === null ? migrateLegacyPlotPreferences(JSON.parse(localStorage.getItem(LEGACY_PLOT_KEY) ?? 'null')) : JSON.parse(stored);
        return normalizePlotPreferences(value, PLANAR_PLOTS);
    }
    catch { return normalizePlotPreferences(null, PLANAR_PLOTS); }
}
const eventLabels: Record<EventKind, string> = {
    start: 'Запуск', pause: 'Пауза', resume: 'Продолжение', settings: 'Изменение настроек', crash: 'CRASHED · превышен порог ускорения', finish: 'Завершение',
};
function loadWindow(): number {
    try {
        const value = Number(localStorage.getItem(WINDOW_KEY));
        return WINDOW_SECONDS.some(item => item === value) ? value : 10;
    } catch { return 10; }
}

export default function TelemetryCharts({ record, playheadTime, onSeek, geometry, impactLimit: levelImpactLimit, transport, horizontal = false }: {
    readonly transport: ReactNode;
    readonly horizontal?: boolean;
    readonly geometry: VerticalPlantConfig;
    readonly impactLimit: number | null;
    readonly record: HoveringRecord | null;
    readonly playheadTime?: number;
    readonly onSeek?: (time: number) => void;
}) {
    const syncKey = useId();
    const emptyPlots = horizontal ? PLANAR_PLOTS : EMPTY_PLOTS;
    const [axisView, setAxisView] = useState<'vert' | 'hor' | 'both'>('both');
    const charts = useRef<uPlot[]>([]);
    // uPlot 1.6.32 вызывает scale.range даже при явном setScale на пустых данных.
    // Диапазон принадлежит GUI, библиотека получает отдельные объекты/массивы.
    const desiredRanges = useRef(emptyPlots.map(() => ({ x: { min: 0, max: 10 }, y: { min: -1, max: 1 } })));
    const hosts = useRef<(HTMLDivElement | null)[]>([]);
    const [seconds, setSeconds] = useState(loadWindow);
    const [preferences, setPreferences] = useState(loadPlotPreferences);
    const preferencesRef = useRef(preferences);
    const autoRanges = useRef(emptyPlots.map(() => new AutoYRange()));
    const previousWindow = useRef<PlotRange | null>(null);
    const [openPlot, setOpenPlot] = useState<string | null>(null);
    const heightDrag = useRef<{ id: string; pointer: number; start: number; height: number } | null>(null);
    const updatePlot = useCallback((id: string, patch: Partial<PlotPreference>) => {
        setPreferences(previous => {
            const before = previous[id];
            if (patch.visible && patch.visible.every((value, index) => value === before.visible[index])
                && Object.keys(patch).length === 1) return previous;
            return { ...previous, [id]: { ...before, ...patch } };
        });
    }, []);
    const [follow, setFollow] = useState(true);
    const [manualRange, setManualRange] = useState<PlotRange>({ min: 0, max: 10 });
    const definitions = useMemo(() => buildTelemetryPlots(record?.samples ?? [], record?.metadata.config.plant ?? geometry, horizontal), [record, geometry, horizontal]);
    const first = record?.samples[0]?.clock.time ?? 0;
    const last = record?.samples.at(-1)?.clock.time ?? first;
    const inReplay = onSeek !== undefined;
    const range = follow ? rollingWindow(playheadTime ?? last, seconds, first) : manualRange;
    const eventTimes = useMemo(() => [...new Set((record?.events ?? []).filter(event => event.kind === 'settings'
        || event.kind === 'pause' || event.kind === 'resume').map(event => event.time))], [record]);
    const crashTimes = useMemo(() => (record?.events ?? []).filter(event => event.kind === 'crash').map(event => event.time), [record]);
    const impactLimit = record ? (record.metadata.destructionEnabled ? record.metadata.impactLimit : null) : levelImpactLimit;
    const inputs = useRef({ eventTimes, crashTimes, playheadTime, onSeek, first, last, impactLimit });
    const lastData = useRef<readonly unknown[]>([]);

    useEffect(() => {
        setFollow(true);
        for (const axis of autoRanges.current) axis.reset();
    }, [record?.summary.id, inReplay]);
    useEffect(() => {
        try { localStorage.setItem(WINDOW_KEY, String(seconds)); } catch { /* Хранилище недоступно. */ }
    }, [seconds]);
    useEffect(() => {
        preferencesRef.current = preferences;
        try { localStorage.setItem(PLOT_KEY, JSON.stringify(preferences)); } catch { /* Хранилище недоступно. */ }
    }, [preferences]);
    useEffect(() => {
        if (!openPlot) return;
        const outside = (event: PointerEvent) => {
            if (!(event.target instanceof Element) || !event.target.closest('[data-plot-settings], [data-plot-gear]')) setOpenPlot(null);
        };
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpenPlot(null); };
        document.addEventListener('pointerdown', outside, true);
        document.addEventListener('keydown', escape);
        return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', escape); };
    }, [openPlot]);

    useEffect(() => {
        const instances: uPlot[] = [];
        const observers: ResizeObserver[] = [];
        const cleanup: (() => void)[] = [];
        let clearFrame: number | null = null;
        const clearSelections = () => {
            for (const chart of instances) chart.setSelect({ left: 0, top: 0, width: 0, height: 0 }, false);
        };
        const cancelPendingClear = () => {
            if (clearFrame !== null) cancelAnimationFrame(clearFrame);
            clearFrame = null;
        };
        // uPlot синхронизирует drag через мышиные события после pointerup.
        // Повторная очистка на следующем кадре выполняется после всех обработчиков mouseup.
        const clearAfterRelease = () => {
            cancelPendingClear();
            clearSelections();
            clearFrame = requestAnimationFrame(() => { clearFrame = null; clearSelections(); });
        };
        window.addEventListener('mouseup', clearAfterRelease);
        window.addEventListener('blur', clearAfterRelease);
        // Оси рамки и видимые нулевые оси контрастнее вспомогательной сетки.
        const drawCoordinateAxes = (plot: uPlot) => {
            const { left, top, width, height } = plot.bbox;
            const x = plot.scales.x, y = plot.scales.y;
            if (width <= 0 || height <= 0 || x.min == null || x.max == null || y.min == null || y.max == null) return;
            const ctx = plot.ctx;
            const right = left + width, bottom = top + height;
            const ratio = uPlot.pxRatio;
            ctx.save();
            try {
                ctx.strokeStyle = '#283444';
                ctx.lineWidth = 1.25 * ratio;
                ctx.setLineDash([]);
                ctx.beginPath();
                ctx.moveTo(left, top); ctx.lineTo(left, bottom); ctx.lineTo(right, bottom);
                // При прокрутке или Fixed Y ноль может находиться вне окна.
                if (y.min <= 0 && y.max >= 0) {
                    const zeroY = plot.valToPos(0, 'y', true);
                    if (Math.abs(zeroY - bottom) > ratio) {
                        ctx.moveTo(left, zeroY); ctx.lineTo(right, zeroY);
                    }
                }
                if (x.min <= 0 && x.max >= 0) {
                    const zeroX = plot.valToPos(0, 'x', true);
                    if (Math.abs(zeroX - left) > ratio) {
                        ctx.moveTo(zeroX, top); ctx.lineTo(zeroX, bottom);
                    }
                }
                ctx.stroke();
            } finally { ctx.restore(); }
        };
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
                ctx.strokeStyle = '#d53b45'; ctx.lineWidth = 2 * uPlot.pxRatio;
                ctx.setLineDash([5 * uPlot.pxRatio, 3 * uPlot.pxRatio]);
                for (const time of inputs.current.crashTimes) {
                    if (time < min || time > max) continue;
                    const x = plot.valToPos(time, 'x', true);
                    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + height); ctx.stroke();
                    ctx.fillStyle = '#d53b45';
                    ctx.font = (12 * uPlot.pxRatio) + 'px sans-serif';
                    ctx.fillText('CRASHED', Math.max(left + 3, Math.min(x + 4 * uPlot.pxRatio, left + width - ctx.measureText('CRASHED').width - 3)), top + 14 * uPlot.pxRatio);
                }
                const time = inputs.current.playheadTime;
                if (time !== undefined && time >= min && time <= max) {
                    const x = plot.valToPos(time, 'x', true);
                    ctx.strokeStyle = '#287ab9'; ctx.setLineDash([]);
                    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + height); ctx.stroke();
                }
            } finally { ctx.restore(); }
        };

        emptyPlots.forEach((definition, index) => {
            const host = hosts.current[index];
            if (!host) return;
            const chartFontSize = Number.parseFloat(getComputedStyle(host).getPropertyValue('--rl-font-chart')) || 15;
            const chartFont = `${chartFontSize}px sans-serif`;
            const pref = preferencesRef.current[definition.id];
            const desired = desiredRanges.current[index];
            const publishScale = (self: uPlot) => {
                const x = self.scales.x, y = self.scales.y;
                if (x.min != null && x.max != null) {
                    host.dataset.xMin = String(x.min); host.dataset.xMax = String(x.max);
                }
                if (y.min != null && y.max != null) {
                    host.dataset.yMin = String(y.min); host.dataset.yMax = String(y.max);
                }
            };
            const drawLimits = (self: uPlot) => {
                const magnitudePlot = definition.id === 'acceleration-magnitude';
                const acceleration = magnitudePlot || (definition.id === 'acceleration' && !horizontal);
                if (!definition.id.endsWith('command') && !acceleration) return;
                const threshold = inputs.current.impactLimit;
                const limits = acceleration ? (threshold === null ? [] : magnitudePlot ? [threshold] : [-threshold, threshold]) : COMMAND_LIMITS;
                const { min, max } = self.scales.y;
                const { left, top, width, height } = self.bbox;
                if (min == null || max == null || height <= 0 || width <= 0) return;
                const ctx = self.ctx;
                const ratio = uPlot.pxRatio;
                const visible: number[] = [];
                ctx.save();
                try {
                    ctx.beginPath(); ctx.rect(left, top, width, height); ctx.clip();
                    ctx.strokeStyle = acceleration ? '#ae4860' : '#ad6c19';
                    ctx.fillStyle = acceleration ? '#ae4860' : '#ad6c19';
                    ctx.lineWidth = ratio;
                    ctx.font = (chartFontSize * ratio) + 'px sans-serif';
                    ctx.textAlign = 'right';
                    for (const limit of limits) {
                        if (limit < min || limit > max) continue;
                        const y = self.valToPos(limit, 'y', true);
                        ctx.setLineDash([5 * ratio, 4 * ratio]);
                        ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(left + width, y); ctx.stroke();
                        ctx.setLineDash([]);
                        const label = magnitudePlot ? String(limit) : (limit > 0 ? '+' : '−') + Math.abs(limit);
                        const labelY = Math.max(top + (chartFontSize + 2) * ratio, Math.min(top + height - 3 * ratio, y - 3 * ratio));
                        ctx.fillText(label, left + width - 5 * ratio, labelY);
                        visible.push(limit);
                    }
                } finally { ctx.restore(); }
                if (acceleration) host.dataset.accelerationLimits = visible.join(',');
                else host.dataset.commandLimits = visible.join(',');
            };
            const plot = new uPlot({
                width: Math.max(240, host.clientWidth), height: pref.height,
                scales: {
                    x: { time: false, auto: false, range: () => [desired.x.min, desired.x.max] },
                    y: { auto: false, range: () => [desired.y.min, desired.y.max] },
                },
                axes: [
                    { label: 'Модельное время, с', font: chartFont, labelFont: chartFont, size: 38, labelSize: 26, stroke: '#283444', grid: { stroke: '#e1e6ed', width: 1 }, ticks: { stroke: '#52657e' } },
                    { size: 92, font: chartFont, stroke: '#283444', grid: { stroke: '#e1e6ed', width: 1 }, ticks: { stroke: '#52657e' } },
                ],
                series: [
                    { label: 'Время, с' },
                    ...definition.series.map((series, seriesIndex) => ({ label: series.label, stroke: series.color,
                        show: pref.visible[seriesIndex], width: 1.5, points: { show: false } })),
                ],
                cursor: { y: false, drag: { x: true, y: false, setScale: false },
                    sync: { key: syncKey, scales: ['x', null], setSeries: false } },
                hooks: { draw: [drawCoordinateAxes, drawMarkers, drawLimits, publishScale], setScale: [publishScale], ready: [publishScale], setSeries: [self => {
                    const visible = self.series.slice(1).map(series => series.show !== false);
                    updatePlot(definition.id, { visible });
                }] },
            }, definition.data, host);
            instances.push(plot);
            let origin: { x: number; value: number; range: PlotRange; width: number; dragged: boolean } | null = null;
            const down = (event: PointerEvent) => {
                const { min, max } = plot.scales.x;
                if (event.button !== 0 || min == null || max == null || max <= min) { origin = null; return; }
                cancelPendingClear();
                clearSelections();
                const box = plot.over.getBoundingClientRect();
                origin = { x: event.clientX, value: plot.posToVal(event.clientX - box.left, 'x'), range: { min, max }, width: box.width, dragged: false };
            };
            const move = (event: PointerEvent) => {
                if (!origin || origin.dragged || Math.abs(event.clientX - origin.x) < 4) return;
                origin.dragged = true;
                setManualRange(origin.range);
                setFollow(false);
            };
            const up = (event: PointerEvent) => {
                if (origin === null) { clearAfterRelease(); return; }
                const start = origin;
                origin = null;
                const a = start.value;
                const b = Math.max(start.range.min, Math.min(start.range.max, a + (event.clientX - start.x) / Math.max(1, start.width) * (start.range.max - start.range.min)));
                if (!Number.isFinite(a) || !Number.isFinite(b)) { clearAfterRelease(); return; }
                if (Math.abs(event.clientX - start.x) < 4 && !start.dragged) {
                    inputs.current.onSeek?.(b);
                } else {
                    const min = Math.max(inputs.current.first, Math.min(a, b));
                    const max = Math.max(min + 0.01, Math.max(a, b));
                    setManualRange({ min, max });
                    setFollow(false);
                }
                clearAfterRelease();
            };
            const cancel = () => { origin = null; clearAfterRelease(); };
            const preventDoubleReset = (event: MouseEvent) => {
                event.stopImmediatePropagation();
                clearAfterRelease();
                setFollow(true);
            };
            plot.over.addEventListener('pointerdown', down);
            plot.over.addEventListener('pointerup', up);
            plot.over.addEventListener('pointermove', move);
            plot.over.addEventListener('pointercancel', cancel);
            plot.over.addEventListener('pointerleave', cancel);
            plot.over.addEventListener('dblclick', preventDoubleReset, true);
            cleanup.push(() => {
                plot.over.removeEventListener('pointerdown', down);
                plot.over.removeEventListener('pointerup', up);
                plot.over.removeEventListener('pointermove', move);
                plot.over.removeEventListener('pointercancel', cancel);
                plot.over.removeEventListener('pointerleave', cancel);
                plot.over.removeEventListener('dblclick', preventDoubleReset, true);
            });
            const observer = new ResizeObserver(() => {
                if (host.clientWidth > 0) plot.setSize({ width: Math.max(240, host.clientWidth), height: preferencesRef.current[definition.id].height });
            });
            observer.observe(host);
            observers.push(observer);
        });
        charts.current = instances;
        lastData.current = [];
        return () => {
            window.removeEventListener('mouseup', clearAfterRelease);
            window.removeEventListener('blur', clearAfterRelease);
            cancelPendingClear();
            for (const remove of cleanup) remove();
            for (const observer of observers) observer.disconnect();
            for (const chart of instances) chart.destroy();
            charts.current = [];
            lastData.current = [];
        };
    }, [syncKey, updatePlot, emptyPlots, horizontal]);

    useEffect(() => {
        inputs.current = { eventTimes, crashTimes, playheadTime, onSeek, first, last, impactLimit };
        const before = previousWindow.current;
        if (!follow && before && (before.min !== range.min || before.max !== range.max)) {
            for (const axis of autoRanges.current) axis.reset();
        }
        previousWindow.current = range;
        const now = performance.now() / 1000;
        for (let index = 0; index < charts.current.length; index++) {
            const plot = charts.current[index];
            const data = definitions[index].data;
            const pref = preferences[definitions[index].id];
            const host = hosts.current[index];
            let y: PlotRange;
            if (pref.mode === 'fixed') {
                y = { min: pref.min, max: pref.max };
                autoRanges.current[index].reset();
            } else {
                const candidate = visibleYRange(data, range, pref.visible);
                y = autoRanges.current[index].update(definitions[index].id.endsWith('command')
                    ? includeReferenceRange(candidate, COMMAND_REFERENCE_RANGE) : candidate, now);
            }
            const desired = desiredRanges.current[index];
            desired.x = { ...range };
            desired.y = { ...y };
            plot.batch(() => {
                if (lastData.current[index] !== data) plot.setData(data, false);
                pref.visible.forEach((show, i) => {
                    if ((plot.series[i + 1].show !== false) !== show) plot.setSeries(i + 1, { show }, false);
                });
                plot.setScale('x', { ...desired.x });
                plot.setScale('y', { ...desired.y });
                if (host && host.clientWidth > 0 && plot.height !== pref.height) {
                    plot.setSize({ width: Math.max(240, host.clientWidth), height: pref.height });
                }
            });
            // Атрибуты для проверки интеграции публикуются из реальных scales через hooks.
            plot.redraw(false);
        }
        lastData.current = definitions.map(definition => definition.data);
    }, [definitions, eventTimes, crashTimes, playheadTime, onSeek, first, last, range.min, range.max, preferences, follow, impactLimit]);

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
            <div className="vtol-chart-transport" role="group" aria-label="Управление у графиков">{transport}</div>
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
        {horizontal && <div className="vtol-axis-switch" role="group" aria-label="Оси графиков">{(['vert','hor','both'] as const).map(mode => <button key={mode} type="button" className="secondary-button" aria-pressed={axisView === mode} onClick={() => {setAxisView(mode);setOpenPlot(null);}}>{mode === 'vert' ? 'Vert' : mode === 'hor' ? 'Hor' : 'Vert + Hor'}</button>)}</div>}
        <div className={horizontal && axisView === 'both' ? 'vtol-plots-two' : 'vtol-plots-single'}>
        {emptyPlots.map((definition, index) => {
            const pref = preferences[definition.id];
            const open = openPlot === definition.id && !pref.collapsed;
            return <article className={'vtol-plot vtol-configurable-plot' + (definition.id === 'acceleration-magnitude' ? ' vtol-plot-common' : '')} key={definition.id} data-plot-id={definition.id} hidden={horizontal && definition.id !== 'acceleration-magnitude' && axisView !== 'both' && (definition.id.startsWith('hor-') !== (axisView === 'hor'))}
                data-height={pref.height} data-y-mode={pref.mode}>
                <header className="vtol-plot-header">
                    <strong>{definition.title}</strong>
                    <button className="secondary-button vtol-plot-button" type="button" data-plot-gear
                        aria-label={'Настройки ' + definition.title} aria-expanded={open} disabled={pref.collapsed}
                        title="Настройки графика" onClick={() => setOpenPlot(open ? null : definition.id)}>⚙</button>
                    <button className="secondary-button vtol-plot-button" type="button"
                        aria-label={(pref.collapsed ? 'Развернуть ' : 'Свернуть ') + definition.title} aria-expanded={!pref.collapsed}
                        title={pref.collapsed ? 'Развернуть' : 'Свернуть'} onClick={() => {
                            setOpenPlot(null); updatePlot(definition.id, { collapsed: !pref.collapsed });
                        }}>{pref.collapsed ? '▾' : '▴'}</button>
                </header>
                <div className="vtol-plot-body" hidden={pref.collapsed}>
                    <div className="vtol-plot-host" ref={element => { hosts.current[index] = element; }}/>
                    <div className="vtol-plot-resize" role="separator" aria-orientation="horizontal"
                        aria-label={'Высота ' + definition.title} aria-valuemin={MIN_PLOT_HEIGHT} aria-valuemax={MAX_PLOT_HEIGHT}
                        aria-valuenow={pref.height} tabIndex={0}
                        onPointerDown={event => {
                            if (event.button !== 0) return;
                            event.preventDefault();
                            event.currentTarget.setPointerCapture(event.pointerId);
                            heightDrag.current = { id: definition.id, pointer: event.pointerId, start: event.clientY, height: pref.height };
                        }} onPointerMove={event => {
                            const drag = heightDrag.current;
                            if (!drag || drag.id !== definition.id || drag.pointer !== event.pointerId) return;
                            updatePlot(definition.id, { height: clampPlotHeight(drag.height + event.clientY - drag.start) });
                        }} onPointerUp={() => { heightDrag.current = null; }} onPointerCancel={() => { heightDrag.current = null; }}
                        onLostPointerCapture={() => { heightDrag.current = null; }}
                        onKeyDown={event => {
                            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                            event.preventDefault();
                            updatePlot(definition.id, { height: clampPlotHeight(pref.height + (event.key === 'ArrowDown' ? 10 : -10)) });
                        }}/>
                </div>
                {open && <PlotSettingsPanel title={definition.title} preference={pref} series={definition.series}
                    onChange={patch => updatePlot(definition.id, patch)} onClose={() => setOpenPlot(null)}/>}
            </article>;
        })}
        </div>
        <details className="vtol-plot">
            <summary>События ({record?.events.length ?? 0})</summary>
            <ol className="vtol-event-list">
                {(record?.events ?? []).map((event, index) => <li key={index}>{event.time.toFixed(3)} с · {eventLabels[event.kind]}</li>)}
            </ol>
        </details>
        <p>Выделение интервала отключает Auto Follow. Вертикальным пунктиром отмечены события, красным — разрушение; горизонтальные линии Command обозначают пределы ±100%, {impactLimit === null ? 'разрушение при ударе отключено.' : horizontal ? 'общий график |a| остаётся при любом выборе осей; порог разрушения при контакте отображается на нём, если входит в диапазон Y.' : 'а линии ускорения — порог удара, если он попадает в диапазон оси Y.'} {inReplay && 'Щелчок по графику перематывает запись; синяя линия обозначает текущий отсчёт.'}</p>
    </section>;
}
