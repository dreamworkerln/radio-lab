import { ContactModel, DEFAULT_CONTACT_CONFIG, type ContactConfig } from './ContactModel.ts';
import { magnitude, scale, type Vec2 } from '../math/Vec2.ts';
import { applyGroundFriction, validGroundFriction, type GroundFrictionConfig } from './GroundFriction.ts';

export interface PlanarPlantConfig {
    readonly mass: number; // кг
    readonly gravity: number; // м/с²
    readonly drag: number; // кг/м
    readonly radius: number; // м
    readonly groundY: number; // м
    readonly contact?: ContactConfig;
    /** Отсутствие конфигурации означает поверхность без трения. */
    readonly friction?: GroundFrictionConfig;
}
export interface PlanarInitialState {
    readonly centerX: number; // м, мировая координата
    readonly centerHeight: number; // м над опорой
    readonly velocity: Vec2; // м/с
}
export interface PlanarPlantState {
    readonly position: Vec2; // м, центр массы и хитбокса
    readonly velocity: Vec2; // м/с
    readonly supported: boolean;
}

/** Изотропное квадратичное сопротивление, Н; без нормализации при нулевой скорости. */
export function quadraticDrag(velocity: Vec2, coefficient: number): Vec2 {
    return scale(velocity, -coefficient * magnitude(velocity));
}

/** Поступательное движение игрового объекта над плоской опорой, без вращения, с необязательным касательным трением. */
export class PlanarPlant {
    readonly config: Readonly<PlanarPlantConfig>;
    private readonly initial: Readonly<PlanarInitialState>;
    private readonly contact: ContactModel;
    private state: PlanarPlantState;
    private readonly horizontalEnabled: boolean;

    constructor(config: PlanarPlantConfig, initial: PlanarInitialState, horizontalEnabled = true) {
        const { mass, gravity, drag, radius, groundY } = config;
        if (![mass, gravity, drag, radius, groundY].every(Number.isFinite)
            || mass <= 0 || gravity < 0 || drag < 0 || radius <= 0 || !Number.isFinite(groundY + radius)) {
            throw new RangeError('Invalid planar plant configuration');
        }
        if (![initial.centerX, initial.centerHeight, initial.velocity.x, initial.velocity.y, groundY + initial.centerHeight].every(Number.isFinite)
            || initial.centerHeight < radius || (initial.centerHeight === radius && initial.velocity.y < 0)) {
            throw new RangeError('Invalid initial state');
        }
        if (!horizontalEnabled && initial.velocity.x !== 0) throw new RangeError('Horizontal axis is disabled');
        this.horizontalEnabled = horizontalEnabled;
        this.contact = new ContactModel(config.contact ?? DEFAULT_CONTACT_CONFIG);
        if (config.friction && !validGroundFriction(config.friction)) throw new RangeError('Invalid ground friction');
        this.config = Object.freeze({ ...config, contact: this.contact.config,
            ...(config.friction ? { friction: Object.freeze({ ...config.friction }) } : {}) });
        this.initial = Object.freeze({ ...initial, velocity: Object.freeze({ ...initial.velocity }) });
        this.state = this.initialState();
    }

    private initialState(): PlanarPlantState {
        return { position: { x: this.initial.centerX, y: this.config.groundY + this.initial.centerHeight },
            velocity: { ...this.initial.velocity }, supported: this.initial.centerHeight === this.config.radius };
    }
    getState(): PlanarPlantState {
        return { position: { ...this.state.position }, velocity: { ...this.state.velocity }, supported: this.state.supported };
    }

    /** dt — с; force — внешнее усилие, Н. Ограничения движителей находятся вне физики. */
    update(dt: number, force: Vec2): void {
        if (![dt, force.x, force.y].every(Number.isFinite) || dt < 0) throw new RangeError('Invalid planar plant input');
        if (!this.horizontalEnabled && force.x !== 0) throw new RangeError('Horizontal axis is disabled');
        if (dt === 0) return;
        const { mass, gravity, drag, radius, groundY, friction } = this.config;
        const { position, velocity: v } = this.state;
        const resistance = this.horizontalEnabled ? quadraticDrag(v, drag) : { x: 0, y: -drag * v.y * Math.abs(v.y) };
        const reaction = this.contact.reaction(position.y - groundY - radius, v.y);
        const a = { x: this.horizontalEnabled ? (force.x + resistance.x) / mass : 0,
            y: (force.y - mass * gravity + resistance.y + reaction) / mass };
        // Полунеявный Euler: сначала скорость, затем координаты.
        const freeX = this.horizontalEnabled ? v.x + a.x * dt : 0;
        const velocity = { x: this.horizontalEnabled && friction ? applyGroundFriction(v.x, freeX, reaction, mass, dt, friction) : freeX,
            y: v.y + a.y * dt };
        const next = { x: this.horizontalEnabled ? position.x + velocity.x * dt : position.x, y: position.y + velocity.y * dt };
        if (![velocity.x, velocity.y, next.x, next.y].every(Number.isFinite)) throw new RangeError('Non-finite planar plant state');
        this.state = { position: next, velocity, supported: next.y - groundY - radius <= 0 };
    }
    reset(): void { this.state = this.initialState(); }
}
