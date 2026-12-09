import { TerrainGeometry, type TerrainConfig, type SurfaceContact } from '../simulation/physics/TerrainGeometry.ts';
import { Camera, type Point2 } from './Camera.ts';
import { containsTarget, type HoldBand } from '../levels/LevelConfig.ts';

export interface SceneGeometry {
    readonly groundY: number;
    readonly terrain?: TerrainConfig;
    readonly radius: number;
}

export interface RenderState {
    readonly plant: { readonly centerY: number; readonly supported: boolean };
    readonly distances: readonly [number] | null;
    readonly horizontal?: { readonly centerX: number };
}

export interface DisplayConfig {
    readonly grid: boolean;
    readonly hitbox: boolean;
    readonly rays: boolean;
    readonly points: boolean;
    readonly rayOpacity: number;
}

const GROUND = '#728d78';
const SENSOR = '#9bdee5';

/** Отображение плоского учебного стенда; не изменяет состояние модели. */
export class SceneRenderer {
    private width = 1;
    private height = 1;
    private initialized = false;
    private labelFontSize = 15;
    private display: Readonly<DisplayConfig>;
    private geometry: Readonly<SceneGeometry>;
    private terrain: TerrainGeometry | null;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly camera: Camera;

    constructor(ctx: CanvasRenderingContext2D, camera: Camera, geometry: SceneGeometry,
        display: DisplayConfig = { grid: true, hitbox: true, rays: true, points: true, rayOpacity: 0.15 }) {
        if (!Number.isFinite(geometry.groundY) || !Number.isFinite(geometry.radius) || geometry.radius <= 0) {
            throw new RangeError('Invalid scene geometry');
        }
        this.ctx = ctx;
        this.camera = camera;
        this.geometry = Object.freeze({ ...geometry });
        this.terrain = geometry.terrain ? new TerrainGeometry(geometry.terrain,geometry.groundY) : null;
        this.display = Object.freeze({ ...display });
        this.setDisplay(display);
    }

    /** Размер подписей передаётся из общего стиля, в CSS-пикселях. */
    setLabelFontSize(size: number): void {
        if (Number.isFinite(size) && size > 0) this.labelFontSize = size;
    }

    setGeometry(geometry: SceneGeometry): void {
        if (!Number.isFinite(geometry.groundY) || !Number.isFinite(geometry.radius) || geometry.radius <= 0) throw new RangeError('Invalid scene geometry');
        this.geometry = Object.freeze({ ...geometry });
        this.terrain = geometry.terrain ? new TerrainGeometry(geometry.terrain,geometry.groundY) : null;
        this.reset();
    }

    setDisplay(display: DisplayConfig): void {
        if (!Number.isFinite(display.rayOpacity) || display.rayOpacity < 0 || display.rayOpacity > 1) {
            throw new RangeError('Invalid ray opacity');
        }
        this.display = Object.freeze({ ...display });
    }

    /** Размеры в CSS-пикселях; backing store учитывает плотность экрана. */
    resize(width: number, height: number, pixelRatio = 1): void {
        if (!Number.isFinite(pixelRatio) || pixelRatio <= 0) throw new RangeError('Invalid pixel ratio');
        this.camera.resize(width, height);
        this.width = width;
        this.height = height;
        this.ctx.canvas.width = Math.max(1, Math.round(width * pixelRatio));
        this.ctx.canvas.height = Math.max(1, Math.round(height * pixelRatio));
    }

    reset(): void {
        this.initialized = false;
    }

    render(state: RenderState, frameSeconds: number, band?: HoldBand): void {
        const target = { x: state.horizontal?.centerX ?? 0, y: state.plant.centerY };
        if (!this.initialized) {
            this.camera.reset(target);
            this.initialized = true;
        }
        this.camera.follow(target, frameSeconds);
        const ctx = this.ctx;
        ctx.save();
        try {
            ctx.setTransform(ctx.canvas.width / this.width, 0, 0, ctx.canvas.height / this.height, 0, 0);
            ctx.fillStyle = '#192531';
            ctx.fillRect(0, 0, this.width, this.height);
            if (this.display.grid) this.drawGrid();
            this.drawGround();
            if (band) { if (band.circle) this.drawHoldCircle(band.circle); else if (band.horizontal) this.drawHoldZone(band); else this.drawHoldBand(band); }
            const center = this.camera.worldToScreen(target);
            const radius = this.geometry.radius * this.camera.config.pixelsPerMeter;
            this.drawSensor(center, state.distances, radius, target.x);
            const inBand = band !== undefined && containsTarget(band, state.plant.centerY - this.geometry.groundY, state.horizontal?.centerX);
            this.drawObject(center, radius, state.plant.supported, inBand, this.terrain?.contacts(target,this.geometry.radius));
        } finally {
            ctx.restore();
        }
    }

