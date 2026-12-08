import SiteHeader from './components/SiteHeader';
import VtolTheory from './components/VtolTheory';

const base = import.meta.env.BASE_URL;
export default function VtolPage() {
    return <main className="page">
        <SiteHeader active="others"/>
        <nav className="breadcrumbs" aria-label="Навигационная цепочка">
            <a href={base}>Главная</a><span>/</span><a href={base+'others/'}>Другое</a><span>/</span><span>Hover Simulator</span>
        </nav>
        <section className="intro section-intro">
            <div className="eyebrow">OTHERS / ЭКСПЕРИМЕНТ 02</div>
            <h1>Hover <em>Simulator</em></h1>
            <p>Учебный симулятор обратной связи и настройки PID-регуляторов на условной модели движения.</p>
        </section>
        <section className="catalog-section" aria-labelledby="hover-modes">
            <div className="section-heading"><h2 id="hover-modes">Режимы</h2><span className="section-count">1 доступен</span></div>
            <div className="model-grid">
                <a href={base+'others/vtol/campaign/'} className="model-card model-card-live">
                    <div className="model-preview">
                        <svg className="preview-svg" viewBox="0 0 210 120" role="img" aria-label="Учебный объект в зоне допуска">
                            <path d="M25 12V110M65 12V110M105 12V110M145 12V110M185 12V110M10 20H200M10 50H200M10 80H200" stroke="#344451"/>
                            <rect x="10" y="46" width="190" height="28" fill="#65e5ad" opacity=".08"/>
                            <path d="M10 46H200M10 74H200" stroke="#65e5ad" strokeDasharray="6 4"/>
                            <circle cx="105" cy="48" r="13" fill="none" stroke="#a8beca"/>
                            <rect x="87" y="45" width="36" height="7" rx="2" fill="#a8beca"/>
                            <path d="M105 61V105" stroke="#9bdee5" opacity=".35"/>
                            <path d="M10 105H200" stroke="#728d78" strokeWidth="2"/>
                        </svg>
                    </div>
                    <div className="model-card-content"><span className="card-status ready">Доступен</span><h3>Campaign</h3><p>Последовательное изучение PID-регуляторов на учебных уровнях. Уровни: Hovering и Landing.</p><span className="category-link">Открыть кампанию →</span></div>
                </a>
            </div>
        </section>
        <VtolTheory/>
        <footer className="footer"><span>Radio Lab · Hover Simulator</span><a href={base+'others/'}>← Другое</a></footer>
    </main>;
}
