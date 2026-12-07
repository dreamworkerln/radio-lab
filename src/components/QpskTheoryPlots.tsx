import { MathInline } from './Math';
import { useState } from 'react';
import { CONSTELLATION, INITIAL_SEQUENCE, raisedCosine, raisedCosineResponse, finitePulseContributions, sampleIQ, type Bits, type Modulation } from '../lib/qpsk';

const blue = '#3479de', red = '#b9364c', green = '#13805d', amber = '#9b6b16', gray = '#8296ad';

type Curve = { name: string; color: string; value: (x: number) => number };
function Plot({ title, xlabel, ylabel, xmin, xmax, ymin, ymax, xticks, yticks, curves, markers, guide }: {
  title: string; xlabel: string; ylabel: string; xmin: number; xmax: number; ymin: number; ymax: number;
  xticks: number[]; yticks: number[]; curves: Curve[]; markers?: { x: number; y: number; color: string }[];
  guide?: { x: number; label: string };
}) {
  const x = (n: number) => 66 + (n - xmin) / (xmax - xmin) * 710;
  const y = (n: number) => 236 - (n - ymin) / (ymax - ymin) * 204;
  const path = (fn: Curve['value']) => Array.from({ length: 801 }, (_, i) => {
    const v = xmin + (xmax - xmin) * i / 800;
    return (i ? 'L' : 'M') + x(v).toFixed(2) + ',' + y(fn(v)).toFixed(2);
  }).join(' ');
  return <div className="qpsk-theory-plot">
    <div className="qpsk-plot-scroll" role="region" aria-label={title} tabIndex={0}>
      <svg viewBox="0 0 800 292" role="img" aria-label={title}>
        <rect width="800" height="292" rx="9" fill="#f8fafc" />
        <g fontSize="16" fill="#49627f">
          <text x="66" y="21">{ylabel}</text>
          {xticks.map(v => <g key={v}><line x1={x(v)} x2={x(v)} y1="32" y2="236" stroke="#d4dfe9" strokeDasharray="4 5" /><text x={x(v)} y="258" textAnchor="middle">{v}</text></g>)}
          {yticks.map(v => <g key={v}><line x1="66" x2="776" y1={y(v)} y2={y(v)} stroke={v === 0 ? gray : '#d4dfe9'} /><text x="56" y={y(v)+5} textAnchor="end">{v}</text></g>)}
          <text x="776" y="281" textAnchor="end">{xlabel}</text>
        </g>
        {guide && <g><line x1={x(guide.x)} x2={x(guide.x)} y1="32" y2="236" stroke={amber} strokeWidth="2" strokeDasharray="6 4" /><text x={x(guide.x)+8} y="48" fontSize="15" fill={amber}>{guide.label}</text></g>}
        {curves.map(c => <path key={c.name} d={path(c.value)} fill="none" stroke={c.color} strokeWidth="2.8" strokeLinejoin="round" />)}
        {markers?.map((m,i) => <circle key={i} cx={x(m.x)} cy={y(m.y)} r="4.3" fill={m.color} stroke="#fff" strokeWidth="1" />)}
      </svg>
    </div>
    <div className="qpsk-plot-legend">{curves.map(c => <span key={c.name}><i style={{ background: c.color }} />{c.name}</span>)}</div>
  </div>;
}

