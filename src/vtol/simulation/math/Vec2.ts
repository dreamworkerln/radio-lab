/** Двумерный вектор в мировых координатах: X вправо, Y вверх. */
export interface Vec2 { readonly x: number; readonly y: number }
export const ZERO_VEC2: Vec2 = Object.freeze({ x: 0, y: 0 });
export function add(a: Vec2, b: Vec2): Vec2 { return { x: a.x + b.x, y: a.y + b.y }; }
export function sub(a: Vec2, b: Vec2): Vec2 { return { x: a.x - b.x, y: a.y - b.y }; }
export function scale(v: Vec2, factor: number): Vec2 { return { x: v.x * factor, y: v.y * factor }; }
/** Деление покомпонентно сохраняет порядок округления прежней модели. */
export function divide(v: Vec2, divisor: number): Vec2 { return { x: v.x / divisor, y: v.y / divisor }; }
export function dot(a: Vec2, b: Vec2): number { return a.x * b.x + a.y * b.y; }
export function magnitude(v: Vec2): number { return Math.hypot(v.x, v.y); }
/** Для нулевого вектора возвращается нулевой вектор. */
export function normalize(v: Vec2): Vec2 {
    const length = magnitude(v);
    return length === 0 ? ZERO_VEC2 : divide(v, length);
}
/** Касательная, повёрнутая на 90° по часовой стрелке. */
export function tangent(normal: Vec2): Vec2 { return { x: normal.y, y: -normal.x }; }
