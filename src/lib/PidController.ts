/** Коэффициенты параллельного учебного PID-регулятора. */
export interface PidGains {
    readonly kp: number;
    readonly ki: number;
    readonly kd: number;
}

/** Состояние регулятора после последнего шага. */
export interface PidState {
    readonly error: number;
    readonly integral: number;
    readonly derivative: number;
    readonly p: number;
    readonly i: number;
    readonly d: number;
    readonly output: number;
}

/** Независимый дискретный PID для учебных моделей с одной величиной ошибки. */
export class PidController {
    private gains: PidGains;
    private state: PidState | null = null;

    constructor(gains: PidGains) {
        this.gains = PidController.validateGains(gains);
    }

    private static validateGains({ kp, ki, kd }: PidGains): PidGains {
        if (![kp, ki, kd].every(v => Number.isFinite(v) && v >= 0)) {
            throw new RangeError('Expected finite non-negative PID gains');
        }
        return Object.freeze({ kp, ki, kd });
    }

    getGains(): PidGains {
        return this.gains;
    }

    setGains(gains: PidGains): void {
        this.gains = PidController.validateGains(gains);
    }

    getState(): PidState | null {
        return this.state;
    }

    /** dt — модельное время, с; error — ошибка учебной модели. */
    update(dt: number, error: number): PidState {
        if (!Number.isFinite(dt) || dt <= 0 || !Number.isFinite(error)) {
            throw new RangeError('Invalid PID input');
        }
        const integral = (this.state?.integral ?? 0) + error * dt;
        const difference = this.state === null ? 0 : error - this.state.error;
        const derivative = difference / dt;
        const p = this.gains.kp * error;
        const i = this.gains.ki * integral;
        const d = this.gains.kd * difference / dt;
        const output = p + i + d;
        if (![integral, derivative, p, i, d, output].every(Number.isFinite)) {
            throw new RangeError('Non-finite PID state');
        }
        this.state = Object.freeze({ error, integral, derivative, p, i, d, output });
        return this.state;
    }

    /** Сбрасывает историю ошибки, сохраняя коэффициенты. */
    reset(): void {
        this.state = null;
    }
}