export function RcExplorer({ frequency = false }: { frequency?: boolean }) {
  const [beta, setBeta] = useState(0.35);
  const stop = (1 + beta) / 2;
  return <figure className="qpsk-theory-interactive">
    <div className="qpsk-plot-heading"><strong>{frequency ? 'Частотная характеристика RC' : 'Одиночный RC-импульс'}</strong>
      <label>Коэффициент скругления β: <output>{beta.toFixed(2)}</output>
        <input type="range" min="0.1" max="1" step="0.05" value={beta} onChange={e => setBeta(Number(e.target.value))} aria-label={frequency ? 'Коэффициент скругления частотной характеристики' : 'Коэффициент скругления одиночного импульса'} />
      </label>
    </div>
    {frequency ? <>
      <Plot title="Нормированная амплитудная характеристика RC" xlabel="f / Rₛ" ylabel="H(f) / H(0)" xmin={-1.1} xmax={1.1} ymin={0} ymax={1.05}
        xticks={[-1,-0.5,0,0.5,1]} yticks={[0,0.5,1]} curves={[{ name:'Идеальная характеристика RC', color:blue, value:f => raisedCosineResponse(f,beta) }]}
        markers={[-stop,-0.5,0.5,stop].map(f => ({x:f,y:raisedCosineResponse(f,beta),color:blue}))} />
      <div className="qpsk-theory-values"><span>Односторонняя полоса: <b>{stop.toFixed(3)} Rₛ</b></span><span>Полная ширина: <b>{(2*stop).toFixed(2)} Rₛ</b></span></div>
      <figcaption>Теоретическая амплитудная характеристика идеального фильтра, а не рассчитанный спектр четырёх символов из основного симулятора.</figcaption>
    </> : <>
      <Plot title="Импульсная характеристика Raised Cosine" xlabel="t / Tₛ" ylabel="pRC(t / Tₛ)" xmin={-4} xmax={4} ymin={-0.3} ymax={1.08}
        xticks={[-4,-3,-2,-1,0,1,2,3,4]} yticks={[-0.25,0,0.5,1]} curves={[{name:'RC-импульс',color:blue,value:t => raisedCosine(t,beta)}]}
        markers={Array.from({length:9},(_,i)=>({x:i-4,y:raisedCosine(i-4,beta),color:blue}))}/>
      <figcaption>При изменении β нули на целых ненулевых символьных интервалах сохраняются. Ползунок управляет только этой иллюстрацией.</figcaption>
    </>}
  </figure>;
}

export function NyquistDiagram() {
  const curves = [0,1,2].map((n,i)=>({name:'Импульс '+(n+1),color:[red,blue,green][i],value:(t:number)=>raisedCosine(t-n,0.35)}));
  return <figure className="qpsk-theory-figure">
    <Plot title="Нули соседних RC-импульсов в центре среднего" xlabel="Относительное время, t / Tₛ" ylabel="Амплитуда" xmin={-1.5} xmax={3.5} ymin={-0.3} ymax={1.1} xticks={[-1,0,1,2,3]} yticks={[-0.25,0,0.5,1]}
      curves={curves} guide={{x:1,label:'Центр среднего импульса'}} markers={[{x:1,y:0,color:gray},{x:1,y:1,color:blue}]} />
    <figcaption>Три одинаковых импульса с β = 0.35, сдвинутые на Tₛ. В момент t/Tₛ = 1 соседние вклады равны нулю.</figcaption>
  </figure>;
}

