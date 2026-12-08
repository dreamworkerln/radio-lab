import { useRef, useState } from 'react';
import { clampPlotHeight, MIN_PLOT_HEIGHT, MAX_PLOT_HEIGHT, validFixedRange, type PlotPreference, type YMode } from '../recorder/PlotPreferences.ts';
import type { TelemetrySeries } from '../recorder/Telemetry.ts';

export default function PlotSettingsPanel({ title, preference, series, onChange, onClose }: {
    readonly title: string;
    readonly preference: PlotPreference;
    readonly series: readonly TelemetrySeries[];
    readonly onChange: (patch: Partial<PlotPreference>) => void;
    readonly onClose: () => void;
}) {
    const modeRef = useRef<HTMLSelectElement>(null);
    const minRef = useRef<HTMLInputElement>(null);
    const maxRef = useRef<HTMLInputElement>(null);
    const [mode, setMode] = useState<YMode>(preference.mode);
    const [error, setError] = useState(false);

    // Читаем оба фактических значения полей одновременно, независимо от порядка
    // input/change/blur/submit. Неполное или неверное число не меняет диапазон.
    function applyRange(showError: boolean): boolean {
        const selected = modeRef.current?.value === 'fixed' ? 'fixed' : 'auto';
        if (selected === 'auto') {
            onChange({ mode: selected });
            setError(false);
            return true;
        }
        const low = minRef.current?.valueAsNumber ?? NaN;
        const high = maxRef.current?.valueAsNumber ?? NaN;
        if (!validFixedRange(low, high)) {
            if (showError) setError(true);
            return false;
        }
        onChange({ mode: selected, min: low, max: high });
        setError(false);
        return true;
    }

    return <form className="vtol-plot-overlay" role="dialog" aria-label={'Настройки ' + title} data-plot-settings noValidate
        onSubmit={event => {
            event.preventDefault();
            if (applyRange(true)) onClose();
        }}>
        <label>Масштаб Y <select ref={modeRef} aria-label="Масштаб Y" defaultValue={preference.mode} onChange={event => {
            setMode(event.currentTarget.value as YMode);
            applyRange(true);
        }}><option value="auto">Auto Y</option><option value="fixed">Fixed Y</option></select></label>
        <div className="vtol-y-inputs">
            <label>Y min<input ref={minRef} type="number" step="any" defaultValue={preference.min} disabled={mode === 'auto'}
                onInput={() => applyRange(false)} onBlur={() => applyRange(true)}/></label>
            <label>Y max<input ref={maxRef} type="number" step="any" defaultValue={preference.max} disabled={mode === 'auto'}
                onInput={() => applyRange(false)} onBlur={() => applyRange(true)}/></label>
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
        <button type="submit" className="secondary-button vtol-overlay-ok" onClick={event => {
            event.preventDefault();
            if (applyRange(true)) onClose();
        }}>OK</button>
    </form>;
}
