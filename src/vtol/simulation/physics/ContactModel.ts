/** Односторонняя упруго-вязкая реакция учебной игровой поверхности.
 * Геометрия передаёт знаковый зазор и скорость вдоль внешней нормали.
 * Модель не зависит от вертикальной или горизонтальной ориентации поверхности.
 */
export interface ContactConfig {
    readonly stiffness: number; // Н/м
    readonly damping: number; // Н·с/м
}
export const DEFAULT_CONTACT_CONFIG: Readonly<ContactConfig> = Object.freeze({ stiffness: 2000, damping: 60 });

export class ContactModel {
    readonly config: Readonly<ContactConfig>;
    constructor(config: ContactConfig) {
        const { stiffness, damping } = config;
        if (!Number.isFinite(stiffness) || stiffness <= 0 || !Number.isFinite(damping) || damping < 0) {
            throw new RangeError('Invalid contact configuration');
        }
        this.config = Object.freeze({ stiffness, damping });
    }

    /** Положительный зазор — вне контакта, отрицательный — деформация.
     * Положительная нормальная скорость направлена от поверхности.
     * Возвращается модуль силы по внешней нормали, Н; притяжения нет.
     */
    reaction(gap: number, normalVelocity: number): number {
        if (!Number.isFinite(gap) || !Number.isFinite(normalVelocity)) throw new RangeError('Invalid contact geometry');
        if (gap > 0) return 0;
        const force = Math.max(0, -this.config.stiffness * gap - this.config.damping * normalVelocity);
        if (!Number.isFinite(force)) throw new RangeError('Non-finite contact reaction');
        return force;
    }
}