export function ConstellationDiagram({ vector = false }: { vector?: boolean }) {
  const x = (v:number)=>240 + 155*v, y = (v:number)=>190 - 155*v;
  return <figure className="qpsk-theory-figure qpsk-compact-figure">
    <svg viewBox="0 0 480 380" role="img" aria-label={vector ? 'Проекции комплексного вектора на оси I и Q' : 'Четыре точки созвездия QPSK'}>
      <circle cx="240" cy="190" r="155" fill="none" stroke={gray} strokeDasharray="5 6" />
      <path d="M37 190H444M240 15V365" fill="none" stroke={gray}/>
      <g fill="#334b65" fontSize="17"><text x="444" y="180">I</text><text x="251" y="22">Q</text></g>
      {vector ? <>
        <path d={'M240 190H'+x(Math.SQRT1_2)+'V'+y(Math.SQRT1_2)+'H240'} stroke={gray} strokeDasharray="5 4" fill="none"/>
        <line x1="240" y1="190" x2={x(Math.SQRT1_2)} y2="190" stroke={red} strokeWidth="4"/>
        <line x1="240" y1="190" x2="240" y2={y(Math.SQRT1_2)} stroke={green} strokeWidth="4"/>
        <line x1="240" y1="190" x2={x(Math.SQRT1_2)} y2={y(Math.SQRT1_2)} stroke={blue} strokeWidth="4"/>
        <path d="M282 190 A42 42 0 0 0 269.7 160.3" stroke={amber} fill="none" strokeWidth="2"/>
        <circle cx={x(Math.SQRT1_2)} cy={y(Math.SQRT1_2)} r="7" fill={blue}/>
        <g fontSize="18"><text x="296" y="212" fill={red}>I</text><text x="218" y="129" fill={green}>Q</text><text x="303" y="119" fill={blue}>A</text><text x="294" y="168" fill={amber}>φ</text><text x="367" y="78" fill={blue}>z(t)</text></g>
      </> : (['00','01','11','10'] as Bits[]).map((bits,i)=>{
        const v=CONSTELLATION[bits], dx=v.i>0?14:-14, dy=v.q>0?-13:23;
        return <g key={bits}><line x1="240" y1="190" x2={x(v.i)} y2={y(v.q)} stroke={blue} opacity=".35"/><circle cx={x(v.i)} cy={y(v.q)} r="8" fill={blue}/><text x={x(v.i)+dx} y={y(v.q)+dy} textAnchor={v.i>0?'start':'end'} fill="#243b58" fontSize="19" fontWeight="700">{bits}</text><text x={x(v.i)+dx} y={y(v.q)+dy+20} textAnchor={v.i>0?'start':'end'} fontSize="15" fill="#58718d">{45+90*i}°</text></g>;
      })}
    </svg>
    <figcaption>{vector ? 'Две координаты I и Q определяют длину A и угол φ комплексного вектора.' : 'Сигнальное созвездие Radio Lab: четыре равноудалённых от начала координат символа.'}</figcaption>
  </figure>;
}

export function RectWaveDiagram({ modulation }: { modulation: Modulation }) {
  const x=(t:number)=>62+t*178;
  const y=(v:number,branch:'i'|'q')=>(branch==='i'?86:190)-v*47;
  const path=(branch:'i'|'q')=>{
    const boundaries=branch==='q'&&modulation==='oqpsk'?[0,0.5,1.5,2.5,3.5,4]:[0,1,2,3,4];
    return boundaries.slice(0,-1).map((a,i)=>{
      const v=sampleIQ((a+boundaries[i+1])/2,INITIAL_SEQUENCE,.35,'rect',modulation)[branch];
      return (i?'V':'M'+x(a)+',')+y(v,branch)+'H'+x(boundaries[i+1]);
    }).join('');
  };
  return <figure className="qpsk-theory-figure">
    <div className="qpsk-plot-scroll" role="region" aria-label={'Временные графики '+modulation.toUpperCase()} tabIndex={0}>
      <svg viewBox="0 0 800 263" role="img" aria-label={'Прямоугольные импульсы '+modulation.toUpperCase()}>
        <g fontSize="16" fill="#49627f">
          {INITIAL_SEQUENCE.map((b,i)=><text key={i} x={x(i+.5)} y="22" textAnchor="middle">{b}</text>)}
          {[0,1,2,3,4].map(t=><g key={t}><line x1={x(t)} x2={x(t)} y1="31" y2="229" stroke="#b8c9da" strokeDasharray="4 5"/><text x={x(t)} y="248" textAnchor="middle">{t}</text></g>)}
          {modulation==='oqpsk'&&[.5,1.5,2.5,3.5].map(t=><line key={t} x1={x(t)} x2={x(t)} y1="140" y2="229" stroke={green} strokeDasharray="5 4"/>)}
          <path d="M62 86H774M62 190H774" stroke={gray}/>
          <text x="17" y="91" fill={red}>I</text><text x="17" y="195" fill={green}>Q</text>
          <text x="774" y="261" textAnchor="end">t / Tₛ</text>
        </g>
        <path d={path('i')} stroke={red} strokeWidth="3" fill="none"/><path d={path('q')} stroke={green} strokeWidth="3" fill="none"/>
      </svg>
    </div>
    <figcaption>{modulation.toUpperCase()} — последовательность 00, 11, 01, 10. Уровни <MathInline tex={String.raw`\pm\frac1{\sqrt2}`} />; учитывается периодическое продолжение.</figcaption>
  </figure>;
}

