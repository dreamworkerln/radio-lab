export type YMode = 'auto' | 'fixed';
export interface PlotPreference {
    readonly mode: YMode;
    readonly min: number;
    readonly max: number;
    readonly height: number;
    readonly collapsed: boolean;
    readonly visible: readonly boolean[];
}
export type PlotPreferences = Readonly<Record<string, PlotPreference>>;
export const MIN_PLOT_HEIGHT = 140;
export const MAX_PLOT_HEIGHT = 600;
export const DEFAULT_PLOT_HEIGHT = 300;

export function clampPlotHeight(value: number): number {
    return Math.max(MIN_PLOT_HEIGHT, Math.min(MAX_PLOT_HEIGHT, Math.round(value)));
}

export function validFixedRange(min: number, max: number): boolean {
    return Number.isFinite(min) && Number.isFinite(max) && Math.abs(min) <= 1e12 && Math.abs(max) <= 1e12 && min < max;
}

export function normalizePlotPreferences(value: unknown, descriptors: readonly { readonly id: string; readonly series: readonly unknown[] }[]): PlotPreferences {
    const source = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
    const result: Record<string, PlotPreference> = {};
    for (const descriptor of descriptors) {
        const raw = source[descriptor.id];
        const stored = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
        const min = typeof stored.min === 'number' ? stored.min : -1;
        const max = typeof stored.max === 'number' ? stored.max : 1;
        const valid = validFixedRange(min, max);
        const visibility = Array.isArray(stored.visible) ? stored.visible : [];
        result[descriptor.id] = {
            mode: stored.mode === 'fixed' ? 'fixed' : 'auto',
            min: valid ? min : -1,
            max: valid ? max : 1,
            height: typeof stored.height === 'number' && Number.isFinite(stored.height) ? clampPlotHeight(stored.height) : DEFAULT_PLOT_HEIGHT,
            collapsed: stored.collapsed === true,
            visible: descriptor.series.map((_, index) => visibility[index] !== false),
        };
    }
    return result;
}

/** Старый стандарт 190 px заменяется новым; остальные индивидуальные размеры сохраняются. */
export function migrateLegacyPlotPreferences(value: unknown): unknown {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    return Object.fromEntries(Object.entries(value).map(([id, pref]) => [
        id, pref && typeof pref === 'object' && !Array.isArray(pref) && pref.height === 190
            ? { ...pref, height: DEFAULT_PLOT_HEIGHT } : pref,
    ]));
}
