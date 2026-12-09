import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimationFrameDriver } from '../application/AnimationFrameDriver.ts';
import { SimulationLoop } from '../application/SimulationLoop.ts';
import { HoverSimulator, type HoveringDemoState } from '../application/HoverSimulator.ts';
import { levelBand, holdBand, holdRegion, targetDistance, type LevelConfig } from '../levels/LevelConfig.ts';
import { medalForVictory, MEDAL_LABELS } from '../levels/Medals.ts';
import { saveVictory } from '../levels/CampaignProgress.ts';
import { Camera } from '../rendering/Camera.ts';
import { SceneRenderer, type DisplayConfig } from '../rendering/SceneRenderer.ts';
import { Replay, REPLAY_SPEEDS } from '../recorder/Replay.ts';
import type { PidGains } from '../../lib/PidController.ts';
import TelemetryCharts, { type HoveringRecord } from './TelemetryCharts.tsx';
import { decodeRecord, encodeRecord, encodeCsv, MAX_RECORD_BYTES } from '../recorder/RecordFormat.ts';
import AttemptResultOverlay, { ATTEMPT_LABELS } from './AttemptResultOverlay.tsx';
import type { AttemptEnd } from '../application/AttemptResult.ts';
import { magnitude } from '../simulation/math/Vec2.ts';
import './hovering.css';

const DEFAULT_DISPLAY: DisplayConfig = { grid: true, hitbox: true, rays: true, points: true, rayOpacity: 0.15 };
const DEFAULT_GAINS: PidGains = { kp: 0, ki: 0, kd: 0 };
const PREFS_KEY = 'radio-lab.vtol.hovering.v1';
const GAIN_MAX = 10;
const displayKeys = ['grid', 'hitbox', 'rays', 'points'] as const;

function loadPreferences(): { display: DisplayConfig; gains: PidGains } {
    try {
        const stored = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null');
        const display = { ...DEFAULT_DISPLAY };
        const gains = { ...DEFAULT_GAINS };
        for (const key of displayKeys) {
            if (typeof stored?.display?.[key] === 'boolean') display[key] = stored.display[key];
        }
        const opacity = stored?.display?.rayOpacity;
        if (typeof opacity === 'number' && opacity >= 0 && opacity <= 1) display.rayOpacity = opacity;
        // Новый сеанс всегда начинается с нулевых коэффициентов.
        return { display, gains };
    } catch { return { display: DEFAULT_DISPLAY, gains: DEFAULT_GAINS }; }
}

interface Runtime {
    readonly loop: SimulationLoop<HoveringDemoState>;
    readonly renderer: SceneRenderer;
}
interface ReplaySession {
    readonly record: HoveringRecord;
    readonly reader: Replay<HoveringDemoState>;
}
function recordedBand(record: HoveringRecord) {
    const rules = record.metadata.objective;
    return record.metadata.scene === undefined || record.metadata.scene.some(element => element.kind === 'hold-band' || element.kind === 'hold-zone' || element.kind === 'hold-circle')
        ? holdRegion(record.metadata.target, rules.tolerance, rules.horizontal, rules.kind) : undefined;
}
interface ReplayView {
    readonly sample: HoveringDemoState;
    readonly index: number;
    readonly playing: boolean;
    readonly speed: number;
}
function replaySnapshot(reader: Replay<HoveringDemoState>): ReplayView {
    return { sample: reader.getSample(), index: reader.index, playing: reader.isPlaying, speed: reader.timeScale };
}
type Control = 'play' | 'pause' | 'stop' | 'reset' | 'first' | 'previous' | 'next';
function ControlIcon({ icon }: { icon: Control }) {
    return <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {icon === 'play' && <path d="M8 5L19 12L8 19Z" fill="currentColor" stroke="none"/>}
        {icon === 'pause' && <path d="M9 5V19M15 5V19" strokeWidth="3"/>}
        {icon === 'stop' && <rect x="6" y="6" width="12" height="12" rx="1" fill="currentColor" stroke="none"/>}
        {icon === 'reset' && <path d="M4 10A8 8 0 1 1 7 19M4 4V10H10"/>}
        {icon === 'first' && <path d="M5 5V19M18 5L8 12L18 19Z"/>}
        {icon === 'previous' && <path d="M15 5L8 12L15 19"/>}
        {icon === 'next' && <path d="M9 5L16 12L9 19"/>}
    </svg>;
}
function ControlButton({ icon, label, disabled, onClick }: { icon: Control; label: string; disabled?: boolean; onClick: () => void }) {
    return <button type="button" className="secondary-button vtol-control" title={label} aria-label={label} disabled={disabled} onClick={onClick}><ControlIcon icon={icon}/></button>;
}

