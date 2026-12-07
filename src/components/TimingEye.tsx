import { useId, useMemo, useState } from 'react';
import { makeEyeSegments, type AdcSample, type Decision, type EyeAlignment, type EyeSegment } from '../lib/timing';

const RED = '#ff8791', GREEN = '#5de2a5', BLUE = '#64a6ff', AMBER = '#ffd083';

function EyePlot({ branch, segments, current, sps, scale, showReference }: {
  branch: 'i' | 'q'; segments: readonly EyeSegment[]; current: Decision;
  sps: number; scale: number; showReference: boolean;
}) {
  const clip = useId();
  const color = branch === 'i' ? RED : GREEN;
  const label = branch.toUpperCase();
  const left = 43, right = 365, top = 27, bottom = 217;
  const x = (phase: number) => left + (phase + 1) * (right - left) / 2;
  const y = (value: number) => (top + bottom) / 2 - value / scale * (bottom - top) / 2;
  const selected = segments.find(segment => segment.symbol === current.symbol);
  const decisionPhase = selected ? (current.sampleIndex - selected.centerIndex) / sps : 0;
  const referencePhase = selected ? (current.idealSampleIndex - selected.centerIndex) / sps : 0;
  const drawPath = (segment: EyeSegment) => segment.samples.map((point, index) =>
    (index === 0 ? 'M' : 'L') + x(point.phase).toFixed(2) + ',' + y(point[branch]).toFixed(2)
  ).join(' ');
  return (
    <div className="timing-constellation-panel timing-eye-panel">
      <div className="timing-panel-heading">
        <h3>Глазковая диаграмма {label}</h3>
        <span>{segments.length} фрагм. · 2 Tₛ</span>
      </div>
      <svg viewBox="0 0 382 253" className="timing-eye-svg" role="img"
        aria-label={'Глазковая диаграмма ' + label + ': наложение фрагментов сигнала с отметкой текущего момента решения'}>
        <rect width="382" height="253" rx="10" fill="#0c1522" />
        <defs><clipPath id={clip}><rect x={left} y={top} width={right-left} height={bottom-top} /></clipPath></defs>
        {[-1,-0.5,0,0.5,1].map(phase => (
          <g key={phase}>
            <line x1={x(phase)} x2={x(phase)} y1={top} y2={bottom} stroke={phase === 0 ? '#52677f' : '#2c3c50'} strokeDasharray={phase === 0 ? undefined : '3 5'} />
            <text x={x(phase)} y="233" textAnchor="middle" fill="#9db0c7" fontSize="10">{phase}</text>
          </g>
        ))}
        {[-scale,-Math.SQRT1_2,0,Math.SQRT1_2,scale].map(value => (
          <g key={value}>
            <line x1={left} x2={right} y1={y(value)} y2={y(value)}
              stroke={value === 0 ? '#62778e' : '#2c3c50'} strokeDasharray={value === 0 ? undefined : '3 5'} />
            <text x={left-6} y={y(value)+3} textAnchor="end" fill="#9db0c7" fontSize="10">{value === 0 ? '0' : value.toFixed(2)}</text>
          </g>
        ))}
        <text x={left} y="16" fill="#9db0c7" fontSize="10">Амплитуда {label}</text>
        <text x={right} y="246" textAnchor="end" fill="#9db0c7" fontSize="10">Относительное время, t / Tₛ</text>
        <g clipPath={'url(#' + clip + ')'}>
          {segments.filter(segment => segment !== selected).map(segment => (
            <path key={segment.symbol} d={drawPath(segment)} fill="none" stroke={color}
              strokeWidth="1.25" opacity=".27" />
          ))}
          {selected && <path d={drawPath(selected)} fill="none" stroke={color} strokeWidth="2" opacity=".92" />}
          {selected && showReference && (
            <line x1={x(referencePhase)} x2={x(referencePhase)} y1={top} y2={bottom}
              stroke={AMBER} strokeDasharray="5 4" strokeWidth="2.8" />
          )}
          {selected && (
            <>
              <line x1={x(decisionPhase)} x2={x(decisionPhase)} y1={top} y2={bottom}
                stroke={BLUE} strokeWidth="1.5" />
              <circle cx={x(decisionPhase)} cy={y(current[branch])} r="4.3" fill={BLUE} stroke="#fff" strokeWidth="1.2" />
            </>
          )}
        </g>
        <rect x={left} y={top} width={right-left} height={bottom-top} fill="none" stroke="#35465b" />
      </svg>
    </div>
  );
}

