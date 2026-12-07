export interface ReplaySample {
    readonly clock: { readonly time: number };
}

export const REPLAY_SPEEDS = [0.1, 0.25, 0.5, 1, 2, 5, 10] as const;

/** Воспроизведение записанных отсчётов, без пересчёта модели. */
export class Replay<State extends ReplaySample> {
    private readonly samples: readonly State[];
    private position: number;
    private speed = 1;
    private playing = false;

    constructor(samples: readonly State[]) {
        if (!samples.length || samples.some((s, i) => !Number.isFinite(s.clock.time)
            || (i > 0 && s.clock.time <= samples[i - 1].clock.time))) {
            throw new RangeError('Expected ordered replay samples');
        }
        this.samples = structuredClone(samples);
        this.position = this.firstTime;
    }

    get firstTime(): number { return this.samples[0].clock.time; }
    get lastTime(): number { return this.samples[this.samples.length - 1].clock.time; }
    get time(): number { return this.position; }
    get timeScale(): number { return this.speed; }
    get isPlaying(): boolean { return this.playing; }

    get index(): number {
        let lo = 0, hi = this.samples.length - 1;
        while (lo < hi) {
            const mid = Math.ceil((lo + hi) / 2);
            if (this.samples[mid].clock.time <= this.position) lo = mid;
            else hi = mid - 1;
        }
        return lo;
    }

    getSample(): State { return structuredClone(this.samples[this.index]); }

    seek(time: number): void {
        if (!Number.isFinite(time)) throw new RangeError('Invalid replay time');
        this.position = Math.max(this.firstTime, Math.min(this.lastTime, time));
        if (this.position === this.lastTime) this.playing = false;
    }

    step(delta: number): void {
        if (!Number.isSafeInteger(delta)) throw new RangeError('Invalid replay step');
        this.pause();
        const index = Math.max(0, Math.min(this.samples.length - 1, this.index + delta));
        this.seek(this.samples[index].clock.time);
    }

    play(): void {
        if (this.position === this.lastTime) this.seek(this.firstTime);
        this.playing = this.position < this.lastTime;
    }

    pause(): void { this.playing = false; }

    setTimeScale(value: number): void {
        if (!REPLAY_SPEEDS.some(speed => speed === value)) throw new RangeError('Invalid replay speed');
        this.speed = value;
    }

    advance(seconds: number): void {
        if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('Invalid frame interval');
        if (this.playing) this.seek(this.position + seconds * this.speed);
    }
}