    private line(a: Point2, b: Point2): void {
        const ctx = this.ctx;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
    }

    /** Линии отмечают допустимую высоту центра над плоской опорой; не физические стены. */
    private drawHoldBand(band: HoldBand): void {
        const ctx = this.ctx;
        const upper = this.camera.worldToScreen({ x: 0, y: this.geometry.groundY + band.max }).y;
        const lower = this.camera.worldToScreen({ x: 0, y: this.geometry.groundY + band.min }).y;
        const top = Math.max(0, upper), bottom = Math.min(this.height, lower);
        ctx.save();
        try {
            if (bottom > top) {
                ctx.fillStyle = 'rgba(101,229,173,0.055)';
                ctx.fillRect(0, top, this.width, bottom - top);
            }
            ctx.strokeStyle = '#65e5ad';
            ctx.fillStyle = '#65e5ad';
            ctx.lineWidth = 1.5;
            ctx.font = `${this.labelFontSize}px monospace`;
            ctx.textAlign = 'right';
            for (const [height, y] of [[band.max, upper], [band.min, lower]]) {
                if (y < 0 || y > this.height) continue;
                ctx.setLineDash([8, 5]);
                this.line({ x: 0, y }, { x: this.width, y });
                ctx.setLineDash([]);
                ctx.fillText(Number(height.toFixed(3)) + ' м', this.width - 10, Math.max(this.labelFontSize + 2, Math.min(this.height - 4, y - 5)));
            }
        } finally { ctx.restore(); }
    }

    /** Круг допустимого положения центра; не физическая граница. */
    private drawHoldCircle(circle: NonNullable<HoldBand['circle']>): void {
        const center = this.camera.worldToScreen({ x: circle.center.x, y: this.geometry.groundY + circle.center.y });
        const radius = circle.radius * this.camera.config.pixelsPerMeter;
        const ctx = this.ctx;
        ctx.save();
        try {
            ctx.beginPath();
            ctx.arc(center.x, center.y, radius, 0, 2 * Math.PI);
            ctx.fillStyle = 'rgba(101,229,173,0.12)';
            ctx.fill();
            ctx.strokeStyle = '#65e5ad';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([6, 4]);
            ctx.stroke();
        } finally { ctx.restore(); }
    }

    /** Прямоугольник допустимого положения центра, не геометрия контакта. */
    private drawHoldZone(band: HoldBand): void {
        if (!band.horizontal) return;
        const upper = this.camera.worldToScreen({ x: band.horizontal.min, y: this.geometry.groundY + band.max });
        const lower = this.camera.worldToScreen({ x: band.horizontal.max, y: this.geometry.groundY + band.min });
        const ground = this.camera.worldToScreen({ x: 0, y: this.terrain?.surfaceY((band.horizontal.min+band.horizontal.max)/2) ?? this.geometry.groundY }).y;
        const ctx = this.ctx;
        ctx.save();
        try {
            ctx.fillStyle = 'rgba(101,229,173,0.18)';
            ctx.fillRect(upper.x, upper.y, lower.x - upper.x, lower.y - upper.y);
            ctx.strokeStyle = '#65e5ad';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([6, 4]);
            this.line(upper, { x: lower.x, y: upper.y });
            this.line({ x: lower.x, y: upper.y }, lower);
            this.line(lower, { x: upper.x, y: lower.y });
            this.line({ x: upper.x, y: lower.y }, upper);
            ctx.setLineDash([]);
            ctx.lineWidth = 3;
            this.line({ x: upper.x, y: ground }, { x: lower.x, y: ground });
        } finally { ctx.restore(); }
    }

    private drawGrid(): void {
        const ctx = this.ctx;
        const scale = this.camera.config.pixelsPerMeter;
        const step = Math.pow(10, Math.ceil(Math.log10(35 / scale)));
        const left = this.camera.screenToWorld({ x: 0, y: this.height });
        const right = this.camera.screenToWorld({ x: this.width, y: 0 });
        ctx.strokeStyle = '#344451';
        ctx.lineWidth = 1;
        for (let x = Math.ceil(left.x / step); x <= Math.floor(right.x / step); x++) {
            const px = this.camera.worldToScreen({ x: x * step, y: 0 }).x;
            this.line({ x: px, y: 0 }, { x: px, y: this.height });
        }
        for (let y = Math.ceil(left.y / step); y <= Math.floor(right.y / step); y++) {
            const py = this.camera.worldToScreen({ x: 0, y: y * step }).y;
            this.line({ x: 0, y: py }, { x: this.width, y: py });
        }
        ctx.fillStyle = '#afc2d0';
        ctx.font = `${this.labelFontSize}px monospace`;
        ctx.fillText(`${Number(step.toPrecision(4))} м / дел.`, 12, this.labelFontSize + 8);
    }

