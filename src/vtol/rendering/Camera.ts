export interface Point2 {
    readonly x: number;
    readonly y: number;
}

export interface CameraConfig {
    readonly pixelsPerMeter: number;
    readonly deadZonePixels: number;
    readonly followRate: number;
    readonly mode: 'smooth' | 'locked';
}

/** Камера работает только с визуальными координатами и временем кадра. */
export class Camera {
    private center: Point2 = { x: 0, y: 0 };
    private width = 1;
    private height = 1;
    readonly config: Readonly<CameraConfig>;

    constructor(config: CameraConfig) {
        if (!Number.isFinite(config.pixelsPerMeter) || config.pixelsPerMeter <= 0
            || !Number.isFinite(config.deadZonePixels) || config.deadZonePixels < 0
            || !Number.isFinite(config.followRate) || config.followRate <= 0
            || !['smooth', 'locked'].includes(config.mode)) {
            throw new RangeError('Invalid camera configuration');
        }
        this.config = Object.freeze({ ...config });
    }

    resize(width: number, height: number): void {
        if (![width, height].every(v => Number.isFinite(v) && v > 0)) {
            throw new RangeError('Invalid viewport');
        }
        this.width = width;
        this.height = height;
    }

    reset(target: Point2): void {
        if (![target.x, target.y].every(Number.isFinite)) throw new RangeError('Invalid camera target');
        this.center = { ...target };
    }

    follow(target: Point2, frameSeconds: number): void {
        if (![target.x, target.y, frameSeconds].every(Number.isFinite) || frameSeconds < 0) {
            throw new RangeError('Invalid camera input');
        }
        if (this.config.mode === 'locked') {
            this.reset(target);
            return;
        }
        const zone = Math.min(this.config.deadZonePixels, this.height / 2) / this.config.pixelsPerMeter;
        const delta = target.y - this.center.y;
        const excess = Math.sign(delta) * Math.max(0, Math.abs(delta) - zone);
        this.center = { x: target.x, y: this.center.y + excess * -Math.expm1(-this.config.followRate * frameSeconds) };
    }

    worldToScreen(point: Point2): Point2 {
        const scale = this.config.pixelsPerMeter;
        return { x: this.width / 2 + (point.x - this.center.x) * scale,
            y: this.height / 2 - (point.y - this.center.y) * scale };
    }

    screenToWorld(point: Point2): Point2 {
        const scale = this.config.pixelsPerMeter;
        return { x: this.center.x + (point.x - this.width / 2) / scale,
            y: this.center.y - (point.y - this.height / 2) / scale };
    }
}
