import SiteHeader from './components/SiteHeader';

const base = import.meta.env.BASE_URL;

export default function App() {
  return (
    <main className="page">
      <SiteHeader active="home" />
      <section className="intro home-intro">
        <div className="eyebrow">RADIO LAB / ИНТЕРАКТИВНЫЕ ЭКСПЕРИМЕНТЫ</div>
        <h1>Радиосвязь, которую можно <em>исследовать</em></h1>
        <p>Меняйте параметры, запускайте моделирование и наблюдайте за сигналами — от битов и фазовых созвездий до радиоканала. Эксперименты сгруппированы по тематическим разделам.</p>
      </section>
      <section aria-labelledby="sections-heading" className="catalog-section">
        <div className="section-heading">
          <div>
            <div className="eyebrow">КАТАЛОГ</div>
            <h2 id="sections-heading">Разделы лаборатории</h2>
          </div>
          <span className="section-count">4 активных раздела</span>
        </div>
        <div className="category-grid">
          <a className="category-card category-card-active" href={base + 'constellations/'}>
            <div className="category-top"><span className="category-icon">◈</span><span className="card-status ready">Доступно</span></div>
            <svg className="category-visual" viewBox="0 0 300 118" role="img" aria-label="Пример диаграммы созвездия">
              <path d="M150 7V111M38 59H262" stroke="#28445f" strokeWidth="1.5" />
              <circle cx="150" cy="59" r="46" fill="none" stroke="#28445f" strokeDasharray="3 5"/>
              {[[117,26],[183,26],[117,92],[183,92]].map(([x,y],n)=><circle key={n} cx={x} cy={y} r="8" fill="#4e94ff" stroke="#93bcff" strokeWidth="2" />)}
            </svg>
            <h3>Созвездия и модуляция</h3>
            <p>Фазовая плоскость I/Q, временные диаграммы QPSK и OQPSK, восстановление символьной синхронизации.</p>
            <span className="category-link">Открыть раздел <span aria-hidden="true">→</span></span>
          </a>
          <a className="category-card category-card-active" href={base+'ofdm/'}>
            <div className="category-top"><span className="category-icon">∿</span><span className="card-status ready">В разработке</span></div>
            <svg className="category-visual" viewBox="0 0 300 118" role="img" aria-label="Перекрывающиеся спектры поднесущих OFDM">
              <path d="M12 85H288" stroke="#28445f"/>
              {[90,150,210].map((c,k)=><path key={c} d={Array.from({length:281},(_,i)=>{const u=(10+i-c)/60;const v=Math.abs(u)<1e-10?1:Math.sin(Math.PI*u)/(Math.PI*u);return (i?'L':'M')+(10+i)+','+(85-65*v);}).join(' ')} fill="none" stroke={['#64a6ff','#5de2a5','#ff8791'][k]} strokeWidth="2"/>)}
            </svg>
            <h3>OFDM</h3><p>Ортогональные поднесущие, суммарный сигнал, выделение данных и перекрывающиеся спектры. Вводный учебный раздел.</p>
            <span className="category-link">Открыть раздел <span aria-hidden="true">→</span></span>
          </a>
          <a className="category-card category-card-active" href={base+'others/'}>
            <div className="category-top"><span className="category-icon">↻</span><span className="card-status ready">В разработке</span></div>
            <svg className="category-visual" viewBox="0 0 300 118" role="img" aria-label="Реакция системы с обратной связью"><path d="M20 95H280M20 12V95" stroke="#28445f"/><path d="M20 35H280" stroke="#93bcff" strokeDasharray="5 5"/><path d="M20 95C45 95 52 12 95 27S142 47 173 35S220 35 280 35" fill="none" stroke="#5de2a5" strokeWidth="3"/></svg>
            <h3>Others / Другое</h3><p>Общие инженерные принципы: обратная связь, регулирование и PID-регулятор.</p>
            <span className="category-link">Открыть раздел <span aria-hidden="true">→</span></span>
          </a>
          <a className="category-card category-card-active" href={base+'spectra/'}>
            <div className="category-top"><span className="category-icon">∿</span><span className="card-status ready">Доступно</span></div>
            <img className="category-visual" src={base+'spectra/figures/01_spectrogram.png'} alt="Спектрограмма чирпов" style={{objectFit:'contain',background:'#fff'}} />
            <h3>Сигналы и спектры</h3><p>Спектрограмма, FFT и STFT, оконные функции, Hop и интерактивный анализ I/Q-чирпов LoRa.</p>
            <span className="category-link">Открыть раздел <span aria-hidden="true">→</span></span>
          </a>
          <article className="category-card category-card-planned">
            <div className="category-top"><span className="category-icon">⌁</span><span className="card-status planned">В планах</span></div>
            <div className="category-placeholder" aria-hidden="true">⌁⌁⌁</div>
            <h3>LoRa PHY</h3>
            <p>Чирпы, ширина полосы, spreading factor и демодуляция.</p>
          </article>
        </div>
      </section>
      <footer className="footer"><span>Radio Lab · Открытый учебный проект</span><span>Эксперименты работают в браузере</span></footer>
    </main>
  );
}
