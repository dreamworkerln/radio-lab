import SiteHeader from './components/SiteHeader';
import QpskLab from './components/QpskLab';
import QpskTheory from './components/QpskTheory';

const base = import.meta.env.BASE_URL;

export default function QpskPage() {
  return (
    <main className="page">
      <SiteHeader active="constellations" />
      <nav className="breadcrumbs" aria-label="Навигационная цепочка">
        <a href={base}>Главная</a><span aria-hidden="true">/</span>
        <a href={base + 'constellations/'}>Созвездия</a><span aria-hidden="true">/</span><span>QPSK / OQPSK</span>
      </nav>
      <section className="intro">
        <div className="eyebrow">СОЗВЕЗДИЯ / ЭКСПЕРИМЕНТ 01</div>
        <h1>QPSK и OQPSK: сигнал во времени <em>и</em> на фазовой плоскости</h1>
        <p>Выберите QPSK или OQPSK. Изменяйте последовательность битов, параметры формирования импульсов и положение временного курсора. Сравните траектории на фазовой плоскости и графики I(t) и Q(t).</p>
      </section>
      <QpskLab />
      <QpskTheory />
      <footer className="footer"><span>Radio Lab · QPSK / OQPSK</span><a href={base + 'constellations/'}>← Все созвездия</a></footer>
    </main>
  );
}
