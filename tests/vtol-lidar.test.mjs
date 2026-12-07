import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Lidar } from '../src/vtol/simulation/sensors/Lidar.ts';

test('Hovering: distance from lower hitbox boundary to flat ground', () => {
    let centerY = 12;
    const lidar = new Lidar(() => ({ centerY, radius: 2, groundY: 3 }));
    assert.equal(lidar.getDistances(), null);
    lidar.update(0.01);
    const first = lidar.getDistances();
    assert.deepEqual(first, [7]);
    assert.ok(Object.isFrozen(first));
    centerY = 5;
    lidar.update(0);
    assert.equal(lidar.getDistances(), first);
    lidar.update(0.01);
    assert.deepEqual(lidar.getDistances(), [0]);
    assert.deepEqual(first, [7]);
    centerY = 4;
    lidar.update(0.01);
    assert.deepEqual(lidar.getDistances(), [-1]);
    lidar.reset();
    assert.equal(lidar.getDistances(), null);
});

test('Hovering: invalid time and geometry are rejected', () => {
    const lidar = new Lidar(() => ({ centerY: 2, radius: -1, groundY: 0 }));
    assert.throws(() => lidar.update(-1), RangeError);
    assert.throws(() => lidar.update(NaN), RangeError);
    assert.throws(() => lidar.update(0.01), RangeError);
    assert.equal(lidar.getDistances(), null);
});
