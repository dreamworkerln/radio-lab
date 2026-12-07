import { useEffect, useMemo, useRef, useState } from 'react';
import { simulateTiming, type Complex, type TimingConfig, type Decision, type AdcSample } from '../lib/timing';
import TimingEye from './TimingEye';
import './timing.css';

const BLUE = '#64a6ff', GREEN = '#5de2a5', RED = '#ff8791', AMBER = '#ffd083';
const INITIAL: TimingConfig = { sps: 8, delay: 0.35, ppm: 500, snrDb: 23, beta: 0.35 };
type Point = Complex;

function Constellation({ title, subtitle, points, color, current }: {
  title: string; subtitle: string; points: readonly Point[]; color: string; current?: Point;
}) {
  const x = (n: number) => 151 + 105 * n;
  const y = (n: number) => 139 - 105 * n;
  return (
    <div className="timing-constellation-panel">
      <div className="timing-panel-heading">
        <h3>{title}</h3>
        <span>{subtitle}</span>
      </div>
      <svg viewBox="0 0 302 278" className="timing-constellation" role="img" aria-label={title}>
        <rect x="1" y="1" width="300" height="276" rx="12" fill="#0c1522" />
        {[-1, -0.5, 0.5, 1].map(n => (
          <g key={n}>
            <line x1={x(n)} y1="15" x2={x(n)} y2="260" stroke="#28384d" opacity=".5" strokeDasharray="3 5" />
            <line x1="20" y1={y(n)} x2="283" y2={y(n)} stroke="#28384d" opacity=".5" strokeDasharray="3 5" />
          </g>
        ))}
        <line x1="17" y1="139" x2="285" y2="139" stroke="#52677f" />
        <line x1="151" y1="12" x2="151" y2="263" stroke="#52677f" />
        <text x="281" y="132" textAnchor="end" fill="#a5b7cd" fontSize="11">I</text>
        <text x="160" y="17" fill="#a5b7cd" fontSize="11">Q</text>
        {[-1, 1].flatMap(i => [-1, 1].map(q => (
          <circle key={String(i) + ':' + String(q)} cx={x(i * Math.SQRT1_2)} cy={y(q * Math.SQRT1_2)} r="8" fill="none" stroke="#7186a0" strokeDasharray="3 3" opacity=".9" />
        )))}
        {points.map((point, index) => (
          <circle key={index} cx={x(point.i)} cy={y(point.q)} r="2.6" fill={color} opacity=".52" />
        ))}
        {current && (
          <>
            <circle cx={x(current.i)} cy={y(current.q)} r="9" fill="none" stroke={color} opacity=".65" />
            <circle cx={x(current.i)} cy={y(current.q)} r="4.3" fill={color} />
          </>
        )}
      </svg>
    </div>
  );
}

