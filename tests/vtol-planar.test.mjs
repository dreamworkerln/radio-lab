import { add, sub, scale, divide, dot, magnitude, normalize, tangent } from '../src/vtol/simulation/math/Vec2.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PlanarPlant, quadraticDrag } from '../src/vtol/simulation/physics/PlanarPlant.ts';
import { DEFAULT_GROUND_FRICTION, applyGroundFriction, applyContactFriction } from '../src/vtol/simulation/physics/GroundFriction.ts';
import { VerticalPlant } from '../src/vtol/simulation/physics/VerticalPlant.ts';
import { ContactModel, DEFAULT_CONTACT_CONFIG } from '../src/vtol/simulation/physics/ContactModel.ts';

const config = { mass: 1, gravity: 10, drag: 0.1, radius: 0.5, groundY: 0 };
const dt = 0.01;
const zero = { x: 0, y: 0 };
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-10, `${a} != ${b}`);

test('vector drag opposes velocity with quadratic magnitude and handles zero', () => {
    const f = quadraticDrag({ x: 3, y: -4 }, 0.1);
    near(f.x, -1.5); near(f.y, 2);
    near(Math.hypot(f.x,f.y),2.5);
    const rest = quadraticDrag(zero,0.1);
    near(rest.x,0); near(rest.y,0);
});
test('horizontal and vertical external forces act independently; reset restores initial state', () => {
    const initial = {centerX:-20,centerHeight:10,velocity:zero};
    const p = new PlanarPlant(config,initial);
    p.update(dt,{x:15,y:15});
    const s = p.getState();
    near(s.velocity.x,.15); near(s.velocity.y,.05);
    near(s.position.x,-19.9985); near(s.position.y,10.0005);
    s.position.x=123;
    p.reset();
    assert.deepEqual(p.getState(),{position:{x:-20,y:10},velocity:zero,supported:false});
});
test('zero-friction contact permits horizontal sliding; passive motion rebounds', () => {
    const p = new PlanarPlant(config,{centerX:0,centerHeight:4,velocity:{x:5,y:0}});
    let contacted=false, rebounded=false;
    for(let i=0;i<1000;i++){
        p.update(dt,zero);
        const s=p.getState();
        if(s.supported) contacted=true;
        if(contacted&&!s.supported&&s.velocity.y>0) rebounded=true;
        assert.ok(s.velocity.x>0);
    }
    const s=p.getState();
    assert.ok(contacted&&rebounded&&s.supported);
    near(s.position.y,.495);
    assert.ok(s.position.x>16 && s.velocity.x>.7);
});
test('vertical adapter preserves historical scalar dynamics at every step', () => {
    const p = new VerticalPlant(config,{centerHeight:10,velocity:0});
    const contact = new ContactModel(DEFAULT_CONTACT_CONFIG);
    let y=10,v=0;
    for(let i=0;i<3000;i++){
        const force = i<400?0:i<800?15:Math.sin(i*.02)*15;
        const reaction=contact.reaction(y-config.radius,v);
        const a=(force-config.mass*config.gravity-config.drag*v*Math.abs(v)+reaction)/config.mass;
        v+=a*dt; y+=v*dt;
        p.update(dt,force);
        assert.deepEqual(p.getState(),{centerY:y,velocity:v,supported:y-config.radius<=0});
    }
});


test('static friction holds against full horizontal thrust on settled support', () => {
    const p = new PlanarPlant({...config,friction:DEFAULT_GROUND_FRICTION},{centerX:0,centerHeight:.5,velocity:zero});
    for(let i=0;i<200;i++)p.update(dt,zero);
    for(const force of [15,-15]) {
        for(let i=0;i<300;i++)p.update(dt,{x:force,y:0});
        near(p.getState().position.x,0); near(p.getState().velocity.x,0);
        near(p.getState().position.y,.495);
    }
});
test('kinetic friction stops sliding without reversing and vanishes in air', () => {
    const p = new PlanarPlant({...config,friction:DEFAULT_GROUND_FRICTION},{centerX:0,centerHeight:.5,velocity:{x:5,y:0}});
    for(let i=0;i<100;i++){p.update(dt,zero);assert.ok(p.getState().velocity.x>=0);}
    near(p.getState().velocity.x,0);
    assert.ok(p.getState().position.x>0 && p.getState().position.x<1);
    const air={centerX:0,centerHeight:10,velocity:{x:5,y:-1}};
    const a=new PlanarPlant({...config,friction:DEFAULT_GROUND_FRICTION},air),b=new PlanarPlant(config,air);
    for(let i=0;i<30;i++){a.update(dt,zero);b.update(dt,zero);assert.deepEqual(a.getState(),b.getState());}
    assert.equal(applyGroundFriction(0,.15,10,1,dt,DEFAULT_GROUND_FRICTION),0);
    assert.equal(applyGroundFriction(0,.3,10,1,dt,DEFAULT_GROUND_FRICTION),.3-.2);
    assert.throws(()=>new PlanarPlant({...config,friction:{staticCoefficient:1,kineticCoefficient:2}},air),RangeError);
});

test('vector operations and inclined contact preserve the normal projection', () => {
    const v={x:3,y:4}, w={x:-1,y:2};
    assert.deepEqual(add(v,w),{x:2,y:6});
    assert.deepEqual(sub(v,w),{x:4,y:2});
    assert.deepEqual(scale(v,2),{x:6,y:8});
    assert.deepEqual(divide(v,2),{x:1.5,y:2});
    near(dot(v,w),5);near(magnitude(v),5);
    assert.deepEqual(normalize(zero),zero);
    const normal=normalize({x:-3,y:4}), t=tangent(normal);
    near(dot(t,normal),0);near(magnitude(t),1);
    const before=add(scale(t,5),scale(normal,2));
    const after=applyContactFriction(before,before,normal,10,1,.1,DEFAULT_GROUND_FRICTION);
    near(dot(after,normal),2);near(dot(after,t),3);
});
test('vector integration reproduces previous component dynamics, including friction', () => {
    for(const friction of [undefined, DEFAULT_GROUND_FRICTION]){
        const p=new PlanarPlant({...config,friction},{centerX:-20,centerHeight:10,velocity:{x:3,y:-1}});
        const contact=new ContactModel(DEFAULT_CONTACT_CONFIG);
        let x=-20,y=10,vx=3,vy=-1;
        for(let i=0;i<3000;i++){
            const fx=15*Math.sin(i*.05),fy=15*Math.cos(i*.04);
            const resistance=quadraticDrag({x:vx,y:vy},config.drag);
            const n=contact.reaction(y-config.radius,vy);
            const ax=(fx+resistance.x)/config.mass,ay=(fy-config.mass*config.gravity+resistance.y+n)/config.mass;
            const free=vx+ax*dt;
            vx=friction?applyGroundFriction(vx,free,n,config.mass,dt,friction):free;
            vy+=ay*dt;x+=vx*dt;y+=vy*dt;
            p.update(dt,{x:fx,y:fy});
            assert.deepEqual(p.getState(),{position:{x,y},velocity:{x:vx,y:vy},supported:y-config.radius<=0});
        }
    }
});
