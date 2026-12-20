import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAirMeterState, computeHullMeterState } from './hudStatusMeters.js';

test('computeAirMeterState classifies normal, warning (<=35%), and critical (<=15%) thresholds accurately', () => {
    const full = computeAirMeterState(100, 100);
    assert.equal(full.warningLevel, 'normal');
    assert.equal(full.percent, 100);

    const healthy = computeAirMeterState(36, 100);
    assert.equal(healthy.warningLevel, 'normal');

    const warningEdge = computeAirMeterState(35, 100);
    assert.equal(warningEdge.warningLevel, 'warning');
    assert.equal(warningEdge.percent, 35);

    const warningMid = computeAirMeterState(20, 100);
    assert.equal(warningMid.warningLevel, 'warning');

    const criticalEdge = computeAirMeterState(15, 100);
    assert.equal(criticalEdge.warningLevel, 'critical');
    assert.equal(criticalEdge.percent, 15);

    const empty = computeAirMeterState(-5, 100);
    assert.equal(empty.warningLevel, 'critical');
    assert.equal(empty.ratio, 0);
});

test('computeHullMeterState handles standard and upgraded hull capacities cleanly', () => {
    // Standard 3-pip hull
    assert.equal(computeHullMeterState(3, 3).warningLevel, 'normal');
    assert.equal(computeHullMeterState(2, 3).warningLevel, 'warning');
    assert.equal(computeHullMeterState(1, 3).warningLevel, 'critical');
    assert.equal(computeHullMeterState(0, 3).warningLevel, 'critical');

    // Upgraded 6-pip hull (Tier 3 reinforced plating)
    assert.equal(computeHullMeterState(6, 6).warningLevel, 'normal');
    assert.equal(computeHullMeterState(4, 6).warningLevel, 'normal');
    assert.equal(computeHullMeterState(3, 6).warningLevel, 'warning');
    assert.equal(computeHullMeterState(2, 6).warningLevel, 'warning');
    assert.equal(computeHullMeterState(1, 6).warningLevel, 'critical');

    // Small 2-pip edge case must stay normal at full capacity
    assert.equal(computeHullMeterState(2, 2).warningLevel, 'normal');
    assert.equal(computeHullMeterState(1, 2).warningLevel, 'critical');
});
