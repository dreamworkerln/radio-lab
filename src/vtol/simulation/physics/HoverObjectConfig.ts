/** Общие параметры условного игрового объекта, независимо от уровня. */
export const HOVER_OBJECT_CONFIG = Object.freeze({
    mass: 1,
    gravity: 10,
    drag: 0.1,
    radius: 0.5,
    groundY: 0,
    effortRatio: 1.5,
    impactLimit: 1e6, // Временный высокий порог для наблюдения за касаниями.
});
