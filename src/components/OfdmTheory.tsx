import { useState, type ReactNode } from 'react';
import { Formula, MathInline } from './Math';
import { OFDM_AMPLITUDES, carrier, sumCarriers, projectCarrier, normalizedSinc } from '../lib/ofdm';
import { OverlapAnalogy } from './QpskTheoryPlots';
import './timing-theory.css';
import './qpsk-theory.css';
import './ofdm.css';

const titles=['Что означает ортогональность?','Пример с синусоидами','Поднесущие OFDM','Как приёмник выделяет нужную поднесущую?','Почему спектры перекрываются?','Сравнение OFDM и Raised Cosine','Практические эксперименты','Дальнейшее развитие и источники'];
const colors=['#3479de','#13805d','#b9364c','#8054ae'];
function Section({n,children}:{n:number;children:ReactNode}){return <section><h3 id={'ofdm-theory-'+n}>{n}. {titles[n-1]}</h3>{children}</section>;}
function Cite({n}:{n:number}){return <sup className="theory-citations"><a href={'#ofdm-ref-'+n}>[{n}]</a></sup>;}
function Wave({fn,color,label,scale=1,area=false}:{fn:(u:number)=>number;color:string;label:string;scale?:number;area?:boolean}){
  const x=(u:number)=>46+u*720,y=(v:number)=>87-v*62/scale;
  const path=Array.from({length:721},(_,i)=>(i?'L':'M')+x(i/720).toFixed(2)+','+y(fn(i/720)).toFixed(2)).join(' ');
  return <div className="ofdm-wave"><strong>{label}</strong><svg viewBox="0 0 800 178" role="img" aria-label={label}>
    {[0,.25,.5,.75,1].map(u=><g key={u}><line x1={x(u)} x2={x(u)} y1="13" y2="157" stroke="#d4dfe9" strokeDasharray="4 5"/><text x={x(u)} y="173" fontSize="16" textAnchor="middle" fill="#49627f">{u}</text></g>)}
    <path d="M46 87H766" stroke="#8296ad"/>
    {[-scale,0,scale].map(v=><text key={v} x="38" y={y(v)+5} textAnchor="end" fontSize="14" fill="#49627f">{v}</text>)}
    {area&&Array.from({length:360},(_,i)=>{const v=fn((i+.5)/360);return <rect key={i} x={x(i/360)} y={Math.min(y(v),87)} width="2.1" height={Math.abs(y(v)-87)} fill={v>=0?'#13805d':'#b9364c'} opacity=".23"/>;})}
    <path d={path} fill="none" stroke={color} strokeWidth="2.8"/><text x="790" y="173" fontSize="14" textAnchor="end" fill="#49627f">t / Tᵤ</text>
  </svg></div>;
}
function OrthogonalityDemo(){
  const [selected,setSelected]=useState(1);
  const [amplitudes,setAmplitudes]=useState<number[]>([...OFDM_AMPLITUDES]);
  const recovered=projectCarrier(amplitudes,selected);
  const scale=Math.max(1,Math.ceil(amplitudes.reduce((s,a)=>s+Math.abs(a),0)));
  return <figure className="qpsk-theory-interactive"><strong>Интерактивная демонстрация: сумма трёх поднесущих</strong>
    <div className="ofdm-controls">{amplitudes.map((a,i)=><label key={i}>Коэффициент a{i+1}: <output>{a.toFixed(2)}</output><input type="range" min="-1" max="1" step=".05" value={a} onChange={e=>setAmplitudes(old=>old.map((v,k)=>k===i?Number(e.target.value):v))}/></label>)}</div>
    <div className="qpsk-plot-scroll" role="region" aria-label="Составляющие и суммарный сигнал" tabIndex={0}>
      {amplitudes.map((a,i)=><Wave key={i} label={'Поднесущая '+(i+1)} fn={u=>a*carrier(u,i+1)} color={colors[i]}/>)}
      <Wave label="Суммарный сигнал" fn={u=>sumCarriers(u,amplitudes)} color="#20364f" scale={scale}/>
    </div>
    <div className="ofdm-select"><label>Выделяемая поднесущая <select value={selected} onChange={e=>setSelected(Number(e.target.value))}>{amplitudes.map((_,i)=><option key={i} value={i+1}>Поднесущая {i+1}</option>)}</select></label><button type="button" onClick={()=>{setAmplitudes([...OFDM_AMPLITUDES]);setSelected(1);}}>Сбросить параметры</button></div>
    <div className="qpsk-plot-scroll" role="region" aria-label="Произведение на опорную синусоиду" tabIndex={0}><Wave label="Произведение суммы на опорный сигнал" fn={u=>sumCarriers(u,amplitudes)*carrier(u,selected)} color="#49627f" scale={scale} area/></div>
    <div className="ofdm-readout" aria-live="polite"><div><small>Исходный коэффициент</small><strong>{amplitudes[selected-1].toFixed(3)}</strong></div><div><small>Результат интегрирования × 2</small><strong>{(Math.abs(recovered)<1e-12?0:recovered).toFixed(3)}</strong></div><div><small>Ошибка</small><strong>{Math.abs(recovered-amplitudes[selected-1]).toExponential(2)}</strong></div></div>
    <figcaption>Результат вычисляется из суммарного сигнала численным интегрированием (512 точек середины интервалов), а не подставляется из исходных коэффициентов. Зелёная и красная области соответствуют положительному и отрицательному вкладам в интеграл.</figcaption>
  </figure>;
}
function Spectra(){
  const x=(u:number)=>48+(u+2)*100,y=(a:number)=>176-a*123;
  return <figure className="qpsk-theory-figure"><div className="qpsk-plot-scroll" role="region" aria-label="Четыре перекрывающихся спектра" tabIndex={0}><svg viewBox="0 0 800 240" role="img" aria-label="Нормированные sinc-спектры четырёх поднесущих">
    {[0,1,2,3].map(k=><g key={k}><line x1={x(k)} x2={x(k)} y1="24" y2="215" stroke="#8296ad" strokeDasharray="4 5"/><text x={x(k)} y="18" textAnchor="middle" fontSize="17" fill="#49627f">f{k}</text></g>)}
    <path d="M48 176H748" stroke="#8296ad"/>
    {[0,1,2,3].map(k=><g key={k}><path d={Array.from({length:701},(_,i)=>{const u=-2+i/100;return (i?'L':'M')+x(u)+','+y(normalizedSinc(u-k));}).join(' ')} fill="none" stroke={colors[k]} strokeWidth="2.5"/><circle cx={x(k)} cy={y(1)} r="5" fill={colors[k]}/><circle cx={x(k)} cy={y(0)} r="4" fill="#49627f"/></g>)}
    <text x="748" y="232" textAnchor="end" fontSize="16" fill="#49627f">(f − f₀) / Δf</text>
    <path d={'M'+x(0)+' 210H'+x(1)+'m0 -5v10M'+x(0)+' 205v10'} stroke="#49627f" fill="none"/><text x={x(.5)} y="232" textAnchor="middle" fontSize="16" fill="#49627f">Δf</text>
  </svg></div><figcaption>Действительные sinc-огибающие спектров при прямоугольном полезном окне (без фазового множителя); это не график мощности. Центр каждой поднесущей совпадает с нулями остальных.</figcaption></figure>;
}
export default function OfdmTheory(){
  const base=import.meta.env.BASE_URL;
  return <article id="ofdm-theory" className="timing-theory qpsk-theory ofdm-theory" aria-label="Теория OFDM">
    <div className="theory-kicker">ТЕОРИЯ / ORTHOGONAL FREQUENCY DIVISION MULTIPLEXING</div>
    <h2>Как работает ортогональное частотное мультиплексирование</h2>
    <p>OFDM распределяет данные по множеству одновременно передаваемых поднесущих. Их спектры перекрываются, но при соблюдении условий ортогональности данные можно выделить независимо.<Cite n={1}/></p>
    <details className="theory-toc" open><summary>Оглавление</summary><ol>{titles.map((t,i)=><li key={t}><a href={'#ofdm-theory-'+(i+1)}>{t}</a></li>)}</ol></details>
    <Section n={1}>
      <p>В геометрии два ненулевых вектора ортогональны, если угол между ними равен 90°, а скалярное произведение равно нулю.</p>
      <figure className="qpsk-theory-figure qpsk-compact-figure"><svg viewBox="0 0 480 220" role="img" aria-label="Два перпендикулярных вектора"><path d="M85 180V35L77 48M85 35L93 48" stroke="#13805d" strokeWidth="4" fill="none"/><path d="M85 180H388L374 172M388 180L374 188" stroke="#3479de" strokeWidth="4" fill="none"/><path d="M85 150H115V180" stroke="#49627f" fill="none"/><g fontSize="21" fill="#334b65"><text x="126" y="140">90°</text><text x="98" y="38">b</text><text x="396" y="185">a</text><text x="237" y="72">a · b = 0</text></g></svg><figcaption>Ортогональность векторов — простейшая геометрическая аналогия.</figcaption></figure>
      <p>Функции тоже можно рассматривать как векторы. Для комплексных сигналов на интервале от 0 до T скалярное произведение определяется интегралом:</p>
      <Formula tex={String.raw`\langle x,y\rangle=\int_0^T x(t)y^*(t)\,dt`} />
      <p>Звёздочка означает комплексное сопряжение: <MathInline tex={String.raw`(a+jb)^*=a-jb`} />. Если интеграл равен нулю, функции ортогональны на этом интервале. Это не означает, что их мгновенное произведение равно нулю.</p>
    </Section>
    <Section n={2}>
      <p>Первый косинус совершает один полный период за T, второй — два. Оба существуют одновременно на всём интервале.</p>
      <figure className="qpsk-theory-figure"><div className="qpsk-plot-scroll" role="region" aria-label="Две ортогональные синусоиды и их произведение" tabIndex={0}>
        <Wave label="Первый косинус: один период" fn={u=>carrier(u,1)} color={colors[0]}/>
        <Wave label="Второй косинус: два периода" fn={u=>carrier(u,2)} color={colors[1]}/>
        <Wave label="Произведение косинусов" fn={u=>carrier(u,1)*carrier(u,2)} color="#49627f" area/>
      </div><figcaption>Положительная (зелёная) и отрицательная (красная) площади компенсируют друг друга.</figcaption></figure>
      <Formula tex={String.raw`\int_0^T\cos\left(\frac{2\pi t}{T}\right)\cos\left(\frac{4\pi t}{T}\right)\,dt=0`} />
      <p>Используя формулу произведения косинусов, интеграл можно представить как сумму интегралов косинусов с одним и тремя периодами. Каждый из них равен нулю на полном интервале T.</p>
    </Section>
    <Section n={3}>
      <p>В OFDM полезный интервал символа <MathInline tex={String.raw`T_u`} /> не включает циклический префикс. Поднесущие разнесены на частоту:</p>
      <Formula tex={String.raw`\Delta f=\frac{1}{T_u}`} />
      <p>Например, при <MathInline tex={String.raw`T_u=100\,\text{мкс}`} /> разнос составляет <MathInline tex={String.raw`\Delta f=10\,\text{кГц}`} />. В комплексной огибающей поднесущая с индексом k имеет вид:</p>
      <Formula tex={String.raw`s_k(t)=e^{j2\pi k\Delta f t},\qquad 0\le t<T_u`} />
      <Formula tex={String.raw`\begin{aligned}\langle s_k,s_m\rangle&=\int_0^{T_u}s_k(t)s_m^*(t)\,dt\\&=\int_0^{T_u}e^{j2\pi(k-m)t/T_u}\,dt\\&=\begin{cases}T_u,&k=m\\0,&k\ne m\end{cases}\end{aligned}`} />
      <p>При разных индексах разность частот соответствует целому ненулевому числу оборотов комплексного вектора за полезный интервал. Его среднее равно нулю. При одинаковых индексах произведение постоянно равно единице.<Cite n={2}/></p>
    </Section>
    <Section n={4}>
      <p>Пусть передаются три вещественных коэффициента: 1, 0.6 и −0.8. Передатчик складывает три косинуса с соответствующими амплитудами. Приёмник умножает сумму на выбранный опорный косинус и интегрирует за весь интервал.</p>
      <Formula tex={String.raw`r(t)=\sum_{k=1}^{3}a_k\cos(2\pi kt/T_u)`} />
      <Formula tex={String.raw`\hat a_m=\frac{2}{T_u}\int_0^{T_u}r(t)\cos(2\pi mt/T_u)\,dt=a_m`} />
      <p>Множитель 2 нужен потому, что энергия единичного косинуса за интервал равна <MathInline tex={String.raw`T_u/2`} />. Вклады остальных косинусов обнуляются. Для комплексных экспонент нормировка другая: <MathInline tex={String.raw`1/T_u`} />.</p>
      <OrthogonalityDemo/>
      <p>В настоящем OFDM каждый коэффициент может быть комплексным символом QPSK, 16-QAM, 64-QAM и т. д. Для идеального канала:</p>
      <Formula tex={String.raw`r(t)=\sum_k a_k s_k(t),\qquad \hat a_m=\frac1{T_u}\int_0^{T_u}r(t)s_m^*(t)\,dt`} />
      <p>В дискретном тракте аналогичные проекции вычисляются DFT; эффективный алгоритм FFT позволяет получить коэффициенты всех поднесущих одновременно. Передатчик строит временной сигнал через обратное преобразование, обычно IFFT.<Cite n={2}/><Cite n={3}/></p>
    </Section>
    <Section n={5}>
      <p>Ограничение комплексной экспоненты прямоугольным полезным интервалом приводит к sinc-образной спектральной огибающей. В нормированной форме без фазового множителя:</p>
      <Formula tex={String.raw`S_k(f)\propto\operatorname{sinc}((f-f_k)T_u),\quad\operatorname{sinc}(x)=\frac{\sin(\pi x)}{\pi x}`} />
      <Spectra/>
      <p>При <MathInline tex={String.raw`f_k=f_0+k/T_u`} /> нули спектра поднесущей совпадают с частотами остальных поднесущих. Поэтому отдельные защитные полосы между каждой парой поднесущих не нужны. Это идеализированный спектр полезного окна, а не измеренный спектр реального Wi-Fi передатчика с циклическим префиксом и оконной обработкой.<Cite n={1}/></p>
    </Section>
    <Section n={6}>
      <p>Аналогия с формированием Raised Cosine из первого эксперимента: перекрытие не обязательно означает взаимные помехи. В RC нули относятся к моментам времени, а в OFDM — к частотам соседних поднесущих и соответствующим скалярным произведениям.</p>
      <OverlapAnalogy/>
      <div className="qpsk-plot-scroll"><table><thead><tr><th>Свойство</th><th>Raised Cosine</th><th>OFDM</th></tr></thead><tbody>
      <tr><td>Что перекрывается</td><td>Импульсы символов</td><td>Спектры поднесущих</td></tr>
      <tr><td>Область</td><td>Время</td><td>Частота</td></tr>
      <tr><td>Разнесение</td><td><MathInline tex={String.raw`T_s`} /></td><td><MathInline tex={String.raw`1/T_u`} /></td></tr>
      <tr><td>Условие разделения</td><td>Критерий Найквиста</td><td>Ортогональность</td></tr>
      <tr><td>Выделение</td><td>Отсчёт в центре символа</td><td>Проекция / FFT</td></tr>
      <tr><td>Нарушение условий</td><td>ISI — межсимвольная интерференция</td><td>ICI — межподнесущая интерференция (также возможна ISI при многолучевости)</td></tr>
      </tbody></table></div>
      <p className="theory-key">Механизмы не идентичны. В OFDM важны правильное окно наблюдения и частотная синхронизация; в RC-сигнале — правильные моменты решения. Подробнее: <a href={base+'constellations/qpsk/#qpsk-theory-10'}>перекрытие RC-импульсов</a>.</p>
    </Section>
    <Section n={7}>
      <h4>Эксперимент 1. Выделение поднесущих</h4><p>Сбросите параметры интерактивной иллюстрации в разделе 4. Последовательно выберите каждую поднесущую. Сравните восстановленные коэффициенты 1, 0.6 и −0.8 с переданными.</p>
      <h4>Эксперимент 2. Независимость коэффициентов</h4><p>Выберите вторую поднесущую и измените амплитуды первой и третьей. Проследите за изменением суммарной формы сигнала и неизменностью восстановленного коэффициента второй поднесущей.</p>
      <h4>Эксперимент 3. Нули спектров</h4><p>Сравните рисунок спектров в разделе 5 с диаграммой RC в разделе 6. Найдите максимумы и нулевые значения соседних кривых.</p>
    </Section>
    <Section n={8}>
      <p>Текущий раздел демонстрирует только принцип ортогональности и численную проекцию вещественных сигналов. Полноценный комплексный OFDM-тракт пока не реализован.</p>
      <p>Следующие темы: комплексные символы на поднесущих, IFFT/FFT, циклический префикс, многолучевой канал, частотное рассогласование и нарушение ортогональности. Это план дальнейшего развития, а не перечень готовых симуляторов.</p>
      <ol className="theory-references">
        <li id="ofdm-ref-1">MathWorks. <a href="https://www.mathworks.com/help/comm/gs/introduction-to-ofdm.html" target="_blank" rel="noreferrer">Introduction to OFDM</a>. Communications Toolbox, вводный раздел о поднесущих и спектрах.</li>
        <li id="ofdm-ref-2">MathWorks. <a href="https://www.mathworks.com/help/comm/ref/ofdmmod.html" target="_blank" rel="noreferrer">ofdmmod — Modulate signals using OFDM method</a>. Ортогональность и формирование OFDM.</li>
        <li id="ofdm-ref-3">MathWorks. <a href="https://www.mathworks.com/help/comm/ref/ofdmdemod.html" target="_blank" rel="noreferrer">ofdmdemod — Demodulate signals using OFDM method</a>. FFT и восстановление поднесущих.</li>
      </ol>
    </Section>
  </article>;
}
