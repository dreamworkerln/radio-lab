import SiteHeader from './components/SiteHeader';
import { HOVERING_LEVEL } from './vtol/levels/HoveringLevel';

const base = import.meta.env.BASE_URL;
const level = HOVERING_LEVEL;
export default function HoverCampaignPage() {
    return <main className="page">
        <SiteHeader active="others"/>
        <nav className="breadcrumbs" aria-label="Навигационная цепочка"><a href={base}>Главная</a><span>/</span><a href={base+'others/'}>Другое</a><span>/</span><a href={base+'others/vtol/'}>Hover Simulator</a><span>/</span><span>Campaign</span></nav>
        <section className="intro section-intro"><div className="eyebrow">HOVER SIMULATOR / CAMPAIGN</div><h1>Campaign</h1><p>Учебные задания по настройке регуляторов и наблюдению переходных процессов.</p></section>
        <section className="catalog-section" aria-labelledby="hover-levels">
            <div className="section-heading"><h2 id="hover-levels">Уровни</h2><span className="section-count">1 уровень</span></div>
            <div className="model-grid">
                <a href={base+'others/vtol/campaign/hovering/'} className="model-card model-card-live">
                    <div className="model-preview">
                        <svg className="preview-svg" viewBox="0 0 210 120" role="img" aria-label="Первый уровень: стабилизация высоты">
                            <path d="M20 105H195M20 15V105" stroke="#45617d"/>
                            <rect x="20" y="33" width="175" height="18" fill="#65e5ad" opacity=".12"/>
                            <path d="M20 33H195M20 51H195" stroke="#65e5ad" strokeDasharray="5 4"/>
                            <path d="M20 100C48 100 48 25 86 31S124 45 150 42H195" stroke="#63a0ff" fill="none" strokeWidth="2"/>
                        </svg>
                    </div>
                    <div className="model-card-content"><span className="card-status ready">LEVEL {String(level.number).padStart(2,'0')}</span><h3>{level.title}</h3><p>Вертикальный PID. Удержание высоты центра {level.target} м с допуском ±{level.tolerance} м в течение {level.holdSeconds} с.</p><span className="category-link">Открыть уровень →</span></div>
                </a>
            </div>
        </section>
        <footer className="footer"><span>Radio Lab · Campaign</span><a href={base+'others/vtol/'}>← Hover Simulator</a></footer>
    </main>;
}
