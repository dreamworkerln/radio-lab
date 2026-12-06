import SiteHeader from './components/SiteHeader';
import TimingLab from './components/TimingLab';
import TimingTheory from './components/TimingTheory';
import './components/timing-theory.css';

const base = import.meta.env.BASE_URL;
export default function TimingPage() {
  return (
    <main className="page">
      <SiteHeader active="constellations" />
      <nav className="breadcrumbs" aria-label="Навигационная цепочка">
        <a href={base}>Главная</a><span aria-hidden="true">/</span>
        <a href={base + 'constellations/'}>Созвездия</a><span aria-hidden="true">/</span><span>Восстановление такта</span>
      </nav>
      <section className="intro">
        <div className="eyebrow">СОЗВЕЗДИЯ / ЭКСПЕРИМЕНТ 02</div>
        <h1>Как приёмник находит <em>момент символа</em></h1>
        <p>У передатчика и приёмника нет общего тактового сигнала. На основе нескольких комплексных отсчётов на символ демодулятор восстанавливает моменты принятия решений с помощью детектора Гарднера и интерполяции.</p>
      </section>
      <div id="timing-lab-top"><TimingLab /></div>
      <TimingTheory />
      <footer className="footer">
        <span>Radio Lab · Symbol Timing Recovery</span>
        <a href={base + 'constellations/'}>← Все эксперименты по созвездиям</a>
      </footer>
    </main>
  );
}
