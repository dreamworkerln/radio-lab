export interface TimedState {
    readonly clock: { readonly tick: number; readonly time: number };
}

export type EndReason = 'completed' | 'reset' | 'sample-limit' | 'stopped' | 'won' | 'timeout' | 'crashed';
export type EventKind = 'start' | 'pause' | 'resume' | 'settings' | 'crash' | 'finish';

export interface RecordEvent {
    readonly tick: number;
    readonly time: number;
    readonly kind: EventKind;
    readonly detail?: unknown;
}

export interface RecordSummary {
    readonly id: number;
    readonly name: string;
    readonly samples: number;
    readonly duration: number;
    readonly reason: EndReason | null;
}

export interface ExperimentRecord<State, Metadata> {
    readonly summary: RecordSummary;
    readonly metadata: Metadata;
    readonly samples: readonly State[];
    readonly events: readonly RecordEvent[];
}

interface MutableRecord<State, Metadata> {
    id: number;
    name: string;
    metadata: Metadata;
    samples: State[];
    events: RecordEvent[];
    reason: EndReason | null;
}

/** Изолированное хранилище числовых записей учебных экспериментов. */
export class FlightRecorder<State extends TimedState, Metadata> {
    private nextId = 1;
    private active: MutableRecord<State, Metadata> | null = null;
    private readonly records: MutableRecord<State, Metadata>[] = [];
    private readonly maxSamples: number;
    private readonly maxRecords: number;
    private readonly replaceLatest: boolean;

    constructor(maxSamples = 30_001, maxRecords = 10, replaceLatest = false) {
        if (![maxSamples, maxRecords].every(n => Number.isSafeInteger(n) && n > 0) || maxSamples < 2) {
            throw new RangeError('Invalid recorder capacity');
        }
        this.maxSamples = maxSamples;
        this.maxRecords = maxRecords;
        if (replaceLatest && maxRecords !== 1) throw new RangeError('Latest-only mode requires one slot');
        this.replaceLatest = replaceLatest;
    }

    private validateClock(state: State): void {
        const { tick, time } = state.clock;
        if (!Number.isSafeInteger(tick) || tick < 0 || !Number.isFinite(time) || time < 0) {
            throw new RangeError('Invalid sample clock');
        }
    }

    private summary(record: MutableRecord<State, Metadata>): RecordSummary {
        return {
            id: record.id, name: record.name, samples: record.samples.length,
            duration: record.samples.at(-1)!.clock.time - record.samples[0].clock.time,
            reason: record.reason,
        };
    }

    get activeId(): number | null { return this.active?.id ?? null; }

    /** null означает, что свободного места для новой записи нет. */
    start(initial: State, metadata: Metadata): number | null {
        if (this.active) throw new Error('Recording already active');
        if (!this.replaceLatest && this.records.length >= this.maxRecords) return null;
        this.validateClock(initial);
        const id = this.nextId;
        const record: MutableRecord<State, Metadata> = {
            id, name: `Эксперимент ${id}`, metadata: structuredClone(metadata),
            samples: [structuredClone(initial)], events: [], reason: null,
        };
        if (this.replaceLatest) this.records.length = 0;
        this.nextId++;
        this.active = record;
        this.records.push(record);
        this.event('start');
        return id;
    }

    append(state: State): void {
        const record = this.active;
        if (!record) return;
        this.validateClock(state);
        const previous = record.samples.at(-1)!;
        if (state.clock.tick !== previous.clock.tick + 1 || state.clock.time <= previous.clock.time) {
            throw new RangeError('Expected consecutive model samples');
        }
        record.samples.push(structuredClone(state));
        if (record.samples.length >= this.maxSamples) this.finish('sample-limit');
    }

    /** События привязаны к последнему сохранённому шагу, порядок вызовов сохраняется. */
    event(kind: Exclude<EventKind, 'finish'>, detail?: unknown): void {
        const record = this.active;
        if (!record) return;
        const { tick, time } = record.samples.at(-1)!.clock;
        record.events.push({ tick, time, kind, detail: structuredClone(detail) });
    }

    finish(reason: EndReason): void {
        const record = this.active;
        if (!record) return;
        const { tick, time } = record.samples.at(-1)!.clock;
        record.events.push({ tick, time, kind: 'finish', detail: reason });
        record.reason = reason;
        this.active = null;
    }

    list(): readonly RecordSummary[] { return this.records.map(record => this.summary(record)); }

    read(id: number): ExperimentRecord<State, Metadata> | null {
        const record = this.records.find(item => item.id === id);
        if (!record) return null;
        return structuredClone({ summary: this.summary(record), metadata: record.metadata,
            samples: record.samples, events: record.events });
    }

    /** Пакет новых отсчётов и событий; summary содержит итоговые размеры всей записи. */
    readDelta(id: number, sampleOffset: number, eventOffset: number): ExperimentRecord<State, Metadata> | null {
        const record = this.records.find(item => item.id === id);
        if (!record) return null;
        if (![sampleOffset, eventOffset].every(n => Number.isSafeInteger(n) && n >= 0)
            || sampleOffset > record.samples.length || eventOffset > record.events.length) {
            throw new RangeError('Invalid record offset');
        }
        return structuredClone({ summary: this.summary(record), metadata: record.metadata,
            samples: record.samples.slice(sampleOffset), events: record.events.slice(eventOffset) });
    }

    /** Принимает завершённую запись после проверки её формата. Новый локальный ID. */
    importCompleted(source: ExperimentRecord<State, Metadata>): number | null {
        if (this.replaceLatest ? this.active !== null : this.records.length >= this.maxRecords) return null;
        const { summary, samples, metadata, events } = source;
        const name = summary.name.trim();
        if (!summary.reason || !name || name.length > 120 || !samples.length
            || samples.length > this.maxSamples || summary.samples !== samples.length) {
            throw new RangeError('Invalid completed record');
        }
        for (let i = 0; i < samples.length; i++) {
            this.validateClock(samples[i]);
            if (i > 0 && (samples[i].clock.tick !== samples[i - 1].clock.tick + 1
                || samples[i].clock.time <= samples[i - 1].clock.time)) {
                throw new RangeError('Expected consecutive model samples');
            }
        }
        const record: MutableRecord<State, Metadata> = {
            id: this.nextId, name, reason: summary.reason, metadata: structuredClone(metadata),
            samples: structuredClone([...samples]), events: structuredClone([...events]),
        };
        if (this.replaceLatest) this.records.length = 0;
        this.records.push(record);
        this.nextId++;
        return record.id;
    }

    rename(id: number, name: string): boolean {
        const record = this.records.find(item => item.id === id);
        const trimmed = name.trim();
        if (!record || !trimmed || trimmed.length > 120) return false;
        record.name = trimmed;
        return true;
    }

    delete(id: number): boolean {
        if (this.activeId === id) return false;
        const index = this.records.findIndex(item => item.id === id);
        if (index < 0) return false;
        this.records.splice(index, 1);
        return true;
    }
}
