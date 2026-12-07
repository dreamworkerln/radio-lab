import { useCallback, useEffect, useRef, useState } from 'react';
import { Replay, REPLAY_SPEEDS } from '../recorder/Replay.ts';
import { AnimationFrameDriver } from '../application/AnimationFrameDriver.ts';
import { Camera } from '../rendering/Camera.ts';
import { SceneRenderer, type DisplayConfig } from '../rendering/SceneRenderer.ts';
import TelemetryCharts, { type HoveringRecord } from './TelemetryCharts.tsx';

export default function ReplayPanel({ record, display }: {
    readonly record: HoveringRecord;
    readonly display: DisplayConfig;
}) {
    const [replay] = useState(() => new Replay(record.samples));
    const [sample, setSample] = useState(() => replay.getSample());
    const [playing, setPlaying] = useState(false);
    const [speed, setSpeed] = useState(1);
    const [error, setError] = useState('');
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const rendererRef = useRef<SceneRenderer | null>(null);

    const refresh = useCallback((resetCamera = false) => {
        const snapshot = replay.getSample();
        if (resetCamera) rendererRef.current?.reset();
        rendererRef.current?.render(snapshot, 0);
        setSample(snapshot);
        setPlaying(replay.isPlaying);
    }, [replay]);

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) {
            setError('Canvas 2D недоступен для Replay.');
            return;
        }
        const camera = new Camera({ pixelsPerMeter: 48, deadZonePixels: 36, followRate: 6, mode: 'locked' });
        const renderer = new SceneRenderer(ctx, camera, record.metadata.config.plant);
        rendererRef.current = renderer;
        const resize = () => {
            const rect = canvas.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                renderer.resize(rect.width, rect.height, window.devicePixelRatio || 1);
                renderer.render(replay.getSample(), 0);
            }
        };
        let lastIndex = replay.index;
        const driver = new AnimationFrameDriver(seconds => {
            if (!replay.isPlaying) return;
            try {
                replay.advance(Math.min(seconds, 0.25));
                if (replay.index !== lastIndex || !replay.isPlaying) {
                    lastIndex = replay.index;
                    refresh();
                }
            } catch (cause) {
                replay.pause();
                setPlaying(false);
                setError(cause instanceof Error ? cause.message : 'Ошибка воспроизведения.');
                driver.stop();
            }
        });
        const observer = new ResizeObserver(resize);
        observer.observe(canvas);
        resize();
        driver.start();
        return () => {
            driver.stop();
            observer.disconnect();
            rendererRef.current = null;
            replay.pause();
        };
    }, [record, replay, refresh]);

    useEffect(() => {
        rendererRef.current?.setDisplay(display);
        rendererRef.current?.render(replay.getSample(), 0);
    }, [display, replay]);

    const seek = useCallback((time: number) => {
        replay.pause();
        replay.seek(time);
        refresh(true);
    }, [replay, refresh]);

    const step = (delta: number) => { replay.step(delta); refresh(true); };
    const time = sample.clock.time;
    const atStart = replay.index === 0;
    const atEnd = time === replay.lastTime;

    return <section className="vtol-replay" aria-label="Воспроизведение записи">
        <h3>Replay · {record.summary.name}</h3>
        <p>Отображаются сохранённые отсчёты. Физическая модель не запускается повторно.</p>
        <div className="vtol-stage">
            <canvas ref={canvasRef} aria-label="Сохранённое состояние учебной сцены"/>
            <div className="vtol-readouts">
                <div><span>Время записи</span><strong>{time.toFixed(2)} с</strong></div>
                <div><span>Лидар</span><strong>{sample.distances ? sample.distances[0].toFixed(2) + ' м' : '—'}</strong></div>
                <div><span>Скорость Y</span><strong>{sample.plant.velocity.toFixed(2)} м/с</strong></div>
            </div>
        </div>
        <div className="vtol-replay-controls">
            <label>Момент записи · {time.toFixed(3)} / {replay.lastTime.toFixed(3)} с
                <input type="range" min={0} max={record.samples.length - 1} step={1} value={replay.index}
                    disabled={record.samples.length < 2}
                    onChange={event => seek(record.samples[Number(event.target.value)].clock.time)}/>
            </label>
            <div className="vtol-telemetry-actions">
                <button className="secondary-button" type="button" onClick={() => seek(replay.firstTime)}>В начало</button>
                <button className="secondary-button" type="button" disabled={atStart} onClick={() => step(-1)}>← Отсчёт</button>
                <button className="share-button" type="button" disabled={!!error || record.samples.length < 2} onClick={() => {
                    if (replay.isPlaying) replay.pause(); else replay.play();
                    refresh();
                }}>{playing ? 'Пауза' : atEnd ? 'Повторить' : 'Воспроизвести'}</button>
                <button className="secondary-button" type="button" disabled={atEnd} onClick={() => step(1)}>Отсчёт →</button>
                <label>Скорость Replay <select className="speed" value={speed} onChange={event => {
                    const value = Number(event.target.value);
                    replay.setTimeScale(value);
                    setSpeed(value);
                }}>{REPLAY_SPEEDS.map(value => <option key={value} value={value}>{value}×</option>)}</select></label>
            </div>
        </div>
        {error && <p className="vtol-error" role="alert">{error}</p>}
        <TelemetryCharts record={record} playheadTime={time} onSeek={seek}/>
    </section>;
}
