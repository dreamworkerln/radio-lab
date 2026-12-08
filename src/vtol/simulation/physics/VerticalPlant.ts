/** Параметры одномерного учебного объекта над плоской опорой. */
export interface VerticalPlantConfig {
    readonly mass: number; // кг
    readonly gravity: number; // м/с²
    readonly drag: number; // кг/м, квадратичное сопротивление
    readonly radius: number; // м
    readonly groundY: number; // м
}

export interface VerticalInitialState {
    readonly centerHeight: number; // м над опорой
    readonly velocity: number; // м/с
}

export interface VerticalPlantState {
    readonly centerY: number; // м, центр кругового хитбокса и центр масс
    readonly velocity: number; // м/с
    readonly supported: boolean;
}

/** Условный объект с одной вертикальной степенью свободы; все силы сведены к центру масс, вращения нет. */
export class VerticalPlant {
    readonly config: Readonly<VerticalPlantConfig>;
    private state: VerticalPlantState;
    private readonly initial: Readonly<VerticalInitialState>;

    constructor(config: VerticalPlantConfig, initial: VerticalInitialState = { centerHeight: config.radius, velocity: 0 }) {
        const { mass, gravity, drag, radius, groundY } = config;
        if (![mass, gravity, drag, radius, groundY].every(Number.isFinite)
            || mass <= 0 || gravity < 0 || drag < 0 || radius <= 0
            || !Number.isFinite(groundY + radius)) {
            throw new RangeError('Invalid vertical plant configuration');
        }
        this.config = Object.freeze({ ...config });
        if (!Number.isFinite(initial.centerHeight) || initial.centerHeight < radius || !Number.isFinite(groundY + initial.centerHeight)
            || !Number.isFinite(initial.velocity) || (initial.centerHeight === radius && initial.velocity < 0)) {
            throw new RangeError('Invalid initial state');
        }
        this.initial = Object.freeze({ ...initial });
        this.state = this.initialState();
    }

    private initialState(): VerticalPlantState {
        return {
            centerY: this.config.groundY + this.initial.centerHeight,
            velocity: this.initial.velocity,
            supported: this.initial.centerHeight === this.config.radius && this.initial.velocity === 0,
        };
    }

    getState(): VerticalPlantState {
        return { ...this.state };
    }

    /** dt — с; force — внешняя учебная сила, Н, положительная вверх. */
    update(dt: number, force: number): void {
        if (!Number.isFinite(dt) || dt < 0 || !Number.isFinite(force)) {
            throw new RangeError('Invalid vertical plant input');
        }
        if (dt === 0) return;
        const { mass, gravity, drag, radius, groundY } = this.config;
        const v = this.state.velocity;
        const a = (force - mass * gravity - drag * v * Math.abs(v)) / mass;
        const velocity = v + a * dt;
        const centerY = this.state.centerY + velocity * dt;
        if (!Number.isFinite(centerY) || !Number.isFinite(velocity)) {
            throw new RangeError('Non-finite vertical plant state');
        }
        const floor = groundY + radius;
        // Неупругий контакт с плоской учебной опорой, без отскока.
        this.state = centerY <= floor && velocity <= 0
            ? { centerY: floor, velocity: 0, supported: true }
            : { centerY, velocity, supported: false };
    }

    reset(): void {
        this.state = this.initialState();
    }
}