/** Текст редактируемого поля не обязан быть допустимым коэффициентом PID. */
function GainNumberInput({ name, value, disabled, onValue }: {
    readonly name: string;
    readonly value: number;
    readonly disabled: boolean;
    readonly onValue: (value: number) => void;
}) {
    const inputRef = useRef<HTMLInputElement>(null);
    const editing = useRef(false);

    useEffect(() => {
        const input = inputRef.current;
        if (input && (!editing.current || disabled)) {
            input.value = String(value);
            if (disabled) editing.current = false;
        }
    }, [value, disabled]);

    return <input ref={inputRef} type="number" min={0} max={GAIN_MAX} step={0.1}
        defaultValue={value} disabled={disabled} aria-label={name}
        onFocus={() => { editing.current = true; }}
        onChange={event => {
            const next = event.currentTarget.valueAsNumber;
            // Пустой и промежуточный ввод остаётся в DOM, модель не получает NaN.
            if (Number.isFinite(next) && next >= 0 && next <= GAIN_MAX) onValue(next);
        }}
        onBlur={event => {
            editing.current = false;
            if (disabled) return;
            const input = event.currentTarget;
            const parsed = input.valueAsNumber;
            const next = Number.isFinite(parsed) ? Math.min(GAIN_MAX, Math.max(0, parsed)) : 0;
            input.value = String(next);
            onValue(next);
        }}
        onKeyDown={event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                event.currentTarget.blur();
            }
        }}/>;
}

