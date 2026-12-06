import SiteHeader from './components/SiteHeader';

const base = import.meta.env.BASE_URL;
function QpskPreview() {
  const dots = [[75,30],[135,30],[75,90],[135,90]];
  return (
    <svg className="preview-svg" viewBox="0 0 210 120" role="img" aria-label="Четыре точки созвездия QPSK">
      <path d="M105 8V112M22 60H188" stroke="#45617d" strokeWidth="1.4" />
      <circle cx="105" cy="60" r="43" fill="none" stroke="#45617d" strokeDasharray="4 5" />
      {dots.map(([x,y],index)=><circle key={index} cx={x} cy={y} r="6" fill="#63a0ff" />)}
    </svg>
  );
}
export default function Constellations() {
  return (
    <main className="page">
      <SiteHeader active="constellations" />
      <nav className="breadcrumbs" aria-label="Навигационная цепочка">
        <a href={base}>Главная</a><span aria-hidden="true">/</span><span>Созвездия</span>
      </nav>
      <section className="intro section-intro">
        <div className="eyebrow">РАЗДЕЛ 01 / ЦИФРОВАЯ МОДУЛЯЦИЯ</div>
        <h1>Созвездия <em>I/Q</em></h1>
        <p>Диаграмма созвездия показывает символы на комплексной плоскости. Здесь собраны интерактивные модели: от расположения точек до изменений I(t) и Q(t) во времени.</p>
      </section>
      <section className="catalog-section" aria-labelledby="models-heading">
        <div className="section-heading"><h2 id="models-heading">Симуляторы</h2><span className="section-count">2 эксперимента</span></div>
        <div className="model-grid">
          <a href={base + 'constellations/qpsk/'} className="model-card model-card-live">
            <div className="model-preview"><QpskPreview/></div>
            <div className="model-card-content">
              <span className="card-status ready">Работает</span>
              <h3>QPSK / OQPSK — комплексная огибающая</h3>
              <p>Сравнение синхронной и смещённой QPSK, редактирование битов, временные графики и формирование Raised Cosine.</p>
              <span className="category-link">Запустить симулятор →</span>
            </div>
          </a>
          <a href={base + 'constellations/timing/'} className="model-card model-card-live">
            <div className="model-preview">
              <svg className="preview-svg" viewBox="0 0 210 120" role="img" aria-label="Облако отсчётов до и после синхронизации">
                <path d="M22 60 H96 M59 15 V107 M114 60 H201 M157 15 V107" stroke="#45617d" />
                {Array.from({ length: 28 }, (_, n) => {
                  const angle = n * 2.4;
                  const radius = 7 + (n % 7) * 4;
                  return <circle key={n} cx={59 + Math.cos(angle) * radius} cy={60 + Math.sin(angle) * radius} r="2.2" fill="#63a0ff" opacity=".8" />;
                })}
                {[[137,40],[177,40],[137,80],[177,80]].map(([x,y],n) => <circle key={n} cx={x} cy={y} r="5" fill="#65e5ad" />)}
              </svg>
            </div>
            <div className="model-card-content">
              <span className="card-status ready">Работает</span>
              <h3>Восстановление символьной синхронизации</h3>
              <p>Детектор Гарднера, дробная интерполяция, временная ошибка и диаграммы созвездия до и после восстановления символьного такта.</p>
              <span className="category-link">Запустить эксперимент →</span>
            </div>
          </a>
          <article className="model-card model-card-future">
            <div className="model-preview model-preview-empty" aria-hidden="true">••</div>
            <div className="model-card-content"><span className="card-status planned">В планах</span><h3>BPSK</h3><p>Два символа и поворот фазы на 180°.</p></div>
          </article>
          <article className="model-card model-card-future">
            <div className="model-preview model-preview-empty" aria-hidden="true">✦</div>
            <div className="model-card-content"><span className="card-status planned">В планах</span><h3>QAM</h3><p>Амплитуда, фаза и плотные решётки созвездий.</p></div>
          </article>
        </div>
      </section>
      <footer className="footer"><span>Radio Lab · Созвездия</span><a href={base}>Вернуться в каталог</a></footer>
    </main>
  );
}