export function TransitionComparison() {
  return <div className="qpsk-theory-comparison">
    {(['qpsk','oqpsk'] as const).map(modulation=>{
      const points=Array.from({length:401},(_,i)=>sampleIQ(.5+i/400*2,['00','11','00','11'],.35,'rc',modulation));
      const x=(n:number)=>200+125*n, y=(n:number)=>184-125*n;
      const path=points.map((p,i)=>(i?'L':'M')+x(p.i).toFixed(2)+','+y(p.q).toFixed(2)).join(' ');
      const min=Math.min(...points.map(p=>Math.hypot(p.i,p.q)));
      return <figure key={modulation} className="qpsk-theory-figure">
        <svg viewBox="0 0 400 365" role="img" aria-label={'RC-траектория '+modulation.toUpperCase()}>
          <circle cx="200" cy="184" r="125" stroke={gray} strokeDasharray="5 6" fill="none"/>
          <path d="M38 184H362M200 25V344" stroke={gray}/>
          {Object.entries(CONSTELLATION).map(([b,v])=><g key={b}><circle cx={x(v.i)} cy={y(v.q)} r="5" fill={gray}/><text x={x(v.i)+(v.i>0?12:-12)} y={y(v.q)-10} textAnchor={v.i>0?'start':'end'} fontSize="16" fill="#334b65">{b}</text></g>)}
          <path d={path} stroke={modulation==='qpsk'?red:green} fill="none" strokeWidth="3"/>
          <circle cx={x(points[0].i)} cy={y(points[0].q)} r="5" fill={blue}/>
          <text x="200" y="20" fontSize="18" fontWeight="700" fill="#243b58" textAnchor="middle">{modulation.toUpperCase()}</text>
        </svg>
        <figcaption>RC, β = 0.35, чередование 00 и 11. Минимум |z| на показанных отсчётах: {min.toFixed(3)}.</figcaption>
      </figure>;
    })}
  </div>;
}

export function IqMixerDiagram() {
  return <figure className="qpsk-theory-figure">
    <div className="qpsk-plot-scroll" role="region" aria-label="Схема квадратурного модулятора" tabIndex={0}>
      <svg viewBox="0 0 800 290" role="img" aria-label="Два смесителя с квадратурными несущими и сумматор">
        <g fill="#edf3fb" stroke="#8296ad" strokeWidth="1.5">
          <rect x="22" y="30" width="100" height="48" rx="8"/><rect x="22" y="212" width="100" height="48" rx="8"/>
          <rect x="172" y="112" width="200" height="64" rx="8"/>
          <circle cx="272" cy="54" r="25"/><circle cx="272" cy="236" r="25"/><circle cx="548" cy="145" r="25"/><rect x="650" y="119" width="130" height="52" rx="8"/>
        </g>
        <g stroke="#8296ad" strokeWidth="2" fill="none"><path d="M122 54H247M122 236H247M272 112V79M272 176V211M297 54H548V120M297 236H548V170M573 145H650"/></g>
        <g fill="#334b65" fontSize="18" textAnchor="middle"><text x="72" y="61" fill={red}>I(t)</text><text x="72" y="243" fill={green}>Q(t)</text><text x="272" y="62" fontSize="25">×</text><text x="272" y="244" fontSize="25">×</text><text x="272" y="137">Генератор</text><text x="272" y="159">несущей f<tspan baselineShift="sub" fontSize="13">c</tspan></text><text x="548" y="153" fontSize="25">+</text><text x="715" y="151">RF-сигнал</text></g>
        <g fontSize="16" fill="#49627f"><text x="282" y="102">cos(2πfct)</text><text x="282" y="199">−sin(2πfct)</text></g>
      </svg>
    </div>
    <figcaption>Квадратурный модулятор. В основном симуляторе вычисляются только входные I(t) и Q(t).</figcaption>
  </figure>;
}


