import test from 'node:test';
import assert from 'node:assert/strict';
import { HOVERING_LEVEL } from '../src/vtol/levels/HoveringLevel.ts';
import { LANDING_LEVEL } from '../src/vtol/levels/LandingLevel.ts';
import { levelBand, containsHeight } from '../src/vtol/levels/LevelConfig.ts';
import { EMPTY_HOLD, observeHold } from '../src/vtol/application/HoldObjective.ts';
import { HoverSimulator } from '../src/vtol/application/HoverSimulator.ts';
import { encodeRecord, decodeRecord } from '../src/vtol/recorder/RecordFormat.ts';
import { CAMPAIGN_LEVELS, campaignLevel } from '../src/vtol/levels/Campaign.ts';
import { medalForVictory } from '../src/vtol/levels/Medals.ts';
import { withVictory, normalizeCampaignProgress } from '../src/vtol/levels/CampaignProgress.ts';

test('medals include exact boundaries and use model time', () => {
    const rules=HOVERING_LEVEL.medals;
    for(const [seconds, medal] of [[9,'gold'],[9.01,'silver'],[14,'silver'],[14.01,'bronze'],[30,'bronze']]) {
        assert.equal(medalForVictory(seconds,rules),medal);
    }
    assert.throws(()=>medalForVictory(NaN,rules),RangeError);
});
test('campaign contains five levels; progress keeps the best result', () => {
    assert.deepEqual(CAMPAIGN_LEVELS.map(level=>level.id),['hovering-01','landing-02','platform-03','takeoff-04','shaft-05']);
    let progress=withVictory({},HOVERING_LEVEL,15);
    assert.deepEqual(progress[HOVERING_LEVEL.id],{medal:'bronze',bestTime:15});
    progress=withVictory(progress,HOVERING_LEVEL,14);
    progress=withVictory(progress,HOVERING_LEVEL,9);
    assert.deepEqual(progress[HOVERING_LEVEL.id],{medal:'gold',bestTime:9});
    assert.equal(withVictory(progress,HOVERING_LEVEL,20),progress);
    assert.deepEqual(normalizeCampaignProgress({...progress,unknown:{medal:'gold',bestTime:1}}),progress);
    assert.deepEqual(normalizeCampaignProgress({[HOVERING_LEVEL.id]:{medal:'bad',bestTime:9}}),{});
    assert.throws(()=>withVictory(progress,HOVERING_LEVEL,31),RangeError);
});

test('Landing reuses the scalar hold objective with inclusive boundaries',()=>{
    assert.equal(campaignLevel('landing-02'),LANDING_LEVEL);
    const band=levelBand(LANDING_LEVEL);
    assert.deepEqual(band,{min:0.4,max:0.6});
    assert.equal(containsHeight(band,0.4),true);
    assert.equal(containsHeight(band,0.6),true);
    assert.equal(containsHeight(band,0.399),false);
    assert.equal(containsHeight(band,0.601),false);
    const rules={tolerance:LANDING_LEVEL.objective.tolerance,holdTicks:500};
    const entered=observeHold(EMPTY_HOLD,12,0.4,0.5,rules);
    assert.equal(observeHold(entered,511,0.6,0.5,rules).passed,false);
    assert.equal(observeHold(entered,512,0.55,0.5,rules).passed,true);
    assert.deepEqual(observeHold(entered,511,0.601,0.5,rules),EMPTY_HOLD);
});

test('Landing has independent progress and a V8 recording on the shared model',()=>{
    const demo=new HoverSimulator(LANDING_LEVEL);
    const initial=demo.getState();
    assert.equal(initial.plant.centerY,10);
    assert.equal(initial.plant.velocity,0);
    assert.equal(initial.plant.supported,false);
    assert.equal(initial.target,0.5);
    assert.equal(initial.clock.tick,0);
    assert.deepEqual(demo.config.plant.contact,{stiffness:2000,damping:60});
    demo.setPaused(false);
    demo.update(0.01);
    demo.stop();
    const record=decodeRecord(encodeRecord(demo.recorder.read(1)));
    assert.equal(record.metadata.objective.id,'landing-02');
    assert.equal(record.samples[0].plant.centerY,10);
    assert.equal(record.samples[1].pid.measured,10);
    demo.reset();
    assert.equal(demo.getState().plant.centerY,10);
    const progress=withVictory(withVictory({},HOVERING_LEVEL,12),LANDING_LEVEL,9);
    assert.deepEqual(progress,{'hovering-01':{medal:'silver',bestTime:12},'landing-02':{medal:'silver',bestTime:9}});
    assert.deepEqual(normalizeCampaignProgress(progress),progress);
    for (const [seconds, medal] of [[7,'gold'],[7.01,'silver'],[12,'silver'],[12.01,'bronze'],[30,'bronze']]) {
        assert.equal(medalForVictory(seconds, LANDING_LEVEL.medals), medal);
    }
    assert.equal(LANDING_LEVEL.durationSeconds,30);
    assert.throws(()=>withVictory({},LANDING_LEVEL,30.01),RangeError);
    assert.deepEqual(normalizeCampaignProgress({'landing-02':{medal:'gold',bestTime:9}}),{'landing-02':{medal:'silver',bestTime:9}});
});
