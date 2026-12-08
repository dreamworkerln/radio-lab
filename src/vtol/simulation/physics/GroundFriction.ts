import { add, dot, scale, tangent, type Vec2 } from '../math/Vec2.ts';

/** Безразмерные коэффициенты кулоновского трения плоской игровой опоры. */
export interface GroundFrictionConfig {
    readonly staticCoefficient: number;
    readonly kineticCoefficient: number;
}
export const DEFAULT_GROUND_FRICTION = Object.freeze({ staticCoefficient: 2.5, kineticCoefficient: 2.0 });

export function validGroundFriction(config: GroundFrictionConfig): boolean {
    return Number.isFinite(config.staticCoefficient) && Number.isFinite(config.kineticCoefficient)
        && config.kineticCoefficient >= 0 && config.staticCoefficient >= config.kineticCoefficient;
}

/** Импульсная форма дискретного трения: сначала свободная касательная скорость,
 * затем ограниченный нормальной реакцией тормозящий импульс. Не перескакивает
 * через ноль при торможении; при нулевой реакции трение отсутствует.
 */
export function applyGroundFriction(velocity: number, freeVelocity: number, reaction: number,
    mass: number, dt: number, config: GroundFrictionConfig): number {
    if (reaction <= 0 || dt === 0) return freeVelocity;
    const normalImpulsePerMass = reaction * dt / mass;
    if (velocity === 0 && Math.abs(freeVelocity) <= config.staticCoefficient * normalImpulsePerMass) return 0;
    const remaining = Math.max(0, Math.abs(freeVelocity) - config.kineticCoefficient * normalImpulsePerMass);
    return remaining === 0 ? 0 : Math.sign(freeVelocity) * remaining;
}

/** Векторный адаптер закона трения. normal — единичная внешняя нормаль.
 * Меняется только касательная проекция скорости; нормальная сохраняется.
 */
export function applyContactFriction(velocity: Vec2, freeVelocity: Vec2, normal: Vec2, reaction: number,
    mass: number, dt: number, config: GroundFrictionConfig): Vec2 {
    if (reaction <= 0 || dt === 0) return freeVelocity;
    const direction = tangent(normal);
    const limited = applyGroundFriction(dot(velocity, direction), dot(freeVelocity, direction), reaction, mass, dt, config);
    return add(scale(direction, limited), scale(normal, dot(freeVelocity, normal)));
}
