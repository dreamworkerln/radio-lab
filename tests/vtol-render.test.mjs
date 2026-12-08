import test from 'node:test';
import assert from 'node:assert/strict';
import { Camera } from '../src/vtol/rendering/Camera.ts';
import { SceneRenderer } from '../src/vtol/rendering/SceneRenderer.ts';

const config = { pixelsPerMeter: 20, deadZonePixels: 40, followRate: 4, mode: 'smooth' };

test('camera transforms meters to pixels with upward world Y and inverse', () => {
    const camera = new Camera(config);
    camera.resize(400, 200);
    camera.reset({ x: 2, y: 3 });
    const screen = camera.worldToScreen({ x: 4, y: 5 });
    assert.deepEqual(screen, { x: 240, y: 60 });
    assert.deepEqual(camera.screenToWorld(screen), { x: 4, y: 5 });
});

test('smooth dead zone and locked camera are independent of model time', () => {
    const camera = new Camera(config);
    camera.resize(400, 200);
    camera.follow({ x: 2, y: 1 }, 1);
    assert.deepEqual(camera.worldToScreen({ x: 2, y: 0 }), { x: 200, y: 100 });
    camera.follow({ x: 2, y: 4 }, 0);
    assert.equal(camera.worldToScreen({ x: 2, y: 0 }).y, 100);
    camera.follow({ x: 2, y: 4 }, 1);
    assert.ok(camera.worldToScreen({ x: 2, y: 0 }).y > 100);
    const locked = new Camera({ ...config, mode: 'locked' });
    locked.resize(400, 200);
    locked.follow({ x: 7, y: 9 }, 0);
    assert.deepEqual(locked.worldToScreen({ x: 7, y: 9 }), { x: 200, y: 100 });
});

function context() {
    const calls = [];
    const ctx = { canvas: { width: 0, height: 0 } };
    for (const name of ['save', 'restore', 'setTransform', 'fillRect', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'arc', 'fill', 'fillText', 'setLineDash']) {
        ctx[name] = (...args) => calls.push([name, ...args]);
    }
    Object.defineProperty(ctx,'strokeStyle',{set:value=>calls.push(['strokeStyle',value])});
    return { ctx, calls };
}

const display = { grid: false, hitbox: false, rays: true, points: true, rayOpacity: 0.15 };

test('renderer handles HiDPI and draws only the flat-scene measurement', () => {
    const { ctx, calls } = context();
    const renderer = new SceneRenderer(ctx, new Camera(config), { groundY: 0, radius: 1 }, display);
    renderer.resize(400, 200, 2);
    assert.deepEqual(ctx.canvas, { width: 800, height: 400 });
    const state = Object.freeze({ plant: Object.freeze({ centerY: 3, supported: false }), distances: Object.freeze([2]) });
    renderer.render(state, 0);
    assert.ok(calls.some(c => c.join(',') === 'setTransform,2,0,0,2,0,0'));
    assert.ok(calls.some(c => c.join(',') === 'moveTo,200,120'));
    assert.ok(calls.some(c => c.join(',') === 'lineTo,200,160'));
    assert.ok(calls.some(c => c[0] === 'arc' && c[1] === 200 && c[2] === 160 && c[3] === 3));
    assert.equal(state.distances[0], 2);
});

test('sensor points and rays toggle independently; null produces neither', () => {
    const { ctx, calls } = context();
    const renderer = new SceneRenderer(ctx, new Camera(config), { groundY: 0, radius: 1 }, display);
    renderer.resize(400, 200);
    const state = { plant: { centerY: 3, supported: false }, distances: [2] };
    renderer.setDisplay({ ...display, rays: false });
    renderer.render(state, 0);
    assert.ok(calls.some(c => c[0] === 'arc' && c[3] === 3));
    assert.ok(!calls.some(c => c.join(',') === 'lineTo,200,160'));
    calls.length = 0;
    renderer.setDisplay({ ...display, points: false });
    renderer.render(state, 0);
    assert.ok(calls.some(c => c.join(',') === 'lineTo,200,160'));
    assert.ok(!calls.some(c => c[0] === 'arc'));
    calls.length = 0;
    renderer.setDisplay(display);
    renderer.render({ ...state, distances: null }, 0);
    assert.ok(!calls.some(c => c[0] === 'arc' || c.join(',') === 'lineTo,200,160'));
});

test('contact is drawn as a stroke arc, not a filled sector', () => {
    const { ctx, calls } = context();
    const renderer = new SceneRenderer(ctx, new Camera(config), { groundY: 0, radius: 1 }, { ...display, hitbox: true });
    renderer.resize(400, 200);
    renderer.render({ plant: { centerY: 1, supported: true }, distances: null }, 0);
    const index = calls.findIndex(c => c[0] === 'arc' && c[3] === 20 && c[4] === Math.PI / 3);
    assert.ok(index >= 0);
    assert.deepEqual(calls[index + 1], ['stroke']);
});

test('hold band is drawn in world coordinates relative to ground, not the object center', () => {
    const {ctx,calls} = context();
    const camera = new Camera({...config, mode:'locked'});
    const renderer = new SceneRenderer(ctx,camera,{groundY:2,radius:1},display);
    renderer.resize(400,200);
    const state = {plant:{centerY:13,supported:false},distances:[10]};
    renderer.render(state,0,{min:9.5,max:10.5});
    assert.ok(calls.some(c=>c[0]==='setLineDash' && c[1].join(',')==='8,5'));
    assert.ok(calls.some(c=>c.join(',')==='lineTo,400,110'));
    assert.ok(calls.some(c=>c.join(',')==='lineTo,400,130'));
    assert.ok(calls.some(c=>c[0]==='fillText' && c[1]==='10.5 м'));
    calls.length=0;
    renderer.render(state,0);
    assert.ok(!calls.some(c=>c[0]==='setLineDash'));
});

test('hitbox is green only when its center is inside the band', () => {
    const {ctx,calls}=context();
    const renderer=new SceneRenderer(ctx,new Camera({...config,mode:'locked'}),{groundY:0,radius:0.5},{...display,hitbox:true});
    renderer.resize(400,200);
    const band={min:9.5,max:10.5};
    for(const [centerY,color] of [[9.49,'#b7cbd4'],[9.5,'#65e5ad'],[10.5,'#65e5ad'],[10.51,'#b7cbd4']]){
        calls.length=0;
        renderer.render({plant:{centerY,supported:false},distances:null},0,band);
        const arc=calls.findIndex(c=>c[0]==='arc'&&c[3]===10);
        assert.ok(arc>=0);
        assert.deepEqual(calls.slice(0,arc).filter(c=>c[0]==='strokeStyle').at(-1),['strokeStyle',color]);
    }
});


test('circular hold zone is drawn at world target with radius in meters', () => {
    const {ctx,calls}=context();
    const renderer=new SceneRenderer(ctx,new Camera({...config,mode:'locked'}),{groundY:2,radius:.5},display);
    renderer.resize(400,200);
    renderer.render({plant:{centerY:52.5,supported:false},horizontal:{centerX:30},distances:null},0,
        {min:48.5,max:52.5,horizontal:{min:28,max:32},circle:{center:{x:30,y:50.5},radius:2}});
    assert.ok(calls.some(c=>c[0]==='arc' && c[1]===200 && c[2]===100 && c[3]===40 && c[5]===2*Math.PI));
});
