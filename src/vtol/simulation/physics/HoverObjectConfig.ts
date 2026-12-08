import { DEFAULT_CONTACT_CONFIG } from './ContactModel.ts';
import { DEFAULT_GROUND_FRICTION } from './GroundFriction.ts';

/** Общие параметры условного игрового объекта, независимо от уровня. */
export const HOVER_OBJECT_CONFIG = Object.freeze({
    mass: 1,
    gravity: 10,
    drag: 0.1,
    radius: 0.5,
    groundY: 0,
    effortRatio: 1.5,
    contact: DEFAULT_CONTACT_CONFIG,
    friction: DEFAULT_GROUND_FRICTION, // Игровые коэффициенты, не паспортные данные материала.
    impactLimit: 600, // Игровой порог после измерений упругого контакта.
    destructionEnabled: true,
    crashDelaySeconds: 1, // Пассивный отскок после разрушения.
});