function Scope({ adc, decisions, selected, sps }: {
  adc: readonly AdcSample[]; decisions: readonly Decision[]; selected: Decision; sps: number;
}) {
  const start = Math.max(0, selected.sampleIndex - 6.0 * sps);
  const end = selected.sampleIndex + 1.0 * sps;
  const width = 780, height = 237, x0 = 38, x1 = 760;
  const x = (sample: number) => x0 + (sample - start) * (x1 - x0) / (end - start);
  const yI = (v: number) => 69 - 32 * v;
  const yQ = (v: number) => 178 - 32 * v;
  const slice = adc.filter(p => p.n >= start && p.n <= end);
  const path = (key: 'i' | 'q', y: (v: number) => number) => slice.map((point, index) =>
    (index === 0 ? 'M' : 'L') + x(point.n).toFixed(2) + ',' + y(point[key]).toFixed(2)
  ).join(' ');
  const nearbyDecisions = decisions.filter(d => d.sampleIndex >= start && d.sampleIndex <= end);
  const middle = selected.midpoint;
  const middleIndex = decisions.length > 1 ? (selected.sampleIndex + decisions[decisions.length - 2].sampleIndex) / 2 : 0;
  return (
    <svg viewBox={'0 0 ' + width + ' ' + height} className="timing-scope-svg" role="img" aria-label="Осциллограмма I и Q после согласованной фильтрации с отсчётами АЦП и восстановленными моментами решения">
      <rect x="0" y="0" width={width} height={height} rx="10" fill="#0c1522" />
      {[69,178].map(y => <line key={y} x1={x0} x2={x1} y1={y} y2={y} stroke="#2b3d51" />)}
      {Array.from({ length: 8 }, (_, j) => {
        const sample = Math.floor(start / sps) * sps + j * sps;
        if (sample < start || sample > end) return null;
        return <line key={j} x1={x(sample)} x2={x(sample)} y1="12" y2="218" stroke="#233246" strokeDasharray="4 5" />;
      })}
      <text x="9" y="73" fill={RED} fontSize="13" fontWeight="700">I</text>
      <text x="9" y="181" fill={GREEN} fontSize="13" fontWeight="700">Q</text>
      <path d={path('i', yI)} fill="none" stroke={RED} strokeWidth="2" />
      <path d={path('q', yQ)} fill="none" stroke={GREEN} strokeWidth="2" />
      {slice.map(point => (
        <g key={point.n}>
          <circle cx={x(point.n)} cy={yI(point.i)} r="2" fill={RED} />
          <circle cx={x(point.n)} cy={yQ(point.q)} r="2" fill={GREEN} />
        </g>
      ))}
      {nearbyDecisions.map((d, index) => (
        <line key={index} x1={x(d.sampleIndex)} x2={x(d.sampleIndex)} y1="14" y2="216" stroke={BLUE} strokeWidth="1.5" opacity=".7" strokeDasharray="5 4" />
      ))}
      {middle && middleIndex >= start && middleIndex <= end && (
        <>
          <circle cx={x(middleIndex)} cy={yI(middle.i)} r="5" stroke={AMBER} strokeWidth="2" fill="#0c1522" />
          <circle cx={x(middleIndex)} cy={yQ(middle.q)} r="5" stroke={AMBER} strokeWidth="2" fill="#0c1522" />
        </>
      )}
      <line x1={x(selected.sampleIndex)} x2={x(selected.sampleIndex)} y1="12" y2="216" stroke="#f8fbff" strokeWidth="1.6" />
      <circle cx={x(selected.sampleIndex)} cy={yI(selected.i)} r="5" fill={RED} stroke="#fff" strokeWidth="1" />
      <circle cx={x(selected.sampleIndex)} cy={yQ(selected.q)} r="5" fill={GREEN} stroke="#fff" strokeWidth="1" />
      <text x="755" y="230" textAnchor="end" fontSize="10" fill="#8da2b8">Время →</text>
    </svg>
  );
}

function ErrorPlot({ decisions, selectedIndex }: { decisions: readonly Decision[]; selectedIndex: number }) {
  const width = 780, height = 145, left = 43, right = 762, mid = 73, scale = 116;
  const x = (index: number) => left + index / Math.max(1, decisions.length - 1) * (right - left);
  const y = (value: number) => mid - Math.max(-0.49, Math.min(0.49, value)) * scale;
  const line = decisions.slice(0, selectedIndex + 1).map((d, i) =>
    (i === 0 ? 'M' : 'L') + x(i).toFixed(1) + ',' + y(d.errorTs).toFixed(1)
  ).join(' ');
  const selected = decisions[selectedIndex];
  return (
    <svg viewBox={'0 0 ' + width + ' ' + height} className="timing-error-svg" role="img" aria-label="Фактическая ошибка восстановленного символьного времени, в долях символьного интервала">
      <rect width={width} height={height} rx="10" fill="#0c1522" />
      <rect x={left} y={y(0.05)} width={right - left} height={y(-0.05) - y(0.05)} fill="#1d694d" opacity=".25" />
      {[-0.4,0,0.4].map(t => (
        <g key={t}>
          <line x1={left} x2={right} y1={y(t)} y2={y(t)} stroke="#32445a" strokeDasharray="4 5" />
          <text x="35" y={y(t) + 4} textAnchor="end" fontSize="11" fill="#8da2b8">{t.toFixed(1)}</text>
        </g>
      ))}
      <path d={line} fill="none" stroke={AMBER} strokeWidth="2.4" strokeLinejoin="round" />
      <circle cx={x(selectedIndex)} cy={y(selected.errorTs)} r="5" fill={AMBER} stroke="#18283b" strokeWidth="1.5" />
      <text x={right} y="135" textAnchor="end" fontSize="10" fill="#8da2b8">Номер решения →</text>
      <text x={left + 7} y="17" fontSize="10" fill="#91abbd">Зелёная полоса = ±0.05 Tₛ</text>
    </svg>
  );
}

