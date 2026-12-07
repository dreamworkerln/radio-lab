import { useEffect, useRef, useState } from 'react';
import { AnimationFrameDriver } from '../application/AnimationFrameDriver.ts';
import { SimulationLoop } from '../application/SimulationLoop.ts';
import { DEMO_CONFIG, DEMO_DURATION_SECONDS, HoveringDemo, type HoveringDemoState } from '../application/HoveringDemo.ts';
import { Camera } from '../rendering/Camera.ts';
import { SceneRenderer, type DisplayConfig } from '../rendering/SceneRenderer.ts';
import type { PidGains } from '../../lib/PidController.ts';
import type { HoveringRecord } from './TelemetryCharts.tsx';
import ReplayPanel from './ReplayPanel.tsx';
import './hovering.css';

const DEFAULT_DISPLAY: DisplayConfig = { grid: true, hitbox: true, rays: true, points: true, rayOpacity: 0.15 };
const DEFAULT_GAINS: PidGains = { kp: 0, ki: 0, kd: 0 };
const SPEEDS = [0.1, 0.25, 0.5, 1, 2, 5, 10];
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
        for (const key of ['kp', 'ki', 'kd'] as const) {
            const value = stored?.gains?.[key];
            if (typeof value === 'number' && value >= 0 && value <= GAIN_MAX) gains[key] = value;
        }
        return { display, gains };
    } catch {
        return { display: DEFAULT_DISPLAY, gains: DEFAULT_GAINS };
    }
}

interface Runtime {
    readonly loop: SimulationLoop<HoveringDemoState>;
    readonly renderer: SceneRenderer;
}