const overlapValues = [1,-1,1,1] as const;
const overlapColors = [blue,red,green,'#8054ae'];
const formatContribution = (n: number) => (Math.abs(n)<0.0005 ? 0 : n).toFixed(3);
export function PulseOverlapDiagram({mode}: {mode:'rect'|'rc'|'sum'}) {
  const [showParts,setShowParts]=useState(true);
  const [cursor,setCursor]=useState(1.5);
  const parts=(u:number)=>finitePulseContributions(u,overlapValues,0.35);
  const sum=(u:number)=>parts(u).reduce((a,b)=>a+b,0);
  const x=(u:number)=>66+(u+0.5)*142;
  const y=(a:number)=>145-a*76;
  const lo=-0.5,hi=4.5;
  const curve=(fn:(u:number)=>number)=>Array.from({length:801},(_,i)=>{
    const u=lo+(hi-lo)*i/800;
    return (i?'L':'M')+x(u).toFixed(2)+','+y(fn(u)).toFixed(2);
  }).join(' ');
  const contributions=parts(cursor);
  const total=contributions.reduce((a,b)=>a+b,0);
  const title=mode==='rect'?'Прямоугольные импульсы без перекрытия':mode==='rc'?'Отдельные RC-импульсы':'Сумма RC-импульсов';
  return <figure className={mode==='sum'?'qpsk-theory-interactive':'qpsk-theory-figure'}>
    <div className="qpsk-overlap-heading"><strong>{title}</strong>
      {mode==='sum'&&<label className="qpsk-overlap-check"><input type="checkbox" checked={showParts} onChange={e=>setShowParts(e.target.checked)}/>Показывать вклады отдельных символов</label>}
    </div>
    <div className="qpsk-plot-scroll" role="region" aria-label={title} tabIndex={0}>
      <svg viewBox="0 0 800 305" role="img" aria-label={title}>
        <rect width="800" height="305" rx="9" fill="#f8fafc"/>
        {overlapValues.map((a,k)=><g key={k}>
          <rect x={x(k)} y="36" width="142" height="229" fill={overlapColors[k]} opacity=".045"/>
          <text x={x(k+.5)} y="23" textAnchor="middle" fill={overlapColors[k]} fontSize="16">Символ {k+1}: {a>0?'+1':'−1'}</text>
        </g>)}
        {[0,1,2,3,4].map(u=><g key={u}><line x1={x(u)} x2={x(u)} y1="36" y2="265" stroke="#b8c9da" strokeDasharray="4 5"/><text x={x(u)} y="283" fontSize="15" textAnchor="middle" fill="#49627f">{u}</text></g>)}
        {[-1,0,1].map(a=><g key={a}><line x1="66" x2="776" y1={y(a)} y2={y(a)} stroke={a===0?gray:'#d4dfe9'}/><text x="54" y={y(a)+5} fontSize="15" textAnchor="end" fill="#49627f">{a>0?'+1':a}</text></g>)}
        <text x="776" y="301" textAnchor="end" fontSize="15" fill="#49627f">t / Tₛ</text>
        {mode==='rect'?overlapValues.map((a,k)=><path key={k} d={'M'+x(k)+','+y(0)+'V'+y(a)+'H'+x(k+1)+'V'+y(0)} fill="none" stroke={overlapColors[k]} strokeWidth="3"/>):<>
          {(mode==='rc'||showParts)&&overlapValues.map((a,k)=><path key={k} d={curve(u=>parts(u)[k])} stroke={overlapColors[k]} fill="none" strokeWidth={mode==='rc'?2.8:1.9} opacity={mode==='rc'?1:.58}/>)}
          {mode==='sum'&&<>
            <path d={curve(sum)} fill="none" stroke="#20364f" strokeWidth="3.2"/>
            {overlapValues.map((a,k)=><g key={k}><line x1={x(k+.5)} x2={x(k+.5)} y1="36" y2="265" stroke="#13805d" strokeDasharray="3 5" opacity=".6"/><circle cx={x(k+.5)} cy={y(sum(k+.5))} r="5" fill={green} stroke="#fff" strokeWidth="1.5"/></g>)}
            <line x1={x(cursor)} x2={x(cursor)} y1="36" y2="265" stroke={amber} strokeWidth="2"/>
            {showParts&&contributions.map((a,k)=><circle key={k} cx={x(cursor)} cy={y(a)} r="3.8" fill={overlapColors[k]}/>)}
            <circle cx={x(cursor)} cy={y(total)} r="6" fill={amber} stroke="#fff" strokeWidth="1.5"/>
          </>}
        </>}
      </svg>
    </div>
    {(mode!=='sum'||showParts)&&<div className="qpsk-plot-legend">{overlapColors.map((c,k)=><span key={k}><i style={{background:c}}/>Импульс {k+1}</span>)}</div>}
    {mode==='sum'&&<>
      <div className="qpsk-plot-legend"><span><i style={{background:'#20364f'}}/>Результирующий сигнал</span><span><i style={{background:green}}/>Центры символов</span><span><i style={{background:amber}}/>Курсор</span></div>
      <div className="qpsk-overlap-controls">
        <label>Момент измерения t / Tₛ: <output>{cursor.toFixed(2)}</output><input type="range" min="0" max="4" step="0.01" value={cursor} onChange={e=>setCursor(Number(e.target.value))}/></label>
        <div className="qpsk-overlap-buttons">{overlapValues.map((_,k)=><button type="button" key={k} onClick={()=>setCursor(k+.5)}>Центр {k+1}</button>)}</div>
      </div>
      <div className="qpsk-overlap-readouts" aria-live="polite">
        {contributions.map((a,k)=><div key={k}><small>Вклад {k+1}</small><strong style={{color:overlapColors[k]}}>{formatContribution(a)}</strong></div>)}
        <div className="qpsk-overlap-total"><small>Сумма</small><strong>{formatContribution(total)}</strong></div>
      </div>
    </>}
    <figcaption>{mode==='rect'?'Импульсы занимают собственные интервалы; каждый новый символ начинается через Tₛ.':mode==='rc'?'Четыре импульса с β = 0.35, взвешенные на +1, −1, +1, +1. Цветные кривые перекрываются.':'Сумма четырёх взвешенных RC-импульсов. В центрах вклад остальных символов равен нулю. Ползунок и кнопки изменяют только эту иллюстрацию.'}</figcaption>
  </figure>;
}

