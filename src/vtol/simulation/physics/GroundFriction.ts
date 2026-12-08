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
