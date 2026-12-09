import { add, sub, dot, scale, magnitude, normalize, type Vec2 } from '../math/Vec2.ts';

/** Ломаная слева направо, Y относительно groundY. Крайние горизонтальные лучи бесконечны. */
export interface TerrainConfig { readonly points: readonly Vec2[] }
export interface SurfaceContact { readonly normal: Vec2; readonly gap: number }
interface Face { readonly origin: Vec2; readonly direction: Vec2; readonly normal: Vec2; readonly min: number; readonly max: number }

export function validTerrain(value: unknown): value is TerrainConfig {
    if (!value || typeof value !== 'object') return false;
    const points = (value as TerrainConfig).points;
    return Array.isArray(points) && points.length >= 2 && points.length <= 256
        && points.every((p, i) => p && Number.isFinite(p.x) && Number.isFinite(p.y)
            && (i === 0 || (p.x >= points[i-1].x && (p.x !== points[i-1].x || p.y !== points[i-1].y))))
        && points[0].x < points[points.length-1].x
        && points.every((p,i) => i < 2 || p.x !== points[i-1].x || p.x !== points[i-2].x);
}

export class TerrainGeometry {
    readonly config: TerrainConfig;
    readonly points: readonly Vec2[];
    private readonly faces: readonly Face[];
    constructor(config: TerrainConfig, groundY: number) {
        if (!validTerrain(config) || !Number.isFinite(groundY)) throw new RangeError('Invalid terrain');
        this.config = Object.freeze({ points: Object.freeze(config.points.map(p => Object.freeze({ x:p.x, y:p.y }))) });
        this.points = Object.freeze(this.config.points.map(p => Object.freeze({ x:p.x, y:p.y+groundY })));
        const first=this.points[0], last=this.points[this.points.length-1];
        const faces: Face[] = [{origin:first,direction:{x:1,y:0},normal:{x:0,y:1},min:-Infinity,max:0}];
        for(let i=1;i<this.points.length;i++){
            const origin=this.points[i-1], delta=sub(this.points[i],origin), length=magnitude(delta), direction=normalize(delta);
            faces.push({origin,direction,normal:{x:-direction.y,y:direction.x},min:0,max:length});
        }
        faces.push({origin:last,direction:{x:1,y:0},normal:{x:0,y:1},min:0,max:Infinity});
        this.faces=Object.freeze(faces);
    }

    /** Верхняя граница твёрдой области на вертикали X; у вертикальной стенки — верхний край. */
    surfaceY(x: number): number {
        const first=this.points[0], last=this.points[this.points.length-1];
        if(x<first.x)return first.y;
        if(x>last.x)return last.y;
        let y=-Infinity;
        for(let i=1;i<this.points.length;i++){
            const a=this.points[i-1],b=this.points[i];
            if(x<a.x||x>b.x)continue;
            y=Math.max(y,a.x===b.x?Math.max(a.y,b.y):a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x));
        }
        return y;
    }
    clearance(position:Vec2,radius:number):number { return position.y-this.surfaceY(position.x)-radius; }

    /** Ближайшие грани и выпуклые вершины окружности; у вогнутого угла
     * могут одновременно действовать две независимые нормали. */
    contacts(position:Vec2,radius:number):readonly SurfaceContact[] {
        const inside=position.y<this.surfaceY(position.x);
        const result:SurfaceContact[]=[];
        let nearestDistance=Infinity, nearest:SurfaceContact|null=null;
        for(const face of this.faces){
            const relative=sub(position,face.origin), t=dot(relative,face.direction);
            const closest=add(face.origin,scale(face.direction,Math.max(face.min,Math.min(face.max,t))));
            const delta=sub(position,closest), distance=magnitude(delta);
            if(distance<nearestDistance){
                nearestDistance=distance;
                nearest={normal:face.normal,gap:-distance-radius};
            }
            const signed=dot(relative,face.normal);
            if(!inside&&t>=face.min&&t<=face.max&&signed>=0&&signed<=radius)
                result.push({normal:face.normal,gap:signed-radius});
        }
        if(inside) return nearest?[nearest]:[];
        for(let i=0;i<this.points.length;i++){
            const before=this.faces[i],after=this.faces[i+1],delta=sub(position,this.points[i]);
            const turn=before.direction.x*after.direction.y-before.direction.y*after.direction.x;
            if(turn>=0||dot(delta,before.direction)<=0||dot(delta,after.direction)>=0)continue;
            const distance=magnitude(delta);
            if(distance<=radius&&distance>0)result.push({normal:normalize(delta),gap:distance-radius});
        }
        return result.filter((c,i)=>!result.slice(0,i).some(p=>p.normal.x===c.normal.x&&p.normal.y===c.normal.y&&p.gap===c.gap));
    }
}
