import {useMemo,useState} from 'react';
import {secondOrderStep,secondOrderMetrics} from '../lib/secondOrder';
import './pid.css';
const cases=[{z:0,label:'Без затухания',color:'#b9364c'},{z:.15,label:'Сильные колебания',color:'#c58a27'},{z:.5,label:'Умеренное затухание',color:'#8054ae'},{z:1,label:'Критическое затухание',color:'#13805d'},{z:2,label:'Апериодический отклик',color:'#3479de'}];
export default function SecondOrderExplorer(){
 const [zeta,setZeta]=useState(.5),[omega,setOmega]=useState(1),[compare,setCompare]=useState(true);
 const metrics=useMemo(()=>secondOrderMetrics(zeta,omega),[zeta,omega]);
 const x=(t:number)=>68+t/20*704,y=(v:number)=>242-v/2.1*210;
 const curve=(z:number)=>Array.from({length:1001},(_,i)=>{const t=i/50;return (i?'L':'M')+x(t).toFixed(2)+','+y(secondOrderStep(t,z,omega)).toFixed(2);}).join(' ');
 return <figure className="qpsk-theory-interactive second-order-explorer">
 <strong>Реакция канонической системы второго порядка на единичную ступень</strong>
 <div className="pid-presets">{cases.map(c=><button type="button" key={c.z} aria-pressed={zeta===c.z} onClick={()=>setZeta(c.z)}>{c.label}</button>)}</div>
 <div className="second-order-controls">
 <label>Коэффициент затухания ζ: <output>{zeta.toFixed(2)}</output><input type="range" min=".1" max="2" step=".05" value={Math.max(.1,zeta)} onChange={e=>setZeta(Number(e.target.value))}/></label>
 <label>Собственная частота ωₙ: <output>{omega.toFixed(2)} рад/с</output><input type="range" min=".5" max="3" step=".05" value={omega} onChange={e=>setOmega(Number(e.target.value))}/></label>
 </div>
 <label className="qpsk-overlap-check"><input type="checkbox" checked={compare} onChange={e=>setCompare(e.target.checked)}/>Сравнить с характерными режимами затухания</label>
 <div className="qpsk-plot-scroll" role="region" aria-label="График переходного процесса" tabIndex={0}><svg viewBox="0 0 800 290" role="img" aria-label="Реакция на единичную ступень и полоса установления">
 <rect x="68" y={y(1.02)} width="704" height={y(.98)-y(1.02)} fill="#13805d" opacity=".23"/>
 {[0,5,10,15,20].map(t=><g key={t}><line x1={x(t)} x2={x(t)} y1="32" y2="242" stroke="#d4dfe9"/><text x={x(t)} y="264" fontSize="16" textAnchor="middle" fill="#49627f">{t}</text></g>)}
 {[0,.5,1,1.5,2].map(v=><g key={v}><line x1="68" x2="772" y1={y(v)} y2={y(v)} stroke="#d4dfe9"/><text x="58" y={y(v)+5} fontSize="15" textAnchor="end" fill="#49627f">{v}</text></g>)}
 <line x1="68" x2="772" y1={y(1)} y2={y(1)} stroke="#49627f" strokeDasharray="5 5"/>
 {compare&&cases.map(c=><path key={c.z} d={curve(c.z)} stroke={c.color} opacity=".42" strokeWidth="1.8" fill="none"/>)}
 <path d={curve(zeta)} fill="none" stroke="#20364f" strokeWidth="3.3"/>
 {metrics.settle!==null&&metrics.settle<=20&&<line x1={x(metrics.settle)} x2={x(metrics.settle)} y1="32" y2="242" stroke="#13805d" strokeDasharray="5 5" strokeWidth="2"/>}
 <text x="68" y="20" fontSize="16" fill="#49627f">y(t)</text><text x="772" y="286" textAnchor="end" fontSize="16" fill="#49627f">Время, с</text>
 </svg></div>
 <div className="qpsk-plot-legend"><span><i style={{background:'#20364f'}}/>Выбранный отклик</span><span><i style={{background:'#13805d'}}/>Полоса ±2% / момент установления</span>{compare&&cases.map(c=><span key={c.z}><i style={{background:c.color}}/>ζ = {c.z}</span>)}</div>
 <div className="second-order-values" aria-live="polite">
 <div><small>Время нарастания (10–90%)</small><strong>{metrics.rise===null?'—':metrics.rise.toFixed(2)+' с'}</strong></div>
 <div><small>Перерегулирование</small><strong>{metrics.overshoot.toFixed(1)}%</strong></div>
 <div><small>Время установления (±2%)</small><strong>{metrics.settle===null?'Не устанавливается':metrics.settle.toFixed(2)+' с'}</strong></div>
 </div>
 <figcaption>Для выбранной собственной частоты показано первые 20 секунд. Времена определяются численно по рассчитанному отклику, в том числе за пределами графика; для ζ = 0 время установления отсутствует. Это самостоятельная иллюстрация, а не график полного PID.</figcaption>
 </figure>;
}
