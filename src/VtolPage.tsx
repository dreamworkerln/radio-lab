import SiteHeader from './components/SiteHeader';
import VtolTheory from './components/VtolTheory';
const base=import.meta.env.BASE_URL;
export default function VtolPage(){return <main className="page"><SiteHeader active="others"/>
<nav className="breadcrumbs" aria-label="Навигационная цепочка"><a href={base}>Главная</a><span>/</span><a href={base+'others/'}>Другое</a><span>/</span><span>VTOL · Terrain Following</span></nav>
<section className="intro"><div className="eyebrow">OTHERS / ЭКСПЕРИМЕНТ 02 / КОНЦЕПЦИЯ</div><h1>VTOL: <em>Terrain Following</em></h1><p>Учебная постановка задачи измерения высоты над условным рельефом и изучения вертикального движения. Симулятор ещё не реализован.</p></section>
<VtolTheory/><footer className="footer"><span>Radio Lab · VTOL</span><a href={base+'others/'}>← Другое</a></footer></main>;}
