/** Безразмерный управляющий сигнал в процентах. Независим от PID и физической модели. */
export interface ActuationSample {
    readonly rawCommand: number;
    readonly command: number;
    readonly actualForce: number;
    readonly saturated: boolean;
}

function finite(value: number): number {
    if (!Number.isFinite(value)) throw new RangeError('Expected finite signal');
    return value;
}

function positive(value: number): number {
    if (!Number.isFinite(value) || value <= 0) throw new RangeError('Expected positive nominal magnitude');
    return value;
}

/** Линейное масштабирование величины в проценты номинала. Не ограничивает выход. */
export class OutputScaler {
    private readonly nominal: number;
    constructor(nominal: number) { this.nominal = positive(nominal); }
    toPercent(request: number): number { return finite(finite(request) / this.nominal * 100); }
}

/** Ограничитель двунаправленного безразмерного сигнала. */
export class SaturationLimiter {
    limit(raw: number): { readonly command: number; readonly saturated: boolean } {
        const command = Math.max(-100, Math.min(100, finite(raw)));
        return { command, saturated: command !== raw };
    }
}

/** Идеальный симметричный исполнительный механизм абстрактного учебного объекта. */
export class Actuator {
    private readonly maxForce: number;
    constructor(maxForce: number) { this.maxForce = positive(maxForce); }
    output(command: number): number {
        if (!Number.isFinite(command) || Math.abs(command) > 100) throw new RangeError('Command outside [-100, 100]');
        return command / 100 * this.maxForce;
    }
}