export default function TimingLab() {
  const [config, setConfig] = useState<TimingConfig>(INITIAL);
  const simulation = useMemo(() => simulateTiming(config), [config]);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const previousFrame = useRef<number | null>(null);
  const accumulated = useRef(0);

  useEffect(() => {
    if (!playing) { previousFrame.current = null; accumulated.current = 0; return; }
    let handle = 0;
    const animate = (now: number) => {
      if (previousFrame.current !== null) {
        accumulated.current += Math.min(0.08, (now - previousFrame.current) / 1000) * 12 * speed;
        if (accumulated.current >= 1) {
          const advance = Math.floor(accumulated.current);
          accumulated.current -= advance;
          setFrame(current => (current + advance) % simulation.decisions.length);
        }
      }
      previousFrame.current = now;
      handle = requestAnimationFrame(animate);
    };
    handle = requestAnimationFrame(animate);
    return () => { cancelAnimationFrame(handle); previousFrame.current = null; };
  }, [playing, speed, simulation.decisions.length]);

  const update = (patch: Partial<TimingConfig>) => {
    setConfig(current => ({ ...current, ...patch }));
    setFrame(0);
    setPlaying(false);
  };
  const maxFrame = simulation.decisions.length - 1;
  const current = simulation.decisions[Math.min(frame, maxFrame)];
  const seenDecisions = simulation.decisions.slice(0, frame + 1);
  const span = 32 * config.sps;
  const adcCloud = simulation.adc.filter(sample =>
    sample.n <= current.sampleIndex && sample.n >= current.sampleIndex - span
  );
  const recoveredCloud = seenDecisions.slice(-32);
  const errors = seenDecisions.slice(20).filter(d => d.bits !== d.detected).length;
  const measured = Math.max(0, seenDecisions.length - 20);
  const recent = seenDecisions.slice(-12);
  const meanError = recent.reduce((sum, d) => sum + Math.abs(d.errorTs), 0) / Math.max(1, recent.length);
  const locked = frame >= 30 && meanError < 0.06;

  return (
    <section className="timing-lab" aria-label="Эксперимент по восстановлению символьной синхронизации">
      <div className="timing-toolbar">
        <span className="timing-kicker"><span className="timing-green-dot" /> QPSK · СИМВОЛЬНАЯ СИНХРОНИЗАЦИЯ</span>
        <div className="timing-play-controls">
          <label htmlFor="timing-speed">Скорость
            <select id="timing-speed" value={speed} onChange={event => setSpeed(Number(event.target.value))}>
              <option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option>
            </select>
          </label>
          <button type="button" className={playing ? 'timing-play is-playing' : 'timing-play'} onClick={() => setPlaying(prev => !prev)} aria-pressed={playing}>
            {playing ? 'Ⅱ Остановить' : '▶ Autoplay ↻'}
          </button>
        </div>
      </div>

      <div className="timing-readouts">
        <div><small>Алгоритм</small><strong>Gardner TED + PI</strong></div>
        <div><small>Ошибка времени (эталон)</small><strong>{current.errorTs > 0 ? '+' : ''}{current.errorTs.toFixed(3)} Tₛ</strong></div>
        <div><small>Решение / исходные биты</small><strong className={current.detected === current.bits ? 'timing-ok' : 'timing-bad'}>{current.detected} / {current.bits}</strong></div>
        <div><small>Состояние петли</small><strong className={locked ? 'timing-ok' : ''}>{locked ? 'Близко к синхронизации' : 'Настройка такта'}</strong></div>
      </div>

      <div className="timing-inner">
        <div className="timing-section-label"><span>01</span> Два взгляда на один и тот же сигнал</div>
        <div className="timing-constellation-grid">
          <Constellation title="До синхронизации" subtitle={'Все отсчёты АЦП · ' + adcCloud.length} points={adcCloud} color={BLUE} current={adcCloud[adcCloud.length - 1]} />
          <Constellation title="После восстановления" subtitle={'1 отсчёт / символ · ' + recoveredCloud.length} points={recoveredCloud} color={GREEN} current={current} />
        </div>
        <p className="timing-hint">Слева — отсчёты из переходных участков и около точек QPSK. Справа — интерполированные отсчёты, выбранные петлёй Гарднера. Пунктирные кружки обозначают идеальные точки созвездия.</p>

        <div className="timing-section-label"><span>02</span> Как выбираются моменты решения</div>
        <div className="timing-legend">
          <span><b style={{ background: RED }} /> I(t)</span>
          <span><b style={{ background: GREEN }} /> Q(t)</span>
          <span><b style={{ background: BLUE }} /> Моменты решения</span>
          <span><b style={{ background: AMBER }} /> Средний отсчёт TED</span>
        </div>
        <div className="timing-chart-scroll" role="region" aria-label="Осциллограмма I/Q; на узком экране доступна горизонтальная прокрутка" tabIndex={0}>
          <Scope adc={simulation.adc} decisions={seenDecisions} selected={current} sps={config.sps} />
        </div>
        <div className="timing-step">
          <label htmlFor="timing-progress">Позиция в потоке символов</label>
          <span>Символ {current.symbol + 1} / {simulation.symbolBits.length}</span>
        </div>
        <input id="timing-progress" type="range" min="0" max={maxFrame} step="1" value={frame} onChange={event => { setPlaying(false); setFrame(Number(event.target.value)); }} aria-label="Выбрать очередной символ приёмника" className="timing-progress" />

        <div className="timing-section-label"><span>03</span> Глазковые диаграммы: выбор момента решения</div>
        <TimingEye adc={simulation.adc} decisions={seenDecisions} current={current} sps={config.sps} />

        <div className="timing-section-label"><span>04</span> Работа петли: изменение временной ошибки</div>
        <div className="timing-chart-scroll" role="region" aria-label="График временной ошибки; на узком экране доступна горизонтальная прокрутка" tabIndex={0}>
          <ErrorPlot decisions={simulation.decisions} selectedIndex={frame} />
        </div>
        <p className="timing-hint">Это <strong>фактическая ошибка</strong> относительно известного в симуляторе времени передатчика. Приёмник её не знает: для коррекции он использует только ошибку детектора Гарднера и PI-регулятор.</p>

        <div className="timing-section-label"><span>05</span> Условия приёма</div>
        <div className="timing-settings">
          <label>Отсчётов АЦП на символ
            <select value={config.sps} onChange={event => update({ sps: Number(event.target.value) as 4 | 8 })}>
              <option value={4}>4 SPS</option><option value={8}>8 SPS</option>
            </select>
          </label>
          <label>Задержка приёмника: {config.delay.toFixed(2)} Tₛ
            <input type="range" min="0.05" max="0.45" step="0.05" value={config.delay} onChange={event => update({ delay: Number(event.target.value) })} />
          </label>
          <label>Отношение сигнал/шум: {config.snrDb} дБ
            <input type="range" min="12" max="36" step="2" value={config.snrDb} onChange={event => update({ snrDb: Number(event.target.value) })} />
          </label>
          <label>Ошибка тактовой частоты: {config.ppm > 0 ? '+' : ''}{config.ppm} ppm
            <input type="range" min="-500" max="500" step="100" value={config.ppm} onChange={event => update({ ppm: Number(event.target.value) })} />
          </label>
          <label>Скругление RC: β = {config.beta.toFixed(2)}
            <input type="range" min="0.25" max="0.75" step="0.05" value={config.beta} onChange={event => update({ beta: Number(event.target.value) })} />
          </label>
          <div className="timing-settings-actions">
            <button type="button" onClick={() => { setPlaying(false); setFrame(0); }}>↺ С начала</button>
            <button type="button" onClick={() => { setConfig(INITIAL); setFrame(0); setPlaying(false); }}>Сбросить параметры</button>
          </div>
        </div>

        <div className="timing-bottom-summary">
          <span><b>Gardner e[k]:</b> {current.ted.toFixed(4)}</span>
          <span><b>Ошибочные битовые пары после первых 20 решений:</b> {errors} / {measured}</span>
          <span><b>Дробный индекс выборки:</b> {current.sampleIndex.toFixed(2)} отсчёта АЦП</span>
        </div>
      </div>
      <div className="timing-model-note">
        <strong>Границы модели.</strong> Отображается QPSK после идеализированной согласованной фильтрации: результирующий импульс Raised Cosine, а не физическая реализация пары RRC-фильтров. Шум добавлен на выходе фильтра. Интерполятор — 4-точечный кубический, детектор — Gardner, обратная связь — простая PI-петля. Частота несущей и её фаза считаются известными; преамбула, синхронизация кадра и FEC не моделируются. Успех захвата не гарантирован при произвольных условиях; алгоритм не использует переданные биты и истинную задержку.
        <div className="timing-sources">Источники: <a href="https://www.mathworks.com/help/comm/ref/symbolsynchronizer.html" target="_blank" rel="noreferrer">MathWorks · Symbol Synchronizer</a> · <a href="https://wiki.gnuradio.org/index.php/Symbol_Sync" target="_blank" rel="noreferrer">GNU Radio · Symbol Sync</a></div>
      </div>
    </section>
  );
}
