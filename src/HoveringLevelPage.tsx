import SiteHeader from './components/SiteHeader';
import SimulatorPanel from './vtol/ui/SimulatorPanel';
import { HOVERING_LEVEL } from './vtol/levels/HoveringLevel';

const base = import.meta.env.BASE_URL;
export default function HoveringLevelPage() {
    return <main className="page">
        <SiteHeader active="others"/>
        <nav className="breadcrumbs" aria-label="Навигационная цепочка"><a href={base}>Главная</a><span>/</span><a href={base+'others/'}>Другое</a><span>/</span><a href={base+'others/vtol/'}>Hover Simulator</a><span>/</span><a href={base+'others/vtol/campaign/'}>Campaign</a><span>/</span><span>{HOVERING_LEVEL.title}</span></nav>
        <section className="intro section-intro"><div className="eyebrow">CAMPAIGN / LEVEL {String(HOVERING_LEVEL.number).padStart(2,'0')}</div><h1>{HOVERING_LEVEL.title}</h1><p>Первый учебный уровень: стабилизация одной координаты. <a href={base+'others/pid/#pid-theory'}>Теория PID-регулятора</a>.</p></section>
        <SimulatorPanel level={HOVERING_LEVEL}/>
        <footer className="footer"><span>Radio Lab · Hovering</span><a href={base+'others/vtol/campaign/'}>← Campaign</a></footer>
    </main>;
}
