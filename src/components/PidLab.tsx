import { useMemo,useState } from 'react';
import { simulatePid, PID_DEFAULT, PID_DT, PID_DURATION, PID_LOAD_TIME, type PidPoint, type PidConfig } from '../lib/pid';
import './pid.css';
type Series={label:string;color:string;value:(p:PidPoint)=>number;dashed?:boolean};
function Graph({title,points,series,time,load}:{title:string;points:PidPoint[];series:Series[];time:number;load:boolean}){
 const all=points.flatMap(p=>series.map(s=>s.value(p)));const min=Math.min(0,...all),max=Math.max(.1,...all),pad=(max-min)*.09;
 const low=min-pad,high=max+pad,x=(t:number)=>75+t/PID_DURATION*850,y=(v:number)=>28+(high-v)/(high-low)*206;
 const shown=points.filter((_,i)=>i%4===0);const current=points[Math.round(time/PID_DT)];
 return <figure className="pid-figure"><strong>{title}</strong><div className="pid-scroll" tabIndex={0} role="region" aria-label={title}><svg viewBox="0 0 960 280" role="img" aria-label={title}>
 {[0,5,10,15,20].map(t=><g key={t}><line x1={x(t)} x2={x(t)} y1="28" y2="234" stroke="#d4dfe9"/><text x={x(t)} y="257" textAnchor="middle" fill="#49627f" fontSize="16">{t}</text></g>)}
 {Array.from({length:5},(_,i)=>low+(high-low)*i/4).map(v=><g key={v}><line x1="75" x2="925" y1={y(v)} y2={y(v)} stroke="#d4dfe9"/><text x="66" y={y(v)+5} textAnchor="end" fill="#49627f" fontSize="15">{v.toFixed(2)}</text></g>)}
 <line x1="75" x2="925" y1={y(0)} y2={y(0)} stroke="#8296ad"/>
 {load&&<line x1={x(PID_LOAD_TIME)} x2={x(PID_LOAD_TIME)} y1="28" y2="234" stroke="#a16b20" strokeDasharray="5 5"/>}
 {series.map(s=><path key={s.label} d={shown.map((p,i)=>(i?'L':'M')+x(p.t).toFixed(2)+','+y(s.value(p)).toFixed(2)).join(' ')} fill="none" stroke={s.color} strokeWidth="2.7" strokeDasharray={s.dashed?'7 5':undefined}/>)}
 <line x1={x(time)} x2={x(time)} y1="28" y2="234" stroke="#49627f" strokeDasharray="4 4"/>
 {series.map(s=><circle key={s.label} cx={x(time)} cy={y(s.value(current))} r="4" fill={s.color} stroke="white"/>)}
 <text x="925" y="277" fontSize="15" textAnchor="end" fill="#49627f">Время, с</text>
 </svg></div><div className="pid-legend">{series.map(s=><span key={s.label}><i style={{background:s.color}}/>{s.label}</span>)}</div></figure>;
}
export default function PidLab(){
 const [cfg,setCfg]=useState<PidConfig>({...PID_DEFAULT});const [time,setTime]=useState(5);
 const points=useMemo(()=>simulatePid(cfg),[cfg]);const current=points[Math.round(time/PID_DT)];
 const controls:{key:keyof PidConfig;label:string;min:number;max:number;step:number}[]=[{key:'kp',label:'Kp — пропорциональный',min:0,max:12,step:.1},{key:'ki',label:'Ki — интегральный',min:0,max:8,step:.1},{key:'kd',label:'Kd — дифференциальный',min:0,max:6,step:.1},{key:'target',label:'Заданное положение',min:.5,max:2,step:.1},{key:'disturbance',label:'Внешняя сила с 10 с',min:-2,max:2,step:.1}];
 const presets=[{label:'P',kp:4,ki:0,kd:0},{label:'PI',kp:4,ki:2,kd:0},{label:'PD',kp:4,ki:0,kd:2},{label:'PID',kp:4,ki:2,kd:2}];
 return <section id="pid" className="pid-lab" aria-label="Интерактивная модель PID">
 <div className="pid-heading"><h2>Интерактивная модель</h2><button type="button" onClick={()=>{setCfg({...PID_DEFAULT});setTime(5);}}>Сбросить параметры</button></div>
 <div className="pid-presets">{presets.map(({label,...gains})=><button type="button" key={label} aria-pressed={cfg.kp===gains.kp&&cfg.ki===gains.ki&&cfg.kd===gains.kd} onClick={()=>setCfg(old=>({...old,...gains}))}>{label}</button>)}</div>
 <div className="pid-controls">{controls.map(c=><label key={c.key}>{c.label}: <output>{cfg[c.key].toFixed(1)}</output><input type="range" min={c.min} max={c.max} step={c.step} value={cfg[c.key]} onChange={e=>setCfg(old=>({...old,[c.key]:Number(e.target.value)}))}/></label>)}</div>
 <Graph title="Положение груза и заданное значение" points={points} series={[{label:'Задание r',color:'#8296ad',value:()=>cfg.target,dashed:true},{label:'Положение y',color:'#3479de',value:p=>p.y}]} time={time} load={cfg.disturbance!==0}/>
 <Graph title="Ошибка регулирования" points={points} series={[{label:'Ошибка e',color:'#b9364c',value:p=>p.error}]} time={time} load={cfg.disturbance!==0}/>
 <Graph title="Управляющая сила и её составляющие" points={points} series={[{label:'P',color:'#3479de',value:p=>p.p},{label:'I',color:'#13805d',value:p=>p.i},{label:'D',color:'#b9364c',value:p=>p.d},{label:'Сумма u',color:'#20364f',value:p=>p.u}]} time={time} load={cfg.disturbance!==0}/>
 <label className="pid-time">Момент времени: <output>{time.toFixed(2)} с</output><input type="range" min="0" max={PID_DURATION} step={PID_DT} value={time} onChange={e=>setTime(Number(e.target.value))}/></label>
 <div className="pid-values">{[['Положение',current.y],['Ошибка',current.error],['P',current.p],['I',current.i],['D',current.d],['Сила u',current.u]].map(([label,v])=><div key={label}><small>{label}</small><strong>{Number(v).toFixed(3)}</strong></div>)}</div>
 <p className="pid-note">Графики пересчитываются при изменении параметров. Пунктирная вертикаль — выбранный момент, оранжевая — начало внешнего воздействия (если оно ненулевое). Модель идеализирована: без ограничений силы и шумов измерения.</p>
 </section>;
}
