import test from 'node:test';
import assert from 'node:assert/strict';
import { computeWaterContact, createWorldFromConfig, stepWorld, } from './physics.js';
import { compileSandboxBlueprint, createBlankTemplate, createBrineLockTemplate, createDualBasinTemplate, SANDBOX_TEMPLATES, validateSandboxBlueprint, } from './sandbox.js';
const IDLE_INPUT = {
    inflate: false,
    flood: false,
    trimLeft: false,
    trimRight: false,
    neutralize: false,
    switchPodPressed: false,
    selectSlot: 0,
};
test('Custom water zones compute dry air, local density buoyancy (brine vs aerated), and splash on entry', () => {
    const bp = createBrineLockTemplate();
    const cfg = compileSandboxBlueprint(bp);
    const world = createWorldFromConfig(cfg, -1);
    const cap = world.capsules[0];
    // Dry air above water zones -> 0 submersion
    const dry = computeWaterContact(200, 60, cap.radius, cfg);
    assert.equal(dry.submergedFraction, 0);
    // Inside Dense Brine zone (x:580..900, y:240..680, density:1.32)
    const brine = computeWaterContact(700, 420, cap.radius, cfg);
    assert.equal(brine.submergedFraction, 1);
    assert.equal(brine.waterDensity, 1.32);
    // Capsule with density 1.15 must rise inside brine (density < 1.32)
    cap.x = 700;
    cap.y = 420;
    cap.vx = 0;
    cap.vy = 0;
    cap.density = 1.15;
    stepWorld(world, IDLE_INPUT, 0.05);
    assert.equal(cap.netBuoyancyAccel < -30, true, 'Heavy 1.15 capsule should float upward in 1.32 brine');
    // Inside Aerated zone (x:900..1240, y:120..680, density:0.82), capsule at 0.92 must sink
    cap.x = 1040;
    cap.y = 420;
    cap.vx = 0;
    cap.vy = 0;
    cap.density = 0.92;
    stepWorld(world, IDLE_INPUT, 0.05);
    assert.equal(cap.netBuoyancyAccel > 30, true, 'Light 0.92 capsule should sink in 0.82 aerated water');
    // Plunging from dry air into water zone surface emits splash
    cap.x = 200;
    cap.y = 94; // above y=120 zone
    cap.inWater = false;
    cap.wasCrossingSurface = false;
    cap.vy = 160;
    cap.density = 1.2;
    let sawSplash = false;
    for (let i = 0; i < 20; i++) {
        stepWorld(world, IDLE_INPUT, 0.02);
        if (world.events.some((e) => e.type === 'splash')) {
            sawSplash = true;
            break;
        }
    }
    assert.equal(sawSplash, true, 'Entering a custom water zone surface must emit a splash event');
});
test('Hazard spikes inflict hull damage, directional knockback, and spike_hit event', () => {
    const bp = createBlankTemplate();
    bp.spikes = [
        { id: 'sp-up', x: 300, y: 500, w: 120, h: 24, orientation: 'up' },
        { id: 'sp-right', x: 500, y: 200, w: 24, h: 120, orientation: 'right' },
    ];
    const world = createWorldFromConfig(compileSandboxBlueprint(bp), -1);
    const cap = world.capsules[0];
    const startHull = world.hull;
    // Touch upward-pointing spikes
    cap.x = 360;
    cap.y = 492;
    cap.vx = 0;
    cap.vy = 0;
    stepWorld(world, IDLE_INPUT, 0.016);
    assert.equal(world.hull, startHull - 1);
    assert.equal(world.events.some((e) => e.type === 'spike_hit'), true);
    assert.equal(cap.vy < -100, true, 'Upward spikes must knock capsule upward');
    // Clear invulnerability and test right-pointing spikes
    cap.invulnTimer = 0;
    world.hitstopTimer = 0;
    cap.x = 532;
    cap.y = 260;
    cap.vx = 0;
    cap.vy = 0;
    stepWorld(world, IDLE_INPUT, 0.016);
    assert.equal(world.hull, startHull - 2);
    assert.equal(cap.vx > 100, true, 'Right-pointing spikes must knock capsule right');
});
test('All sandbox starter templates compile with routed conduits, zero warnings, and survive 4s idle', () => {
    for (const tpl of SANDBOX_TEMPLATES) {
        const bp = tpl.create();
        const warnings = validateSandboxBlueprint(bp);
        assert.equal(warnings.length, 0, `Template ${tpl.label} should have zero validation warnings`);
        const cfg = compileSandboxBlueprint(bp);
        for (const sw of cfg.switches) {
            assert.equal(sw.conduitPoints.length >= 2, true, `Switch ${sw.id} should have auto-routed conduit points`);
        }
        const world = createWorldFromConfig(cfg, -1);
        for (let i = 0; i < 80; i++) {
            stepWorld(world, IDLE_INPUT, 0.05);
        }
        assert.equal(world.outcome, 'ongoing', `Template ${tpl.label} must remain ongoing for 4s idle`);
        assert.equal(world.hull, world.maxHull, `Template ${tpl.label} must take zero idle damage`);
    }
});
test('Sandbox validation detects unlinked switches, missing water zones, and spike spawn overlap', () => {
    const bp = createDualBasinTemplate();
    bp.waterZones = [];
    bp.switches[0].targetGateId = 'missing-gate';
    bp.spikes.push({
        id: 'sp-bad',
        x: bp.coreSpawn.x - 20,
        y: bp.coreSpawn.y - 10,
        w: 80,
        h: 24,
        orientation: 'up',
    });
    const warnings = validateSandboxBlueprint(bp);
    assert.equal(warnings.length >= 3, true, 'Validation must report missing water, unlinked switch, and spike spawn overlap');
});
