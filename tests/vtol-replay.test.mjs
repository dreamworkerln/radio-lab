import test from 'node:test';
import assert from 'node:assert/strict';
import { Replay } from '../src/vtol/recorder/Replay.ts';

const samples = () => [0, 0.1, 0.3, 0.5].map((time, index) => ({ clock: { time }, value: [index] }));

test('seek clamps and selects the last recorded sample without interpolation', () => {
    const replay = new Replay(samples());
    replay.seek(0.25);
    assert.equal(replay.index, 1);
    assert.deepEqual(replay.getSample().value, [1]);
    replay.seek(100); assert.equal(replay.index, 3);
    replay.seek(-1); assert.equal(replay.index, 0);
    replay.seek(0.3); assert.equal(replay.index, 2);
});

test('playback speed is independent, pause and end do not advance', () => {
    const replay = new Replay(samples());
    replay.setTimeScale(2);
    replay.advance(0.1); assert.equal(replay.time, 0);
    replay.play(); replay.advance(0.1); assert.equal(replay.time, 0.2);
    replay.pause(); replay.advance(0.1); assert.equal(replay.time, 0.2);
    replay.play(); replay.advance(1); assert.equal(replay.time, 0.5);
    assert.equal(replay.isPlaying, false);
    replay.play(); assert.equal(replay.time, 0); assert.equal(replay.isPlaying, true);
});

test('stepping pauses playback and copies protect original recorded state', () => {
    const source = samples();
    const replay = new Replay(source);
    source[1].value[0] = 100;
    replay.play(); replay.step(1);
    assert.equal(replay.isPlaying, false);
    assert.equal(replay.time, 0.1);
    const frame = replay.getSample(); frame.value[0] = 99;
    assert.deepEqual(replay.getSample().value, [1]);
    replay.step(-1); assert.equal(replay.index, 0);
    assert.throws(() => replay.step(0.5), RangeError);
    assert.throws(() => replay.setTimeScale(3), RangeError);
});

test('one-sample record and invalid input', () => {
    const replay = new Replay(samples().slice(0, 1));
    replay.play(); assert.equal(replay.isPlaying, false);
    assert.throws(() => new Replay([]), RangeError);
    assert.throws(() => new Replay([samples()[1], samples()[0]]), RangeError);
    assert.throws(() => replay.seek(NaN), RangeError);
    assert.throws(() => replay.advance(-1), RangeError);
});