    private drawGround(): void {
        if(this.terrain){
            const ctx=this.ctx, points=this.terrain.points.map(p=>this.camera.worldToScreen(p));
            const first=points[0],last=points[points.length-1];
            const left={x:Math.min(0,first.x),y:first.y},right={x:Math.max(this.width,last.x),y:last.y};
            const outline=[left,...points,right],bottom=Math.max(this.height,...outline.map(p=>p.y));
            ctx.fillStyle='#465b50';
            ctx.beginPath();ctx.moveTo(left.x,left.y);
            for(const p of outline.slice(1))ctx.lineTo(p.x,p.y);
            ctx.lineTo(right.x,bottom);ctx.lineTo(left.x,bottom);ctx.lineTo(left.x,left.y);ctx.fill();
            ctx.strokeStyle=GROUND;ctx.lineWidth=2;
            ctx.beginPath();ctx.moveTo(left.x,left.y);
            for(const p of outline.slice(1))ctx.lineTo(p.x,p.y);
            ctx.stroke();
            return;
        }
        const y = this.camera.worldToScreen({ x: 0, y: this.geometry.groundY }).y;
        const ctx = this.ctx;
        ctx.fillStyle = '#465b50';
        const top = Math.max(0, Math.min(this.height, y));
        ctx.fillRect(0, top, this.width, this.height - top);
        ctx.strokeStyle = GROUND;
        ctx.lineWidth = 2;
        if (y >= 0 && y <= this.height) this.line({ x: 0, y }, { x: this.width, y });
    }

    private drawSensor(center: Point2, distances: RenderState['distances'], radius: number, x: number): void {
        if (distances === null || !Number.isFinite(distances[0]) || distances[0] < 0) return;
        const ctx = this.ctx;
        const groundY = this.camera.worldToScreen({ x, y: this.terrain?.surfaceY(x) ?? this.geometry.groundY }).y;
        const origin = { x: center.x, y: center.y + radius };
        const end = { x: origin.x, y: Math.min(groundY, origin.y + distances[0] * this.camera.config.pixelsPerMeter) };
        if (end.y < origin.y) return;
        if (this.display.rays) {
            ctx.save();
            ctx.globalAlpha = this.display.rayOpacity;
            ctx.strokeStyle = SENSOR;
            ctx.lineWidth = 1;
            this.line(origin, end);
            ctx.restore();
        }
        if (this.display.points) {
            ctx.fillStyle = SENSOR;
            ctx.beginPath();
            ctx.arc(end.x, end.y, 3, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    private drawObject(center: Point2, radius: number, supported: boolean, inBand: boolean, contacts?: readonly SurfaceContact[]): void {
        const ctx = this.ctx;
        // Временная векторная пиктограмма, не физическая геометрия.
        ctx.fillStyle = '#a8beca';
        ctx.fillRect(center.x - radius * 0.75, center.y - radius * 0.2, radius * 1.5, radius * 0.4);
        ctx.fillStyle = '#65869b';
        ctx.fillRect(center.x - radius * 0.35, center.y - radius * 0.52, radius * 0.7, radius * 0.32);
        ctx.strokeStyle = '#a8beca';
        ctx.lineWidth = 2;
        this.line({ x: center.x - radius * 0.45, y: center.y + radius * 0.2 }, { x: center.x - radius * 0.45, y: center.y + radius * 0.85 });
        this.line({ x: center.x + radius * 0.45, y: center.y + radius * 0.2 }, { x: center.x + radius * 0.45, y: center.y + radius * 0.85 });
        if (!this.display.hitbox) return;
        ctx.strokeStyle = inBand ? '#65e5ad' : '#b7cbd4';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        if (supported) {
            ctx.strokeStyle = GROUND;
            ctx.lineWidth = 3;
            if(contacts){
                for(const contact of contacts){
                    const angle=Math.atan2(contact.normal.y,-contact.normal.x);
                    ctx.beginPath();ctx.arc(center.x,center.y,radius,angle-Math.PI/6,angle+Math.PI/6);ctx.stroke();
                }
            }else{
                ctx.beginPath();
                ctx.arc(center.x, center.y, radius, Math.PI / 3, 2 * Math.PI / 3);
                ctx.stroke();
            }
        }
        ctx.fillStyle = inBand ? '#65e5ad' : '#f2f5f7';
        ctx.beginPath();
        ctx.arc(center.x, center.y, 2, 0, Math.PI * 2);
        ctx.fill();
    }
}
