import { useState } from 'react';
import { clampPlotHeight, MIN_PLOT_HEIGHT, MAX_PLOT_HEIGHT, validFixedRange, type PlotPreference, type YMode } from '../recorder/PlotPreferences.ts';
import type { TelemetrySeries } from '../recorder/Telemetry.ts';

export default function PlotSettingsPanel({ title, preference, series, onChange, onClose }: {
    readonly title: string;
    readonly preference: PlotPreference;
    readonly series: readonly TelemetrySeries[];
    readonly onChange: (patch: Partial<PlotPreference>) => void;
    readonly onClose: () => void;
}) {
    const [min, setMin] = useState(String(preference.min));
    const [max, setMax] = useState(String(preference.max));
    const [error, setError] = useState(false);

    function applyRange(): boolean {
        if (preference.mode === 'auto') { setError(false); return true; }
        const low = Number(min), high = Number(max);
        if (!min.trim() || !max.trim() || !validFixedRange(low, high)) {
            setError(true); return false;
        }
        onChange({ min: low, max: high });
        setError(false);
        return true;
    }

    return <form className="vtol-plot-overlay" role="dialog" aria-label={'Настройки ' + title} data-plot-settings
        onSubmit={event => { event.preventDefault(); if (applyRange()) onClose(); }}>
        <label>Масштаб Y <select aria-label="Масштаб Y" value={preference.mode} onChange={event => {
            onChange({ mode: event.target.value as YMode }); setError(false);
        }}><option value="auto">Auto Y</option><option value="fixed">Fixed Y</option></select></label>
        <div className="vtol-y-inputs">
            <label>Y min<input type="number" step="any" value={min} disabled={preference.mode === 'auto'}
                onChange={event => setMin(event.target.value)} onBlur={applyRange}/></label>
            <label>Y max<input type="number" step="any" value={max} disabled={preference.mode === 'auto'}
                onChange={event => setMax(event.target.value)} onBlur={applyRange}/></label>
        </div>
        {error && <span role="alert">Требуется Y min &lt; Y max и конечные значения.</span>}
        <label>Высота, px <input type="number" min={MIN_PLOT_HEIGHT} max={MAX_PLOT_HEIGHT} step={10} value={preference.height}
            onChange={event => { if (Number.isFinite(event.target.valueAsNumber)) onChange({ height: clampPlotHeight(event.target.valueAsNumber) }); }}/></label>
        <div className="vtol-overlay-series">
            {series.map((item, index) => <label key={item.label}>
                <input type="checkbox" checked={preference.visible[index]} onChange={event => {
                    const visible = [...preference.visible]; visible[index] = event.target.checked; onChange({ visible });
                }}/><span>{item.label}</span>
            </label>)}
        </div>
        <button type="submit" className="secondary-button vtol-overlay-ok">OK</button>
    </form>;
}
