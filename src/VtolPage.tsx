import SiteHeader from './components/SiteHeader';
import VtolTheory from './components/VtolTheory';
import HoveringPanel from './vtol/ui/HoveringPanel';
const base=import.meta.env.BASE_URL;
export default function VtolPage(){return <main className="page"><SiteHeader active="others"/>
<nav className="breadcrumbs" aria-label="Навигационная цепочка"><a href={base}>Главная</a><span>/</span><a href={base+'others/'}>Другое</a><span>/</span><span>VTOL · Terrain Following</span></nav>
<section className="intro"><div className="eyebrow">OTHERS / ЭКСПЕРИМЕНТ 02 / ПРОТОТИП</div><h1>VTOL: <em>Terrain Following</em></h1><p>Учебная постановка задачи измерения высоты над условным рельефом и изучения вертикального движения. Доступен первый уровень кампании Hovering над ровной поверхностью: настройка PID и непрерывное удержание цели.</p></section>
<HoveringPanel/><VtolTheory/><footer className="footer"><span>Radio Lab · VTOL</span><a href={base+'others/'}>← Другое</a></footer></main>;}
