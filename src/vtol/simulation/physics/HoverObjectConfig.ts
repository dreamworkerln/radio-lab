import { DEFAULT_CONTACT_CONFIG } from './ContactModel.ts';

/** Общие параметры условного игрового объекта, независимо от уровня. */
export const HOVER_OBJECT_CONFIG = Object.freeze({
    mass: 1,
    gravity: 10,
    drag: 0.1,
    radius: 0.5,
    groundY: 0,
    effortRatio: 1.5,
    contact: DEFAULT_CONTACT_CONFIG,
    impactLimit: 600, // Прежний игровой порог; не активен при измерениях.
    destructionEnabled: false, // Временно отключено для измерения упругих ударов.
});
