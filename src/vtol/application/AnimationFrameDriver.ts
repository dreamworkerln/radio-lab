export interface FrameScheduler {
    request(callback: (timestampMs: number) => void): number;
    cancel(id: number): void;
}

/** Браузерный адаптер. Математическое ядро не импортирует этот класс. */
export class AnimationFrameDriver {
    private active = false;
    private pending: number | null = null;
    private previousMs: number | null = null;
    private generation = 0;
    private readonly frame: (elapsedSeconds: number) => void;
    private readonly scheduler: FrameScheduler;

    constructor(
        frame: (elapsedSeconds: number) => void,
        scheduler: FrameScheduler = {
            request: callback => requestAnimationFrame(callback),
            cancel: id => cancelAnimationFrame(id),
        },
    ) {
        this.frame = frame;
        this.scheduler = scheduler;
    }

    private schedule(generation: number): void {
        this.pending = this.scheduler.request(timestampMs => {
            if (!this.active || generation !== this.generation) return;
            this.pending = null;
            const elapsed = this.previousMs === null ? 0 : Math.max(0, timestampMs - this.previousMs) / 1000;
            this.previousMs = timestampMs;
            try {
                this.frame(elapsed);
            } catch (error) {
                this.stop();
                throw error;
            }
            if (this.active && generation === this.generation) this.schedule(generation);
        });
    }

    start(): void {
        if (this.active) return;
        this.active = true;
        this.previousMs = null;
        this.schedule(++this.generation);
    }

    stop(): void {
        this.active = false;
        this.generation++;
        if (this.pending !== null) this.scheduler.cancel(this.pending);
        this.pending = null;
        this.previousMs = null;
    }
}
