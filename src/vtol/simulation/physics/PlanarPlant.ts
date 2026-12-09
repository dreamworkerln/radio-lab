import { TerrainGeometry, type TerrainConfig } from './TerrainGeometry.ts';
import { ContactModel, DEFAULT_CONTACT_CONFIG, type ContactConfig } from './ContactModel.ts';
import { add, sub, divide, dot, magnitude, scale, type Vec2 } from '../math/Vec2.ts';
import { applyContactFriction, validGroundFriction, type GroundFrictionConfig } from './GroundFriction.ts';

const GROUND_NORMAL: Vec2 = Object.freeze({ x: 0, y: 1 });

export interface PlanarPlantConfig {
    readonly mass: number; // кг
    readonly gravity: number; // м/с²
    readonly drag: number; // кг/м
    readonly radius: number; // м
    readonly groundY: number; // м
    readonly contact?: ContactConfig;
    readonly terrain?: TerrainConfig;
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
    private readonly terrain: TerrainGeometry | null;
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
        if (config.terrain && !horizontalEnabled) throw new RangeError('Terrain requires two axes');
        this.terrain = config.terrain ? new TerrainGeometry(config.terrain, groundY) : null;
        this.horizontalEnabled = horizontalEnabled;
        this.contact = new ContactModel(config.contact ?? DEFAULT_CONTACT_CONFIG);
        if (config.friction && !validGroundFriction(config.friction)) throw new RangeError('Invalid ground friction');
        this.config = Object.freeze({ ...config, contact: this.contact.config,
            ...(this.terrain ? { terrain: this.terrain.config } : {}),
            ...(config.friction ? { friction: Object.freeze({ ...config.friction }) } : {}) });
        this.initial = Object.freeze({ ...initial, velocity: Object.freeze({ ...initial.velocity }) });
        this.state = this.initialState();
    }

    private initialState(): PlanarPlantState {
        return { position: { x: this.initial.centerX, y: this.config.groundY + this.initial.centerHeight },
            velocity: { ...this.initial.velocity }, supported: this.terrain ? this.terrain.contacts({x:this.initial.centerX,y:this.config.groundY+this.initial.centerHeight},this.config.radius).length>0 : this.initial.centerHeight === this.config.radius };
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
        // Сохраняем точный порядок скалярных операций отключённой оси для 01/02.
        const resistance = this.horizontalEnabled ? quadraticDrag(v, drag) : { x: 0, y: -drag * v.y * Math.abs(v.y) };
        if (this.terrain) {
            const reactions = this.terrain.contacts(position,radius).map(c=>({...c,force:this.contact.reaction(c.gap,dot(v,c.normal))}));
            let total = add(add(force,{x:0,y:-mass*gravity}),resistance);
            for(const c of reactions) total=add(total,scale(c.normal,c.force));
            let velocity=add(v,scale(divide(total,mass),dt));
            if(friction) for(const c of reactions) velocity=applyContactFriction(v,velocity,c.normal,c.force,mass,dt,friction);
            const next=add(position,scale(velocity,dt));
            if(![velocity.x,velocity.y,next.x,next.y].every(Number.isFinite))throw new RangeError('Non-finite planar plant state');
            this.state={position:next,velocity,supported:this.terrain.contacts(next,radius).length>0};
            return;
        }
        const groundOrigin = { x: 0, y: groundY };
        const gap = dot(sub(position, groundOrigin), GROUND_NORMAL) - radius;
        const reaction = this.contact.reaction(gap, dot(v, GROUND_NORMAL));
        const gravityForce = { x: 0, y: -mass * gravity };
        const normalForce = scale(GROUND_NORMAL, reaction);
        // F = тяга + тяжесть + сопротивление + нормальная реакция.
        const totalForce = add(add(add(force, gravityForce), resistance), normalForce);
        const acceleration = divide(totalForce, mass);
        // Полунеявный Euler: свободная скорость, касательный импульс, координаты.
        const freeVelocity = add(v, scale(acceleration, dt));
        const velocity = this.horizontalEnabled && friction
            ? applyContactFriction(v, freeVelocity, GROUND_NORMAL, reaction, mass, dt, friction)
            : freeVelocity;
        const next = add(position, scale(velocity, dt));
        if (![velocity.x, velocity.y, next.x, next.y].every(Number.isFinite)) throw new RangeError('Non-finite planar plant state');
        this.state = { position: next, velocity, supported: dot(sub(next, groundOrigin), GROUND_NORMAL) - radius <= 0 };
    }
    reset(): void { this.state = this.initialState(); }
}
