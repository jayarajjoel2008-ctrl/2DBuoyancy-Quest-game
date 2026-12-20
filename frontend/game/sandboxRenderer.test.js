import test from 'node:test';
import assert from 'node:assert/strict';
import { createBrineLockTemplate } from './sandbox.js';
import {
    buildMinePatrolBounds,
    computeCurrentFlowArrowLayout,
    computeHazardPulseState,
    renderEditorOverlay,
} from './sandboxRenderer.js';

function createStubCanvasContext() {
    const calls = [];
    const noop = (name) => (...args) => calls.push({ name, args });
    return {
        calls,
        save: noop('save'),
        restore: noop('restore'),
        translate: noop('translate'),
        scale: noop('scale'),
        beginPath: noop('beginPath'),
        closePath: noop('closePath'),
        moveTo: noop('moveTo'),
        lineTo: noop('lineTo'),
        rect: noop('rect'),
        roundRect: noop('roundRect'),
        arc: noop('arc'),
        fillRect: noop('fillRect'),
        strokeRect: noop('strokeRect'),
        fill: noop('fill'),
        stroke: noop('stroke'),
        clip: noop('clip'),
        setLineDash: noop('setLineDash'),
        fillText: noop('fillText'),
        measureText: (text) => ({ width: String(text).length * 6.5 }),
        createRadialGradient: () => ({
            addColorStop: () => {},
        }),
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        lineCap: 'butt',
        lineJoin: 'miter',
        lineDashOffset: 0,
        globalAlpha: 1,
        font: '',
        textAlign: 'left',
        textBaseline: 'alphabetic',
    };
}

test('computeHazardPulseState produces bounded oscillating pulse and expanding ring progress', () => {
    const samples = [0, 0.25, 0.5, 0.9, 1.4].map((t) => computeHazardPulseState(t, 0));
    for (const s of samples) {
        assert.ok(s.wave >= 0 && s.wave <= 1);
        assert.ok(s.ringProgress >= 0 && s.ringProgress < 1);
        assert.ok(s.glowAlpha >= 0.12 && s.glowAlpha <= 0.35);
        assert.ok(s.borderAlpha >= 0.45 && s.borderAlpha <= 0.91);
        assert.ok(s.padPx >= 5 && s.padPx <= 11);
    }
    assert.notEqual(samples[0].ringProgress, samples[1].ringProgress);
    assert.notEqual(samples[0].wave, samples[2].wave);
});

test('buildMinePatrolBounds computes accurate patrol envelope and danger radius', () => {
    const stationary = buildMinePatrolBounds({ baseX: 400, baseY: 300, radius: 17 });
    assert.equal(stationary.minX, 400);
    assert.equal(stationary.maxX, 400);
    assert.equal(stationary.dangerRadius, 33);

    const patrolling = buildMinePatrolBounds({
        baseX: 500,
        baseY: 320,
        radius: 20,
        patrolAmpX: 30,
        patrolAmpY: 45,
    });
    assert.equal(patrolling.minX, 470);
    assert.equal(patrolling.maxX, 530);
    assert.equal(patrolling.minY, 275);
    assert.equal(patrolling.maxY, 365);
    assert.equal(patrolling.dangerRadius, 36);
});

test('computeCurrentFlowArrowLayout emits animated directional flow arrows for linear and whirlpool currents', () => {
    const linear = {
        id: 'cur-1',
        x: 100,
        y: 200,
        w: 240,
        h: 120,
        vx: 140,
        vy: 0,
    };
    const frame0 = computeCurrentFlowArrowLayout(linear, 0);
    const frame1 = computeCurrentFlowArrowLayout(linear, 0.5);

    assert.equal(frame0.isWhirlpool, false);
    assert.equal(frame0.dirX, 1);
    assert.equal(frame0.dirY, 0);
    assert.equal(frame0.speedMag, 140);
    assert.ok(frame0.arrows.length >= 3);

    for (const a of frame0.arrows) {
        assert.ok(a.x >= linear.x && a.x <= linear.x + linear.w);
        assert.ok(a.y >= linear.y && a.y <= linear.y + linear.h);
        assert.equal(a.dx, 1);
        assert.equal(a.dy, 0);
    }
    assert.notDeepEqual(frame0.arrows, frame1.arrows, 'Flow arrows should animate across elapsed time');

    const vortex = {
        id: 'cur-vortex',
        x: 300,
        y: 180,
        w: 180,
        h: 180,
        vx: 80,
        vy: 0,
        whirlpool: true,
        swirlDirection: -1,
    };
    const vortexLayout = computeCurrentFlowArrowLayout(vortex, 0.4);
    assert.equal(vortexLayout.isWhirlpool, true);
    assert.equal(vortexLayout.swirlDirection, -1);
    assert.equal(vortexLayout.arrows.length, 6);
});

test('renderEditorOverlay draws builder grid, current flow arrows, and pulsing hazard fields without errors', () => {
    const base = createBrineLockTemplate();
    const bp = {
        ...base,
        mines: [
            ...base.mines,
            {
                id: 'test-mine-1',
                anchorX: 480,
                anchorY: 680,
                baseX: 480,
                baseY: 320,
                radius: 17,
                patrolAmpX: 0,
                patrolAmpY: 36,
                patrolSpeed: 1.4,
                patrolPhase: 0,
            },
        ],
    };
    const ctx = createStubCanvasContext();
    const vp = { scale: 1, offsetX: 0, offsetY: 0 };

    renderEditorOverlay(
        ctx,
        bp,
        { kind: 'current', id: bp.currents[0]?.id ?? 'cur' },
        { x: 200, y: 200, w: 180, h: 100 },
        '#2EE6A6',
        vp,
        1.25,
        { draftTool: 'current', showGridOverlays: true }
    );

    assert.ok(ctx.calls.some((c) => c.name === 'arc'), 'Should draw circular hazard pulse rings for mines');
    assert.ok(ctx.calls.some((c) => c.name === 'fill'), 'Should draw filled arrowheads and hazard danger fields');
    assert.ok(ctx.calls.some((c) => c.name === 'strokeRect'), 'Should draw grid/hazard/selection frames');

    // Verify showGridOverlays: false still renders grid cleanly
    const ctxDisabled = createStubCanvasContext();
    renderEditorOverlay(ctxDisabled, bp, null, null, '#FFD166', vp, 1.25, {
        showGridOverlays: false,
    });
    assert.equal(ctxDisabled.calls.some((c) => c.name === 'arc'), false);
});
