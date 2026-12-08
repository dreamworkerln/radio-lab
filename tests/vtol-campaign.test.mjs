import test from 'node:test';
import assert from 'node:assert/strict';
import { HOVERING_LEVEL } from '../src/vtol/levels/HoveringLevel.ts';
import { CAMPAIGN_LEVELS } from '../src/vtol/levels/Campaign.ts';
import { medalForVictory } from '../src/vtol/levels/Medals.ts';
import { withVictory, normalizeCampaignProgress } from '../src/vtol/levels/CampaignProgress.ts';

test('medals include exact boundaries and use model time', () => {
    const rules=HOVERING_LEVEL.medals;
    for(const [seconds, medal] of [[9,'gold'],[9.01,'silver'],[14,'silver'],[14.01,'bronze'],[30,'bronze']]) {
        assert.equal(medalForVictory(seconds,rules),medal);
    }
    assert.throws(()=>medalForVictory(NaN,rules),RangeError);
});
test('campaign only contains Hovering; progress keeps the best result', () => {
    assert.equal(CAMPAIGN_LEVELS.length,1);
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
