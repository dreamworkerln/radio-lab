import SiteHeader from './components/SiteHeader';
import OfdmTheory from './components/OfdmTheory';
const base=import.meta.env.BASE_URL;
export default function OfdmPage(){
  return <main className="page"><SiteHeader active="ofdm"/>
    <nav className="breadcrumbs" aria-label="Навигационная цепочка"><a href={base}>Главная</a><span aria-hidden="true">/</span><span>OFDM</span></nav>
    <section className="intro"><div className="eyebrow">OFDM / УЧЕБНЫЙ РАЗДЕЛ В РАЗРАБОТКЕ</div><h1>OFDM: <em>ортогональность</em> поднесущих</h1><p>Почему несколько сигналов можно передавать одновременно в общей полосе частот и независимо восстанавливать их на приёмнике.</p></section>
    <OfdmTheory/>
    <footer className="footer"><span>Radio Lab · OFDM</span><a href={base}>← Все разделы</a></footer>
  </main>;
}