export default function TimingEye({ adc, decisions, current, sps }: {
  adc: readonly AdcSample[]; decisions: readonly Decision[]; current: Decision; sps: number;
}) {
  const [alignment, setAlignment] = useState<EyeAlignment>('nominal');
  const [limit, setLimit] = useState(32);
  const [showReference, setShowReference] = useState(true);
  const segments = useMemo(() => makeEyeSegments(adc, decisions, sps, alignment, limit),
    [adc, decisions, sps, alignment, limit]);
  // One common amplitude scale with headroom for interpolation; fixed during playback.
  const scale = useMemo(() => Math.max(1.5, Math.ceil(
    (adc.reduce((max, point) => Math.max(max, Math.abs(point.i), Math.abs(point.q)), 0) * 1.15) * 2
  ) / 2), [adc]);
  const selected = segments.find(segment => segment.symbol === current.symbol);
  const phase = selected ? (current.sampleIndex - selected.centerIndex) / sps : 0;
  const reference = selected ? (current.idealSampleIndex - selected.centerIndex) / sps : 0;
  const format = (value: number) => (value > 0.0005 ? '+' : '') + (Math.abs(value) < .0005 ? 0 : value).toFixed(3);
  return (
    <div className="timing-eye">
      <div className="timing-eye-controls">
        <label>Совмещение фрагментов
          <select value={alignment} onChange={event => setAlignment(event.target.value as EyeAlignment)}>
            <option value="nominal">По номинальному такту</option>
            <option value="recovered">По восстановленному такту</option>
          </select>
        </label>
        <label>Количество фрагментов
          <select value={limit} onChange={event => setLimit(Number(event.target.value))}>
            <option value={16}>16</option><option value={32}>32</option><option value={64}>64</option>
          </select>
        </label>
        <label className="timing-eye-check">
          <input type="checkbox" checked={showReference} onChange={event => setShowReference(event.target.checked)} />
          Эталонный момент
        </label>
      </div>
      <div className="timing-legend timing-eye-legend">
        <span><b style={{ background: BLUE }} /> Момент решения Гарднера</span>
        {showReference && <span><b style={{ background: AMBER }} /> Идеальный момент (эталон модели)</span>}
        <span>Яркая траектория — текущий символ</span>
      </div>
      <div className="timing-constellation-grid">
        <EyePlot branch="i" segments={segments} current={current} sps={sps} scale={scale} showReference={showReference} />
        <EyePlot branch="q" segments={segments} current={current} sps={sps} scale={scale} showReference={showReference} />
      </div>
      <div className="timing-eye-readout">
        <span>Момент решения: <strong>{selected ? format(phase) + ' Tₛ' : '—'}</strong></span>
        {showReference && <span>Эталон: <strong>{selected ? format(reference) + ' Tₛ' : '—'}</strong></span>}
        <span>Фрагменты: <strong>{segments.length} / {limit}</strong></span>
      </div>
      <p className="timing-hint">
        {alignment === 'nominal'
          ? 'Ноль времени соответствует номинальному моменту выборки без коррекции. Синяя линия перемещается по мере работы петли; при захвате она приближается к раскрытию глаза и эталонной линии.'
          : 'Каждый фрагмент центрируется относительно собственного восстановленного момента решения. Поэтому синяя линия находится при t = 0 по определению; качество синхронизации оценивается по раскрытию глаза в этой точке и близости к эталону.'}
        {' '}Наложение строится по тому же потоку I/Q после согласованной фильтрации, с кубической интерполяцией. Для наглядности текущий фрагмент включает до одного символьного интервала после решения.
      </p>
      {segments.length < 8 && <p className="timing-hint">Для формирования глаза требуется накопление переходов. Запустите Autoplay или переместите временной курсор вперёд.</p>}
    </div>
  );
}
