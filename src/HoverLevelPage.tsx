import SiteHeader from './components/SiteHeader';
import SimulatorPanel from './vtol/ui/SimulatorPanel';
import type { LevelConfig } from './vtol/levels/LevelConfig';

const base = import.meta.env.BASE_URL;
export default function HoverLevelPage({ level }: { readonly level: LevelConfig }) {
    return <main className="page">
        <SiteHeader active="others"/>
        <nav className="breadcrumbs" aria-label="Навигационная цепочка"><a href={base}>Главная</a><span>/</span><a href={base+'others/'}>Другое</a><span>/</span><a href={base+'others/vtol/'}>Hover Simulator</a><span>/</span><a href={base+'others/vtol/campaign/'}>Campaign</a><span>/</span><span>{level.title}</span></nav>
        <section className="intro section-intro"><div className="eyebrow">CAMPAIGN / LEVEL {String(level.number).padStart(2,'0')}</div><h1>{level.title}</h1><p>{level.environment.terrain ? 'Посадка в шахту: столкновения со стенками и дном.' : level.objective.kind === 'hold-circle' ? 'Взлёт и удержание центра в круговой зоне.' : level.axes.length === 2 ? 'Третий учебный уровень: стабилизация двух координат.' : level.number === 1 ? 'Первый учебный уровень: стабилизация одной координаты.' : 'Второй учебный уровень: удержание центра у поверхности.'} <a href={base+'others/pid/#pid-theory'}>Теория PID-регулятора</a>.</p></section>
        <SimulatorPanel level={level}/>
        <footer className="footer"><span>Radio Lab · {level.title}</span><a href={base+'others/vtol/campaign/'}>← Campaign</a></footer>
    </main>;
}