export default function SimulatorPanel({ level }: { readonly level: LevelConfig }) {
    const [preferences, setPreferences] = useState(loadPreferences);
    const [demo] = useState(() => new HoverSimulator(level, preferences.gains));
    const liveBand = levelBand(demo.level);
    const horizontal = level.axes.length === 2;
    const [horGains, setHorGains] = useState(() => demo.getHorGains());
    const [state, setState] = useState(() => demo.getState());
    const [error, setError] = useState('');
    const [copyStatus, setCopyStatus] = useState('');
    const [selectedRecord, setSelectedRecord] = useState<HoveringRecord | null>(null);
    const [liveRecord, setLiveRecord] = useState<HoveringRecord | null>(null);
    const [replayView, setReplayView] = useState<ReplayView | null>(null);
    const [recordStatus, setRecordStatus] = useState('');
    const [replaySpeed, setReplaySpeed] = useState(1);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const runtime = useRef<Runtime | null>(null);
    const replayRef = useRef<ReplaySession | null>(null);
    const failResetTimer = useRef<number | null>(null);
    const { display, gains } = preferences;

    const refreshReplay = useCallback(() => {
        const session = replayRef.current;
        if (!session) return;
        const view = replaySnapshot(session.reader);
        // Жёсткая привязка визуальной камеры при просмотре сохранённого состояния.
        runtime.current?.renderer.reset();
        runtime.current?.renderer.render(view.sample, 0, recordedBand(session.record));
        setReplayView(view);
    }, []);

    const cancelFailReset = useCallback(() => {
        if (failResetTimer.current !== null) {
            window.clearTimeout(failResetTimer.current);
            failResetTimer.current = null;
        }
    }, []);

    // Общий сброс живой симуляции: ручной Reset и автоматический FAIL.
    const resetLive = useCallback(() => {
        cancelFailReset();
        const current = runtime.current;
        if (!current) return;
        current.loop.reset();
        const snapshot = demo.getState();
        // Если пользователь открыл запись во время FAIL, сбрасываем только
        // живую модель: просмотр Replay и его камера не прерываются.
        if (!replayRef.current) {
            current.renderer.reset();
            current.renderer.render(snapshot, 0, levelBand(demo.level));
        }
        setState(snapshot);
    }, [demo, cancelFailReset]);

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) { setError('Canvas 2D недоступен.'); return; }
        const camera = new Camera({ pixelsPerMeter: 48, deadZonePixels: 36, followRate: 6, mode: 'smooth' });
        const renderer = new SceneRenderer(ctx, camera, demo.config.plant);
        renderer.setLabelFontSize(Number.parseFloat(getComputedStyle(canvas).getPropertyValue('--rl-font-chart')));
        let uiElapsed = 0;
        let lastPaused = demo.getState().clock.paused;
        let victorySaved = false;
        const loop = new SimulationLoop(demo, (snapshot, frameSeconds) => {
            renderer.render(snapshot, frameSeconds, liveBand);
            if (snapshot.outcome === 'won' && !victorySaved) {
                victorySaved = true;
                if (!saveVictory(demo.level, snapshot.clock.time)) setRecordStatus('Не удалось сохранить прогресс кампании.');
            } else if (snapshot.outcome !== 'won') victorySaved = false;
            uiElapsed += frameSeconds;
            if (uiElapsed >= 0.1 || lastPaused !== snapshot.clock.paused) {
                uiElapsed = 0;
                lastPaused = snapshot.clock.paused;
                setState(snapshot);
            }
        });
        runtime.current = { loop, renderer };
        const renderCurrent = () => {
            const session = replayRef.current;
            if (session) {
                renderer.reset();
                renderer.render(session.reader.getSample(), 0, recordedBand(session.record));
            } else renderer.render(demo.getState(), 0, liveBand);
        };
        const resize = () => {
            const rect = canvas.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                renderer.resize(rect.width, rect.height, window.devicePixelRatio || 1);
                renderCurrent();
            }
        };
        let replayUiElapsed = 0;
        const driver = new AnimationFrameDriver(seconds => {
            try {
                const session = replayRef.current;
                if (!session) {
                    loop.frame(seconds);
                    // Последний отсчёт и причина FAIL уже записаны. Оставляем
                    // финальный кадр на 2 реальные секунды, независимо от timeScale.
                    const failed = demo.getState();
                    if ((failed.outcome === 'timeout' || failed.outcome === 'crashed') && failResetTimer.current === null) {
                        setState(failed);
                        failResetTimer.current = window.setTimeout(() => {
                            failResetTimer.current = null;
                            const outcome = demo.getState().outcome;
                            if (outcome === 'timeout' || outcome === 'crashed') resetLive();
                        }, 2000);
                    }
                    return;
                }
                if (!session.reader.isPlaying) return;
                session.reader.advance(Math.min(seconds, 0.25));
                renderer.reset();
                const sample = session.reader.getSample();
                renderer.render(sample, 0, recordedBand(session.record));
                replayUiElapsed += seconds;
                if (replayUiElapsed >= 0.1 || !session.reader.isPlaying) {
                    replayUiElapsed = 0;
                    setReplayView({ sample, index: session.reader.index, playing: session.reader.isPlaying, speed: session.reader.timeScale });
                }
            } catch (cause) {
                driver.stop();
                replayRef.current?.reader.pause();
                loop.setPaused(true);
                setState(demo.getState());
                setError(cause instanceof Error ? cause.message : 'Ошибка демонстрации.');
            }
        });
        const observer = new ResizeObserver(resize);
        observer.observe(canvas);
        resize();
        driver.start();
        return () => { cancelFailReset(); driver.stop(); observer.disconnect(); runtime.current = null; };
    }, [demo, resetLive, cancelFailReset]);

    useEffect(() => {
        runtime.current?.renderer.setDisplay(display);
        if (replayRef.current) refreshReplay();
        try { localStorage.setItem(PREFS_KEY, JSON.stringify({ display })); } catch { /* Хранилище недоступно. */ }
    }, [display, preferences, refreshReplay]);

    function setDisplay<K extends keyof DisplayConfig>(key: K, value: DisplayConfig[K]) {
        setPreferences(previous => ({ ...previous, display: { ...previous.display, [key]: value } }));
    }
    function setGain(key: keyof PidGains, value: number) {
        if (replayRef.current || !Number.isFinite(value) || value < 0 || value > GAIN_MAX) return;
        const before = demo.getGains();
        if (before[key] === value) return;
        const next = { ...before, [key]: value };
        demo.setGains(next);
        setPreferences(previous => ({ ...previous, gains: next }));
        setCopyStatus('');
    }
    function setHorGain(key: keyof PidGains, value: number) {
        const before = demo.getHorGains();
        if (!before || replayRef.current || !Number.isFinite(value) || value < 0 || value > GAIN_MAX || before[key] === value) return;
        const next = { ...before, [key]: value };
        demo.setHorGains(next); setHorGains(next); setCopyStatus('');
    }
    const inReplay = selectedRecord !== null && replayView !== null;
    const visible = inReplay ? replayView.sample : state;
    const visibleGains = inReplay ? (visible.pid?.gains ?? (visible.crashTick !== null ? selectedRecord.samples[visible.crashTick]?.pid?.gains : undefined) ?? selectedRecord.metadata.initialGains) : gains;
    const visibleHorGains = inReplay ? (visible.horPid?.gains ?? (visible.crashTick !== null ? selectedRecord.samples[visible.crashTick]?.horPid?.gains : undefined) ?? selectedRecord.metadata.initialHorGains) : horGains;
    async function copyGains(axis: 'vert' | 'hor' | 'both' = 'vert') {
        try {
            await navigator.clipboard.writeText(JSON.stringify(axis === 'both' ? { vert: visibleGains, hor: visibleHorGains } : axis === 'hor' ? visibleHorGains : visibleGains));
            setCopyStatus('Скопировано');
        } catch { setCopyStatus('Копирование недоступно'); }
    }
    const refresh = () => setState(demo.getState());
    const record = demo.recorder.list()[0];
    const recordId = record?.id;
    const sampleCount = record?.samples;
    const endReason = record?.reason;
    useEffect(() => {
        if (recordId === undefined) { setLiveRecord(null); return; }
        setLiveRecord(previous => {
            const same = previous?.summary.id === recordId ? previous : null;
            const delta = demo.recorder.readDelta(recordId, same?.samples.length ?? 0, same?.events.length ?? 0);
            if (!delta) return null;
            if (same && delta.samples.length === 0 && delta.events.length === 0 && same.summary.reason === delta.summary.reason) return same;
            return { summary: delta.summary, metadata: delta.metadata,
                samples: same ? [...same.samples, ...delta.samples] : delta.samples,
                events: same ? [...same.events, ...delta.events] : delta.events };
        });
    }, [demo, recordId, sampleCount, endReason, state.clock.paused, state.clock.timeScale, gains, horGains]);
    const active = demo.recorder.activeId !== null;
    const canReplay = !!record && record.reason !== null && !active;
    const status = inReplay ? (replayView.playing ? 'Replay · воспроизведение' : 'Replay · пауза')
        : state.finished ? (state.outcome === 'stopped' ? 'Остановлено' : 'Демонстрация завершена')
        : state.clock.paused ? (active ? 'Пауза' : 'Готовность') : 'Выполнение';
    const playing = inReplay ? replayView.playing : !state.clock.paused;
    const rules = inReplay ? selectedRecord.metadata.objective : demo.rules;
    const progress = visible.objective;
    const objectiveBand = holdBand(visible.target, rules.tolerance);
    const xBand = rules.horizontal ? holdBand(rules.horizontal.target, rules.horizontal.tolerance) : null;
    const circular = rules.kind === 'hold-circle';
    const actualHeight = visible.plant.centerY - (inReplay ? selectedRecord.metadata.config.plant.groundY : demo.config.plant.groundY);
    const formatObjectiveNumber = (value: number) => value.toLocaleString('ru-RU', { maximumFractionDigits: 3 });
    const holdSeconds = rules.holdTicks * visible.clock.dt;
    const attemptSeconds = rules.durationSeconds;
    const heldSeconds = progress.heldTicks * visible.clock.dt;
    const ended = inReplay ? replayView.index === selectedRecord.samples.length - 1 : state.finished;
    const replayReason = inReplay ? selectedRecord.summary.reason : null;
    const outcome: AttemptEnd | null = !ended ? null : inReplay
        ? replayReason === 'won' || replayReason === 'timeout' || replayReason === 'crashed' || replayReason === 'stopped' ? replayReason
            : 'stopped'
        : state.outcome ?? null;
    const crashing = visible.crashTick !== null && !outcome;
    const result = outcome ? ATTEMPT_LABELS[outcome] : crashing ? { status: 'CRASHED', detail: 'Превышен порог ускорения', style: 'fail' } : null;
    const medalRules = inReplay ? selectedRecord.metadata.medals : demo.level.medals;
    const medal = outcome === 'won' && medalRules ? medalForVictory(visible.clock.time, medalRules) : undefined;
    const levelResult = result ? result.status + ' · ' + result.detail + (medal ? ' · ' + MEDAL_LABELS[medal] : '')
        : progress.enteredTick !== null ? 'Удержание' : 'Вне допуска';

    function enterReplay() {
        if (!canReplay || !record || replayRef.current) return;
        const saved = demo.recorder.read(record.id);
        if (!saved) return;
        const reader = new Replay(saved.samples);
        reader.setTimeScale(replaySpeed);
        replayRef.current = { record: saved, reader };
        runtime.current?.renderer.setGeometry(saved.metadata.config.plant);
        setSelectedRecord(saved);
        setCopyStatus('');
        refreshReplay();
    }
    function leaveReplay() {
        replayRef.current?.reader.pause();
        replayRef.current = null;
        setSelectedRecord(null);
        setReplayView(null);
        setCopyStatus('');
        runtime.current?.renderer.setGeometry(demo.config.plant);
        runtime.current?.renderer.render(demo.getState(), 0, liveBand);
        refresh();
    }
    const seek = useCallback((time: number) => {
        const session = replayRef.current;
        if (!session) return;
        session.reader.pause();
        session.reader.seek(time);
        refreshReplay();
    }, [refreshReplay]);

    function playPause() {
        const session = replayRef.current;
        if (session) {
            if (session.reader.isPlaying) session.reader.pause(); else session.reader.play();
            refreshReplay(); return;
        }
        const loop = runtime.current?.loop;
        if (!loop) return;
        const current = demo.getState();
        if (current.finished) resetLive();
        loop.setPaused(!demo.getState().clock.paused);
        refresh();
    }
    function stop() {
        const session = replayRef.current;
        if (session) { seek(session.reader.firstTime); return; }
        demo.stop();
        refresh();
    }
    function reset() {
        const session = replayRef.current;
        if (session) { seek(session.reader.firstTime); return; }
        resetLive();
    }
    function step(delta: number) {
        replayRef.current?.reader.step(delta);
        refreshReplay();
    }
    function changeSpeed(value: number) {
        const session = replayRef.current;
        if (session) { session.reader.setTimeScale(value); setReplaySpeed(value); refreshReplay(); }
        else { runtime.current?.loop.setTimeScale(value); refresh(); }
    }
    async function importJson(file: File) {
        try {
            if (file.size > MAX_RECORD_BYTES) throw new RangeError('Файл превышает 32 МиБ.');
            const saved = decodeRecord(await file.text());
            if (saved.metadata.objective.id !== demo.level.id) throw new RangeError('Запись относится к другому уровню.');
            if (demo.recorder.importCompleted(saved) === null) throw new RangeError('Сначала завершите эксперимент.');
            if (replayRef.current) leaveReplay();
            refresh();
            setRecordStatus('Запись импортирована.');
        } catch (cause) { setRecordStatus('Импорт не выполнен: ' + (cause instanceof Error ? cause.message : 'некорректный файл')); }
    }
    function exportRecord(format: 'json' | 'csv') {
        try {
            const saved = record && demo.recorder.read(record.id);
            if (!saved) throw new RangeError('Запись не найдена.');
            const text = format === 'json' ? encodeRecord(saved) : encodeCsv(saved);
            const url = URL.createObjectURL(new Blob([text], { type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8' }));
            const anchor = document.createElement('a');
            anchor.href = url; anchor.download = demo.level.route.replace(/\/$/, '') + '-' + saved.summary.id + '.' + format;
            document.body.appendChild(anchor);
            try { anchor.click(); } finally { anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
            setRecordStatus('Файл подготовлен: ' + anchor.download);
        } catch (cause) { setRecordStatus('Экспорт не выполнен: ' + (cause instanceof Error ? cause.message : 'ошибка записи')); }
    }

    // Одинаковые кнопки и обработчики для основной панели и панели графиков.
    const transportControls = (includeSteps: boolean) => <>
            <ControlButton icon={playing ? 'pause' : 'play'} label={playing ? 'Пауза' : inReplay ? 'Воспроизвести' : active ? 'Продолжить' : 'Запустить'}
                disabled={!!error || (inReplay && selectedRecord.samples.length < 2)} onClick={playPause}/>
            <ControlButton icon="stop" label="Stop" disabled={inReplay ? replayView.index === 0 && !playing : !active} onClick={stop}/>
            <ControlButton icon={inReplay ? 'first' : 'reset'} label={inReplay ? 'В начало' : 'Сбросить'} onClick={reset}/>
            {includeSteps && <>
            <ControlButton icon="previous" label="Предыдущий отсчёт" disabled={!inReplay || replayView.index === 0} onClick={() => step(-1)}/>
            <ControlButton icon="next" label="Следующий отсчёт" disabled={!inReplay || replayView.index >= selectedRecord.samples.length - 1} onClick={() => step(1)}/>
            </>}
            <label className="vtol-speed-label">Скорость <select className="speed" value={inReplay ? replayView.speed : state.clock.timeScale} onChange={event => changeSpeed(Number(event.target.value))}>
                {REPLAY_SPEEDS.map(value => <option key={value} value={value}>{value}×</option>)}
            </select></label>
    </>;

    return <section className="lab vtol-panel" aria-label={"Учебный стенд " + demo.level.title}>
        <header className="vtol-panel-header">
            <div><h2>Campaign · {String(demo.level.number).padStart(2, '0')} · {demo.level.title}</h2><p>{demo.level.subtitle}</p></div>
            <span className="vtol-status">{status}</span>
        </header>
        <section className="vtol-objective" aria-label="Задание уровня">
            <div className="vtol-objective-description">
                <h3>Задание</h3>
                {horizontal ? <p>Подберите коэффициенты Vert и Hor, переместите ховер к X = {formatObjectiveNumber(visible.targetX ?? 0)} м и {level.approach === 'raise' ? 'поднимите' : 'опустите'} его на высоту {formatObjectiveNumber(visible.target)} м.</p> : <p>{level.approach === 'lower' ? 'Опустите' : 'Поднимите'} ховер на высоту {formatObjectiveNumber(visible.target)} м и добейтесь {level.approach === 'lower' ? 'устойчивого удержания этой высоты' : 'устойчивого зависания'}, подобрав коэффициенты PID-регулятора.</p>}
                <p>Для прохождения уровня необходимо удерживать центр ховера внутри {circular ? <>зелёного круга (радиус {formatObjectiveNumber(rules.tolerance)} м)</> : <>{xBand ? 'зелёного прямоугольника' : 'зелёного коридора'} ({xBand && <>X: {formatObjectiveNumber(xBand.min)}…{formatObjectiveNumber(xBand.max)} м; Y: </>}{formatObjectiveNumber(objectiveBand.min)}–{formatObjectiveNumber(objectiveBand.max)} м)</>} в течение {formatObjectiveNumber(holdSeconds)} секунд подряд. При выходе из {xBand ? 'зоны' : 'коридора'} таймер сбрасывается.</p>
                <p>Время на выполнение задания — {formatObjectiveNumber(attemptSeconds)} секунд.</p>
            </div>
            <div className="vtol-objective-progress">
                <div className="vtol-objective-row"><strong data-testid="level-result" data-result={result?.style ?? 'pending'}>{levelResult}</strong><span>{heldSeconds.toFixed(2) + ' / ' + holdSeconds.toFixed(2) + ' с'}</span></div>
                <progress aria-label="Время удержания" value={heldSeconds} max={holdSeconds}/>
                {medalRules && <div className="vtol-medal-targets" aria-label="Условия получения медалей"><span data-medal="gold">Золото {medalRules.exclusive ? '<' : '≤'} {formatObjectiveNumber(medalRules.goldSeconds)} с</span><span data-medal="silver">Серебро {medalRules.exclusive ? '<' : '≤'} {formatObjectiveNumber(medalRules.silverSeconds)} с</span><span data-medal="bronze">Бронза ≤ {formatObjectiveNumber(attemptSeconds)} с</span></div>}
            </div>
        </section>
        <div className={'vtol-layout' + (horizontal ? ' vtol-layout-horizontal' : '')}>
            <div className="vtol-stage">
                <div className="vtol-scene-view">
                    <canvas ref={canvasRef} aria-label="Учебный объект над ровной поверхностью"/>
                    {crashing && <AttemptResultOverlay outcome="crashing"/>}
                    {outcome && outcome !== 'stopped' && <AttemptResultOverlay outcome={outcome} medal={medal}/>}
                </div>
                {horizontal ? <div className="vtol-readouts vtol-readouts-planar">
                    <div className="vtol-readout-row" data-axis="hor">
                        <div><span>Время</span><strong>{visible.clock.time.toFixed(2)} с</strong></div>
                        <div><span>X</span><strong data-testid="position-x-readout">{visible.horizontal ? visible.horizontal.centerX.toFixed(3) + ' м' : '—'}</strong></div>
                        <div><span>Скорость X</span><strong>{visible.horizontal ? visible.horizontal.velocity.toFixed(2) + ' м/с' : '—'}</strong></div>
                        <div><span>Ускорение X</span><strong>{visible.horAcceleration === undefined ? '—' : visible.horAcceleration.toFixed(2) + ' м/с²'}</strong></div>
                    </div>
                    <div className="vtol-readout-row" data-axis="vert">
                        <div><span>Модуль ускорения |a|</span><strong data-testid="acceleration-magnitude-readout">{magnitude({ x: visible.horAcceleration ?? 0, y: visible.acceleration }).toFixed(2)} м/с²</strong></div>
                        <div><span>Y</span><strong data-testid="height-readout">{actualHeight.toFixed(3)} м</strong></div>
                        <div><span>Скорость Y</span><strong>{visible.plant.velocity.toFixed(2)} м/с</strong></div>
                        <div><span>Ускорение Y</span><strong data-testid="acceleration-readout">{visible.acceleration.toFixed(2)} м/с²</strong></div>
                    </div>
                    <div className="vtol-target-distance"><span title="Расстояние до центра цели">Tar</span><strong data-testid="target-distance-readout">{visible.horizontal && rules.horizontal ? targetDistance({ x: visible.horizontal.centerX, y: actualHeight }, { x: rules.horizontal.target, y: visible.target }).toFixed(2) + ' м' : '—'}</strong></div>
                </div> : <div className="vtol-readouts">
                    <div><span>Время</span><strong>{visible.clock.time.toFixed(2)} с</strong></div>
                    <div><span>Высота центра</span><strong data-testid="height-readout">{(visible.plant.centerY - (inReplay ? selectedRecord.metadata.config.plant.groundY : demo.config.plant.groundY)).toFixed(3)} м</strong></div>
                    <div><span>Скорость Y</span><strong>{visible.plant.velocity.toFixed(2)} м/с</strong></div>
                    <div><span>Ускорение Y</span><strong data-testid="acceleration-readout">{visible.acceleration === undefined ? '—' : visible.acceleration.toFixed(2) + ' м/с²'}</strong></div>
                </div>}
            </div>
            <aside className={'vtol-sidebar' + (horizontal ? ' vtol-sidebar-horizontal' : '')}>
                {(horizontal ? ['vert','hor'] as const : ['vert'] as const).map(axis => {
                    const axisGains = axis === 'vert' ? visibleGains : visibleHorGains ?? DEFAULT_GAINS;
                    const axisPid = axis === 'vert' ? visible.pid : visible.horPid;
                    const edit = axis === 'vert' ? setGain : setHorGain;
                    const prefix = axis === 'hor' ? 'Hor ' : '';
                    return <fieldset className="vtol-vert" key={axis}>
                    <legend>{axis === 'vert' ? 'Vert' : 'Hor'}</legend>
                    <button className="secondary-button vtol-copy-pid" type="button" onClick={()=>void copyGains(axis)}>Copy PID</button>
                    {(['kp', 'ki', 'kd'] as const).map(key => <label key={key} className="vtol-gain">
                        <span>{key === 'kp' ? 'Kp' : key === 'ki' ? 'Ki' : 'Kd'}</span>
                        <input type="range" min={0} max={GAIN_MAX} step={0.1} value={axisGains[key]} disabled={inReplay || visible.crashTick !== null}
                            aria-label={prefix + key + ' — ползунок'} onChange={event => edit(key, event.target.valueAsNumber)}/>
                        <GainNumberInput name={prefix + key + ' — значение'} value={axisGains[key]} disabled={inReplay || visible.crashTick !== null}
                            onValue={value => edit(key, value)}/>
                    </label>)}
                    {!horizontal && <p className="vtol-muted">Коэффициенты применяются на следующем шаге модели. В Replay показаны коэффициенты последнего записанного шага.</p>}
                    <dl className="vtol-pid-readout">
                        <dt>Задание</dt><dd>{(axis === 'vert' ? visible.target : visible.targetX ?? 0).toFixed(3)} м</dd>
                        <dt>Ошибка</dt><dd>{axisPid ? axisPid.state.error.toFixed(3) + ' м' : '—'}</dd>
                        {(['p', 'i', 'd', 'output'] as const).map(key => <div key={key}>
                            <dt>{key === 'output' ? 'Выход PID' : key.toUpperCase()}</dt>
                            <dd>{axisPid ? axisPid.state[key].toFixed(3) + ' Н' : '—'}</dd>
                        </div>)}
                        <dt>Raw Command</dt><dd>{axisPid?.actuation ? axisPid.actuation.rawCommand.toFixed(1) + ' %' : '—'}</dd>
                        <dt>Limited Command</dt><dd data-testid={axis === 'hor' ? 'hor-limited-command' : 'limited-command'}>{axisPid?.actuation ? axisPid.actuation.command.toFixed(1) + ' %' : '—'}</dd>
                        <dt>Actual Force</dt><dd data-testid={axis === 'hor' ? 'hor-actual-force' : 'actual-force'}>{axisPid?.actuation ? axisPid.actuation.actualForce.toFixed(3) + ' Н' : '—'}</dd>
                        <dt>Насыщение</dt><dd className={axisPid?.actuation?.saturated ? 'vtol-sat-active' : ''} data-testid={axis === 'hor' ? 'hor-saturation' : 'saturation'}>{axisPid?.actuation ? (axisPid.actuation.saturated ? 'SAT' : 'Нет') : '—'}</dd>
                    </dl>
                    <p className="vtol-muted" title="Время начала шага PID">PID · t: <span className="vtol-numeric">{axisPid ? axisPid.time.toFixed(2) + '\u00a0с' : '—'}</span></p>
                    {axis === 'vert' && <p className="vtol-copy-status" role="status">{copyStatus}</p>}
                </fieldset>})}
                {horizontal && <><p className="vtol-muted vtol-axis-note">Коэффициенты действуют со следующего шага. В Replay — данные записи.</p><button className="secondary-button vtol-copy-all" type="button" onClick={()=>void copyGains('both')}>Copy All PID</button></>}
            </aside>
        </div>
        <div className="vtol-toolbar" aria-label="Управление">
            {transportControls(true)}
        </div>
        <div className="vtol-timeline">
            <label><span>Время: {visible.clock.time.toFixed(2)} / {(inReplay ? selectedRecord.samples.at(-1)!.clock.time : demo.level.durationSeconds).toFixed(2)} с</span>
                <input aria-label="Перемотка записи" type="range" min={0} max={inReplay ? Math.max(1, selectedRecord.samples.length - 1) : demo.level.durationSeconds / demo.config.clock.dt}
                    step={1} value={inReplay ? replayView.index : state.clock.tick} disabled={!inReplay || selectedRecord.samples.length < 2}
                    onChange={event => { if (selectedRecord) seek(selectedRecord.samples[Number(event.target.value)].clock.time); }}/>
            </label>
        </div>
        <div className="vtol-mode" aria-label="Режим">
            <button type="button" className="secondary-button" aria-pressed={!inReplay} onClick={leaveReplay}>Simulation</button>
            <button type="button" className="secondary-button" aria-pressed={inReplay} disabled={!canReplay} onClick={enterReplay}>Flight Recorder</button>
        </div>
        <details className="vtol-display">
            <summary>⚙ Отображение</summary>
            {displayKeys.map((key, index) => <label key={key}>
                <input type="checkbox" checked={display[key]} onChange={event => setDisplay(key, event.target.checked)}/>
                {['Сетка', 'Хитбокс', 'Лучи лидара', 'Точки измерений'][index]}
            </label>)}
            <label className="vtol-opacity">Непрозрачность лучей: {Math.round(display.rayOpacity * 100)}%
                <input type="range" min={0} max={1} step={0.01} value={display.rayOpacity} onChange={event => setDisplay('rayOpacity', event.target.valueAsNumber)}/>
            </label>
        </details>
        <section className="vtol-recorder" aria-label="Последняя запись">
            <h3>Последняя запись</h3>
            <div className="vtol-record-row">
                <span>{record ? record.duration.toFixed(2) + ' с · ' + record.samples + ' отсч.' : 'Нет записи'}</span>
                <button className="secondary-button" type="button" disabled={!canReplay} onClick={() => exportRecord('json')}>JSON</button>
                <button className="secondary-button" type="button" disabled={!canReplay} onClick={() => exportRecord('csv')}>CSV</button>
                <label className="vtol-import">Импорт JSON
                    <input type="file" accept=".json,application/json" disabled={active} onChange={event => {
                        const file = event.target.files?.[0]; event.target.value = ''; if (file) void importJson(file);
                    }}/>
                </label>
            </div>
            <p className="vtol-record-status" role="status">{recordStatus}</p>
            <TelemetryCharts horizontal={horizontal} transport={transportControls(false)} geometry={demo.config.plant} impactLimit={demo.destructionEnabled ? demo.level.failure.impactLimit : null} record={inReplay ? selectedRecord : liveRecord?.summary.id === recordId ? liveRecord : null}
                playheadTime={inReplay ? visible.clock.time : undefined} onSeek={inReplay ? seek : undefined}/>
        </section>
        {error && <p className="vtol-error" role="alert">{error}</p>}
        <p className="note">{!(inReplay ? selectedRecord.metadata.destructionEnabled : demo.destructionEnabled) && <strong>Экспериментальный режим: разрушение при ударе отключено. </strong>}Продолжительность эксперимента ограничена {demo.level.durationSeconds} секундами модельного времени. Stop сохраняет последнюю запись. Новый запуск заменяет её. Успешное удержание завершает попытку досрочно. При разрушении тяга отключается, физика и запись продолжаются ещё одну секунду модельного времени.</p>
    </section>;
}
