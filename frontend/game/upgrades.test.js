import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorld, createWorldFromConfig, stepWorld } from './physics.js';
import { DEFAULT_UPGRADES, calculateSalvageCredits, getUpgradeModifiers, purchaseUpgrade, refundAllUpgrades, } from './upgrades.js';
const IDLE_INPUT = {
    inflate: false,
    flood: false,
    trimLeft: false,
    trimRight: false,
    neutralize: false,
    switchPodPressed: false,
    selectSlot: 0,
    sonarPressed: false,
};
function makeMineTestLevel() {
    return {
        index: 0,
        levelNumber: 1,
        difficulty: 'moderate',
        id: 'upgrade-test-chamber',
        name: 'Shield Test Chamber',
        shortName: 'Test',
        subtitle: 'Unit test level',
        objectiveHint: 'Verify pressure shield absorption',
        waterSurfaceY: 80,
        waterDensity: 1.0,
        timeLimit: 120,
        maxHull: 3,
        maxAir: 100,
        strictAirCap: false,
        airCostAdjustPerSec: 12,
        airCostTrimPerSec: 6,
        airCostNeutralPerSec: 8,
        airRegenSurfacePerSec: 0,
        walls: [],
        currents: [],
        switches: [],
        gates: [],
        mines: [
            {
                id: 'mine-1',
                anchorX: 400,
                anchorY: 500,
                baseX: 400,
                baseY: 360,
                radius: 24,
                patrolAmpX: 0,
                patrolAmpY: 0,
                patrolSpeed: 0,
                patrolPhase: 0,
            },
        ],
        vents: [],
        buoys: [],
        dock: { x: 1080, y: 300, w: 120, h: 120 },
        capsules: [
            {
                id: 'cap-1',
                label: 'Pod 1',
                slotNumber: 1,
                role: 'core',
                x: 400,
                y: 360,
                radius: 26,
                initialDensity: 1.0,
                minDensity: 0.45,
                maxDensity: 1.8,
            },
        ],
        guides: [],
    };
}
test('purchaseUpgrade deducts credits, advances tiers, and rejects unaffordable or maxed purchases', () => {
    const first = purchaseUpgrade(250, DEFAULT_UPGRADES, 'hullPlating');
    assert.equal(first.ok, true);
    assert.equal(first.spent, 180);
    assert.equal(first.credits, 70);
    assert.equal(first.upgrades.hullPlating, 1);
    // Remaining 70 CR cannot buy Tier 2 (340 CR)
    const tooExpensive = purchaseUpgrade(first.credits, first.upgrades, 'hullPlating');
    assert.equal(tooExpensive.ok, false);
    assert.equal(tooExpensive.reason, 'insufficient_credits');
    assert.equal(tooExpensive.credits, 70);
    assert.equal(tooExpensive.upgrades.hullPlating, 1);
    // Max out track with plenty of credits
    const t2 = purchaseUpgrade(2000, first.upgrades, 'hullPlating');
    assert.equal(t2.ok, true);
    assert.equal(t2.upgrades.hullPlating, 2);
    const t3 = purchaseUpgrade(t2.credits, t2.upgrades, 'hullPlating');
    assert.equal(t3.ok, true);
    assert.equal(t3.upgrades.hullPlating, 3);
    const alreadyMax = purchaseUpgrade(t3.credits, t3.upgrades, 'hullPlating');
    assert.equal(alreadyMax.ok, false);
    assert.equal(alreadyMax.reason, 'maxed');
});
test('refundAllUpgrades returns 100% of spent credits and resets all upgrade tracks to 0', () => {
    let credits = 1500;
    let upgrades = { ...DEFAULT_UPGRADES };
    const r1 = purchaseUpgrade(credits, upgrades, 'hullPlating');
    credits = r1.credits;
    upgrades = r1.upgrades;
    const r2 = purchaseUpgrade(credits, upgrades, 'pressureShield');
    credits = r2.credits;
    upgrades = r2.upgrades;
    const r3 = purchaseUpgrade(credits, upgrades, 'airCapacity');
    credits = r3.credits;
    upgrades = r3.upgrades;
    const expectedSpent = 180 + 220 + 160;
    assert.equal(credits, 1500 - expectedSpent);
    const refunded = refundAllUpgrades(credits, upgrades);
    assert.equal(refunded.refunded, expectedSpent);
    assert.equal(refunded.credits, 1500);
    assert.deepEqual(refunded.upgrades, DEFAULT_UPGRADES);
});
test('calculateSalvageCredits awards full clear + bonuses on victory and partial salvage on defeat', () => {
    const win = calculateSalvageCredits({
        outcome: 'victory',
        levelNumber: 6,
        difficulty: 'hard',
        buoysCollected: 2,
        cachesCollected: 1,
        hullRemaining: 3,
    });
    // Hard base: 180 + 6*35 = 390; buoys: 80; cache: 85; hull: 75 => 630
    assert.equal(win.basePayout, 390);
    assert.equal(win.buoyPayout, 80);
    assert.equal(win.cachePayout, 85);
    assert.equal(win.hullPayout, 75);
    assert.equal(win.total, 630);
    const loss = calculateSalvageCredits({
        outcome: 'defeat',
        levelNumber: 6,
        difficulty: 'hard',
        buoysCollected: 2,
        cachesCollected: 1,
        hullRemaining: 0,
    });
    // Partial recovery: 2*25 + 1*50 = 100
    assert.equal(loss.basePayout, 0);
    assert.equal(loss.total, 100);
});
test('createWorld applies hull plating, air tank capacity, and pressure-shield modifiers cleanly', () => {
    const base = createWorld(0);
    const upgraded = createWorld(0, {
        hullPlating: 2,
        pressureShield: 3,
        airCapacity: 2,
    });
    const mods = getUpgradeModifiers({ hullPlating: 2, pressureShield: 3, airCapacity: 2 });
    assert.equal(upgraded.maxHull, base.maxHull + mods.bonusHull);
    assert.equal(upgraded.hull, base.maxHull + 2);
    assert.equal(upgraded.maxAir, base.maxAir + 38);
    assert.equal(upgraded.air, base.maxAir + 38);
    assert.equal(upgraded.maxShield, 2);
    assert.equal(upgraded.shield, 2);
    assert.equal(upgraded.shieldRechargeInterval, 11);
});
test('pressure shield absorbs mine impact before hull plating and subsequent hit damages hull', () => {
    const world = createWorldFromConfig(makeMineTestLevel(), 0, {
        hullPlating: 1,
        pressureShield: 1,
        airCapacity: 0,
    });
    assert.equal(world.maxHull, 4);
    assert.equal(world.hull, 4);
    assert.equal(world.shield, 1);
    // First frame: capsule overlaps mine -> shield absorbs impact, hull stays 4
    stepWorld(world, IDLE_INPUT, 1 / 60);
    assert.equal(world.shield, 0);
    assert.equal(world.hull, 4);
    assert.equal(world.events.some((e) => e.type === 'shield_hit'), true, 'expected shield_hit event on first hazard impact');
    assert.equal(world.events.some((e) => e.type === 'mine_hit'), false, 'mine_hit should not fire while pressure shield absorbs hit');
    // Move capsule back onto mine after invuln & mine cooldown expire -> now hull takes damage
    world.capsules[0].x = 400;
    world.capsules[0].y = 360;
    world.capsules[0].invulnTimer = 0;
    world.mines[0].cooldownTimer = 0;
    world.hitstopTimer = 0;
    stepWorld(world, IDLE_INPUT, 1 / 60);
    assert.equal(world.hull, 3);
    assert.equal(world.events.some((e) => e.type === 'mine_hit'), true, 'expected mine_hit event once shield is depleted');
});
test('Tier 2 pressure shield automatically recharges after 14s without taking damage', () => {
    const world = createWorldFromConfig(makeMineTestLevel(), 0, {
        hullPlating: 0,
        pressureShield: 2,
        airCapacity: 0,
    });
    // Deplete shield on mine, then move capsule away safely
    stepWorld(world, IDLE_INPUT, 1 / 60);
    assert.equal(world.shield, 0);
    world.capsules[0].x = 760;
    world.capsules[0].y = 360;
    world.capsules[0].vx = 0;
    world.capsules[0].vy = 0;
    world.hitstopTimer = 0;
    let recharged = false;
    // Advance 14.5 seconds in 0.05s steps
    for (let i = 0; i < 290; i++) {
        stepWorld(world, IDLE_INPUT, 0.05);
        if (world.events.some((e) => e.type === 'shield_recharge')) {
            recharged = true;
            break;
        }
    }
    assert.equal(recharged, true, 'expected shield_recharge event after 14s');
    assert.equal(world.shield, 1);
});
