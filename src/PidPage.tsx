import SiteHeader from './components/SiteHeader';
import PidLab from './components/PidLab';
import PidTheory from './components/PidTheory';
const base=import.meta.env.BASE_URL;
export default function PidPage(){return <main className="page"><SiteHeader active="others"/>
<nav className="breadcrumbs" aria-label="Навигационная цепочка"><a href={base}>Главная</a><span>/</span><a href={base+'others/'}>Другое</a><span>/</span><span>PID</span></nav>
<section className="intro"><div className="eyebrow">OTHERS / ЭКСПЕРИМЕНТ 01</div><h1>PID-регулятор: <em>обратная связь</em></h1><p>Как система автоматически удерживает заданное значение. В эксперименте регулируется положение груза на пружине: можно менять три коэффициента регулятора и наблюдать движение, ошибку и управляющую силу.</p><p><a href="#pid-theory">Перейти к теории ↓</a></p></section>
<PidLab/><PidTheory/><footer className="footer"><span>Radio Lab · PID</span><a href={base+'others/'}>← Другое</a></footer></main>;}
