import test from 'node:test';
import assert from 'node:assert/strict';
import {ContactModel,DEFAULT_CONTACT_CONFIG} from '../src/vtol/simulation/physics/ContactModel.ts';
import {VerticalPlant} from '../src/vtol/simulation/physics/VerticalPlant.ts';

test('unilateral Kelvin-Voigt contact is independent of normal orientation',()=>{
    const contact=new ContactModel(DEFAULT_CONTACT_CONFIG);
    assert.equal(contact.reaction(0.01,-2),0);
    assert.equal(contact.reaction(0,-2),120);
    assert.equal(contact.reaction(-0.005,0),10);
    assert.equal(contact.reaction(-0.005,-1),70);
    assert.equal(contact.reaction(-0.005,1),0);
    assert.throws(()=>new ContactModel({stiffness:0,damping:60}),RangeError);
});

test('a vertical impact penetrates and rebounds without clamping; settles',()=>{
    const plant=new VerticalPlant({mass:1,gravity:10,drag:0.1,radius:0.5,groundY:0,contact:DEFAULT_CONTACT_CONFIG},{centerHeight:4,velocity:0});
    let contact=false,rebound=false,min=4;
    for(let i=0;i<1000;i++){
        plant.update(0.01,0);
        const state=plant.getState();
        min=Math.min(min,state.centerY);
        if(state.supported)contact=true;
        if(contact&&!state.supported&&state.velocity>0)rebound=true;
    }
    assert.ok(contact&&rebound);
    assert.ok(min<0.5);
    assert.ok(Math.abs(plant.getState().centerY-0.495)<1e-8);
});