export function OverlapAnalogy() {
  const sinc=(u:number)=>Math.abs(u)<1e-10?1:Math.sin(Math.PI*u)/(Math.PI*u);
  const colors=[blue,green,red];
  return <div className="qpsk-theory-comparison">
    {(['ofdm','rc'] as const).map(mode=><figure className="qpsk-theory-figure" key={mode}>
      <strong>{mode==='ofdm'?'OFDM — перекрытие по частоте':'RC — перекрытие во времени'}</strong>
      <Plot title={mode==='ofdm'?'Нормированные sinc-спектры поднесущих':'Сдвинутые RC-импульсы'} xlabel={mode==='ofdm'?'(f − f₀) / Δf':'t / Tₛ'} ylabel={mode==='ofdm'?'Нормированная амплитуда':'Амплитуда'} xmin={-2} xmax={4} ymin={-.3} ymax={1.08}
        xticks={[-2,-1,0,1,2,3,4]} yticks={[-.25,0,.5,1]}
        curves={[0,1,2].map((n,i)=>({name:(mode==='ofdm'?'Поднесущая ':'Импульс ')+(n+1),color:colors[i],value:(u:number)=>mode==='ofdm'?sinc(u-n):raisedCosine(u-n,.35)}))}
        markers={[0,1,2].map((n,i)=>({x:n,y:1,color:colors[i]}))}/>
      <figcaption>{mode==='ofdm'?'Идеализированные sinc-кривые спектров поднесущих (показана вещественная форма без фазового множителя). Нули совпадают с частотами соседних поднесущих.':'Три RC-импульса с β = 0.35, сдвинутые на один символьный интервал; нули совпадают с центрами соседних импульсов.'}</figcaption>
    </figure>)}
  </div>;
}
