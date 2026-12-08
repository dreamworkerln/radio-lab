/** Двумерный вектор в мировых координатах: X вправо, Y вверх. */
export interface Vec2 { readonly x: number; readonly y: number }
export function magnitude(v: Vec2): number { return Math.hypot(v.x, v.y); }
export function scale(v: Vec2, factor: number): Vec2 { return { x: v.x * factor, y: v.y * factor }; }