export default function HoveringPanel() {
    const [preferences, setPreferences] = useState(loadPreferences);
    const [demo] = useState(() => new HoveringDemo(preferences.gains));
    const [state, setState] = useState(() => demo.getState());
    const [error, setError] = useState('');
    const [copyStatus, setCopyStatus] = useState('');
    const [selectedRecord, setSelectedRecord] = useState<HoveringRecord | null>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const runtime = useRef<Runtime | null>(null);
    const { display, gains } = preferences;

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) {
            setError('Canvas 2D недоступен.');
            return;
        }
        const camera = new Camera({ pixelsPerMeter: 48, deadZonePixels: 36, followRate: 6, mode: 'smooth' });
        const renderer = new SceneRenderer(ctx, camera, DEMO_CONFIG.plant);
        let uiElapsed = 0;
        let lastPaused = demo.getState().clock.paused;
        const loop = new SimulationLoop(demo, (snapshot, frameSeconds) => {
            renderer.render(snapshot, frameSeconds);
            uiElapsed += frameSeconds;
            if (uiElapsed >= 0.1 || lastPaused !== snapshot.clock.paused) {
                uiElapsed = 0;
                lastPaused = snapshot.clock.paused;
                setState(snapshot);
            }
        });
        runtime.current = { loop, renderer };
        const resize = () => {
            const rect = canvas.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                renderer.resize(rect.width, rect.height, window.devicePixelRatio || 1);
                renderer.render(demo.getState(), 0);
            }
        };
        const driver = new AnimationFrameDriver(seconds => {
            try {
                loop.frame(seconds);
            } catch (cause) {
                driver.stop();
                loop.setPaused(true);
                setState(demo.getState());
                setError(cause instanceof Error ? cause.message : 'Ошибка демонстрации.');
            }
        });
        const observer = new ResizeObserver(resize);
        observer.observe(canvas);
        resize();
        driver.start();
        return () => {
            driver.stop();
            observer.disconnect();
            runtime.current = null;
        };
    }, [demo]);

    useEffect(() => {
        runtime.current?.renderer.setDisplay(display);
        try {
            localStorage.setItem(PREFS_KEY, JSON.stringify(preferences));
        } catch { /* Хранилище может быть недоступно. */ }
    }, [display, preferences]);

    function setDisplay<K extends keyof DisplayConfig>(key: K, value: DisplayConfig[K]) {
        setPreferences(previous => ({ ...previous, display: { ...previous.display, [key]: value } }));
    }

    function setGain(key: keyof PidGains, value: number) {
        if (!Number.isFinite(value) || value < 0 || value > GAIN_MAX) return;
        const next = { ...demo.getGains(), [key]: value };
        demo.setGains(next);
        setPreferences(previous => ({ ...previous, gains: next }));
        setCopyStatus('');
    }

    async function copyGains() {
        try {
            await navigator.clipboard.writeText(JSON.stringify(gains));
            setCopyStatus('Скопировано');
        } catch {
            setCopyStatus('Копирование недоступно');
        }
    }

    const finished = state.finished;
    const status = finished ? 'Демонстрация завершена' : state.clock.paused
        ? (state.clock.tick === 0 ? 'Готовность' : 'Пауза') : 'Выполнение';
    const distance = state.distances?.[0];
    const refresh = () => setState(demo.getState());
    const records = demo.recorder.list();

    return <section className="lab vtol-panel" aria-label="Учебный стенд Hovering">
        <header className="vtol-panel-header">
            <div><h2>Hovering · отладочная сцена</h2><p>Учебный эксперимент с обратной связью</p></div>
            <span className="vtol-status">{status}</span>
        </header>
        <div className="vtol-layout">
            <div className="vtol-stage">
                <canvas ref={canvasRef} aria-label="Учебный объект над ровной поверхностью"/>
                <div className="vtol-readouts">
                    <div><span>Время модели</span><strong>{state.clock.time.toFixed(2)} с</strong></div>
                    <div><span>Лидар</span><strong>{distance === undefined ? '—' : distance.toFixed(2) + ' м'}</strong></div>
                    <div><span>Скорость Y</span><strong>{state.plant.velocity.toFixed(2)} м/с</strong></div>
                </div>
            </div>
            <aside className="vtol-sidebar">
                <fieldset className="vtol-vert">
                    <legend>Vert</legend>
                    <button className="secondary-button" type="button" onClick={copyGains}>Copy PID</button>
                    {(['kp', 'ki', 'kd'] as const).map(key => <label key={key} className="vtol-gain">
                        <span>{key === 'kp' ? 'Kp' : key === 'ki' ? 'Ki' : 'Kd'}</span>
                        <input type="range" min={0} max={GAIN_MAX} step={0.1} value={gains[key]}
                            aria-label={key + ' — ползунок'} onChange={event => setGain(key, event.target.valueAsNumber)}/>
                        <input type="number" min={0} max={GAIN_MAX} step={0.1} value={gains[key]}
                            aria-label={key + ' — значение'} onChange={event => setGain(key, event.target.valueAsNumber)}/>
                    </label>)}
                    <p className="vtol-muted">Изменения вступают в силу на следующем шаге модели. При нулевых коэффициентах управляющее воздействие отсутствует.</p>
                    <dl className="vtol-pid-readout">
                        <dt>Задание</dt><dd>{state.target.toFixed(2)} м</dd>
                        <dt>Ошибка</dt><dd>{state.pid ? state.pid.state.error.toFixed(3) + ' м' : '—'}</dd>
                        {(['p', 'i', 'd', 'output'] as const).map(key => <div key={key}>
                            <dt>{key === 'output' ? 'Выход PID' : key.toUpperCase()}</dt>
                            <dd>{state.pid ? state.pid.state[key].toFixed(3) + ' Н' : '—'}</dd>
                        </div>)}
                    </dl>
                    <p className="vtol-muted">Показания PID относятся к началу последнего шага{state.pid ? ' (t = ' + state.pid.time.toFixed(2) + ' с)' : ''}.</p>
                    <p className="vtol-copy-status" role="status">{copyStatus}</p>
                </fieldset>
                <details className="vtol-display">
                    <summary>⚙ Отображение</summary>
                    {displayKeys.map((key, index) => <label key={key}>
                        <input type="checkbox" checked={display[key]} onChange={event => setDisplay(key, event.target.checked)}/>
                        {['Сетка', 'Хитбокс', 'Лучи лидара', 'Точки измерений'][index]}
                    </label>)}
                    <label className="vtol-opacity">Непрозрачность лучей: {Math.round(display.rayOpacity * 100)}%
                        <input type="range" min={0} max={1} step={0.01} value={display.rayOpacity}
                            onChange={event => setDisplay('rayOpacity', event.target.valueAsNumber)}/>
                    </label>
                </details>
            </aside>
        </div>
        <div className="vtol-toolbar">
            <button type="button" className="share-button" disabled={!!error || finished || selectedRecord !== null}
                onClick={() => { runtime.current?.loop.setPaused(!state.clock.paused ? true : false); refresh(); }}>
                {state.clock.paused ? (state.clock.tick ? 'Продолжить' : 'Запустить') : 'Пауза'}
            </button>
            <button type="button" className="secondary-button" onClick={() => {
                runtime.current?.loop.reset();
                runtime.current?.renderer.reset();
                refresh();
            }}>Сбросить</button>
            <label>Скорость модели <select className="speed" value={state.clock.timeScale} onChange={event => {
                runtime.current?.loop.setTimeScale(Number(event.target.value)); refresh();
            }}>{SPEEDS.map(value => <option key={value} value={value}>{value}×</option>)}</select></label>
        </div>
        <section className="vtol-recorder" aria-label="Записи экспериментов">
            <h3>Flight Recorder</h3>
            <p>Записей в текущем сеансе: {records.length} / 10. {demo.recorder.activeId !== null ? 'Запись активна.' : 'Нет активной записи.'}</p>
            {records.length >= 10 && <p>Хранилище заполнено. Для новой записи удалите завершённый эксперимент и начните новый.</p>}
            {records.map(record => <div className="vtol-record-row" key={record.id}>
                <span>{record.name} · {record.duration.toFixed(2)} с · {record.samples} отсч.</span>
                <span>{record.reason === null ? 'Запись' : record.reason === 'completed' ? 'Завершено' : record.reason === 'reset' ? 'Остановлено сбросом' : 'Лимит отсчётов'}</span>
                <button className="secondary-button" type="button" disabled={record.reason === null}
                    onClick={() => {
                        runtime.current?.loop.setPaused(true);
                        refresh();
                        setSelectedRecord(demo.recorder.read(record.id));
                    }}>Replay / графики</button>
                <button className="secondary-button" type="button" disabled={record.reason === null}
                    onClick={() => {
                        if (demo.recorder.delete(record.id) && selectedRecord?.summary.id === record.id) setSelectedRecord(null);
                        refresh();
                    }}>Удалить</button>
            </div>)}
            {selectedRecord && <>
                <button className="secondary-button" type="button" onClick={() => setSelectedRecord(null)}>Закрыть Replay</button>
                <ReplayPanel key={selectedRecord.summary.id} record={selectedRecord} display={display}/>
            </>}
        </section>
        {error && <p className="vtol-error" role="alert">{error}</p>}
        <p className="note">Учебный эксперимент длится {DEMO_DURATION_SECONDS} секунд модельного времени. Измените коэффициенты Vert и сравните переходные процессы. Ограничения исполнительного воздействия и anti-windup пока не реализованы. Это отладочный стенд, а не уровень кампании.</p>
    </section>;
}
