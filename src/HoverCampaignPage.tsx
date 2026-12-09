import SiteHeader from './components/SiteHeader';
import { useState } from 'react';
import { CAMPAIGN_LEVELS } from './vtol/levels/Campaign';
import { loadCampaignProgress, resetCampaignProgress } from './vtol/levels/CampaignProgress';
import { MEDAL_LABELS } from './vtol/levels/Medals';
import './vtol/ui/campaign.css';

const base = import.meta.env.BASE_URL;
export default function HoverCampaignPage() {
    const [progress, setProgress] = useState(loadCampaignProgress);
    const [message, setMessage] = useState('');
    const completed = CAMPAIGN_LEVELS.filter(level => progress[level.id]).length;
    function resetProgress() {
        if (!window.confirm('Сбросить весь прогресс кампании Hover Simulator?')) return;
        if (resetCampaignProgress()) { setProgress({}); setMessage('Прогресс сброшен.'); }
        else setMessage('Не удалось сбросить прогресс.');
    }
    return <main className="page">
        <SiteHeader active="others"/>
        <nav className="breadcrumbs" aria-label="Навигационная цепочка"><a href={base}>Главная</a><span>/</span><a href={base+'others/'}>Другое</a><span>/</span><a href={base+'others/vtol/'}>Hover Simulator</a><span>/</span><span>Campaign</span></nav>
        <section className="intro section-intro"><div className="eyebrow">HOVER SIMULATOR / CAMPAIGN</div><h1>Campaign</h1><p>Учебные задания по настройке регуляторов и наблюдению переходных процессов.</p></section>
        <section className="catalog-section" aria-labelledby="hover-levels">
            <div className="section-heading"><h2 id="hover-levels">Уровни</h2><span className="section-count">Пройдено: {completed} / {CAMPAIGN_LEVELS.length}</span></div>
            <div className="model-grid">
                {CAMPAIGN_LEVELS.map(level => {
                    const result = progress[level.id];
                    return <a key={level.id} href={base+'others/vtol/campaign/'+level.route} className="model-card model-card-live" data-level-id={level.id}>
                    <div className="model-preview">
                        <svg className="preview-svg" viewBox="0 0 210 120" role="img" aria-label={level.title + ': ' + level.subtitle}>
                            {level.objective.kind === 'hold-position' && <rect width="210" height="120" fill="#192531"/>}
                            <path d="M20 105H195M20 15V105" stroke="#45617d"/>
                            {level.environment.terrain ? <g><path d="M20 53H128V105H156V53H195V110H20Z" fill="#465b50"/><path d="M20 53H128V105H156V53H195" stroke="#728d78" fill="none"/><path d="M37 21C75 21 142 30 142 52V96" stroke="#63a0ff" fill="none" strokeWidth="2"/><circle cx="37" cy="21" r="4" fill="#63a0ff"/><path d="M133 105H151" stroke="#65e5ad" strokeWidth="3"/><rect x="135" y="96" width="14" height="3" fill="#65e5ad"/></g> : level.objective.kind === 'hold-circle' ? <g><circle cx="158" cy="31" r="13" fill="#65e5ad" fillOpacity=".12" stroke="#65e5ad" strokeDasharray="5 4"/><path d="M25 101C57 98 72 44 112 31S142 26 158 31" stroke="#63a0ff" fill="none" strokeWidth="2"/></g> : level.objective.kind === 'hold-position' ? <g>
                                <rect x="145" y="96" width="30" height="9" fill="#65e5ad" opacity=".18"/>
                                <rect x="145" y="96" width="30" height="9" fill="none" stroke="#65e5ad" strokeDasharray="5 4"/>
                                <path d="M35 28C52 28 65 35 82 48S116 76 145 96" stroke="#63a0ff" fill="none" strokeWidth="2"/>
                                <circle cx="35" cy="28" r="4" fill="#63a0ff"/>
                            </g> : <g transform={level.approach === 'lower' ? 'translate(0 120) scale(1 -1)' : undefined}>
                                <rect x="20" y="33" width="175" height="18" fill="#65e5ad" opacity=".12"/>
                                <path d="M20 33H195M20 51H195" stroke="#65e5ad" strokeDasharray="5 4"/>
                                <path d="M20 100C48 100 48 25 86 31S124 45 150 42H195" stroke="#63a0ff" fill="none" strokeWidth="2"/>
                            </g>}
                        </svg>
                    </div>
                    <div className="model-card-content"><div className="campaign-level-status"><span className="card-status ready">LEVEL {String(level.number).padStart(2,'0')}</span><span className="campaign-result" data-medal={result?.medal ?? 'none'}>{result ? 'Пройден · ' + MEDAL_LABELS[result.medal] : 'Не пройден'}</span></div><h3>{level.title}</h3><p>{level.description}</p>{result && <p className="campaign-best-time">Лучшее время: <strong>{result.bestTime.toFixed(2).replace('.', ',')} с</strong></p>}<span className="category-link">Открыть уровень →</span></div>
                </a>;
                })}
            </div>
            <div className="campaign-progress-controls"><span role="status">{message}</span><button className="secondary-button campaign-reset" type="button" disabled={completed === 0} onClick={resetProgress}>Сбросить прогресс</button></div>
        </section>
        <footer className="footer"><span>Radio Lab · Campaign</span><a href={base+'others/vtol/'}>← Hover Simulator</a></footer>
    </main>;
}
