import test from 'node:test';
import assert from 'node:assert/strict';
import { applyHudThemePreset, clampPanelOpacity, DEFAULT_HUD_CONFIG, getHudPanelSurfaceStyle, getHudThemePalette, HUD_THEME_LIST, isHudThemeId, sanitizeHudConfig, } from './hudTheme.js';
test('HUD theme registry exposes Deep-Sea Cyan, Retro CRT Phosphor Green, and Tactical Amber with distinct palettes', () => {
    assert.equal(HUD_THEME_LIST.length, 3);
    const ids = HUD_THEME_LIST.map((t) => t.id);
    assert.deepEqual(ids, ['deep-sea-cyan', 'crt-phosphor', 'tactical-amber']);
    const cyan = getHudThemePalette('deep-sea-cyan');
    const crt = getHudThemePalette('crt-phosphor');
    const amber = getHudThemePalette('tactical-amber');
    assert.notEqual(cyan.textAccent, crt.textAccent);
    assert.notEqual(crt.textAccent, amber.textAccent);
    assert.notEqual(cyan.panelRgb, amber.panelRgb);
    assert.ok(crt.textGlow.includes('rgba(57, 255, 122'), 'CRT theme should include subtle phosphor glow');
    assert.equal(cyan.textGlow, 'none');
});
test('sanitizeHudConfig validates malformed inputs and clamps panelOpacity safely', () => {
    assert.deepEqual(sanitizeHudConfig(null), DEFAULT_HUD_CONFIG);
    assert.deepEqual(sanitizeHudConfig('bad-data'), DEFAULT_HUD_CONFIG);
    const sanitized = sanitizeHudConfig({
        theme: 'invalid-theme',
        scanlines: 'yes',
        panelOpacity: 1.8,
        showObjectiveHint: false,
    });
    assert.equal(sanitized.theme, 'deep-sea-cyan');
    assert.equal(sanitized.scanlines, false);
    assert.equal(sanitized.panelOpacity, 0.98);
    assert.equal(sanitized.showObjectiveHint, false);
    assert.equal(clampPanelOpacity(0.1), 0.75);
    assert.equal(clampPanelOpacity(0.92), 0.92);
    assert.equal(isHudThemeId('crt-phosphor'), true);
    assert.equal(isHudThemeId('neon-pink'), false);
});
test('applyHudThemePreset switches theme cleanly and auto-configures scanlines for CRT mode', () => {
    const crt = applyHudThemePreset(DEFAULT_HUD_CONFIG, 'crt-phosphor');
    assert.equal(crt.theme, 'crt-phosphor');
    assert.equal(crt.scanlines, true);
    assert.equal(crt.panelOpacity, DEFAULT_HUD_CONFIG.panelOpacity);
    const amber = applyHudThemePreset(crt, 'tactical-amber');
    assert.equal(amber.theme, 'tactical-amber');
    assert.equal(amber.scanlines, false);
    const surface = getHudPanelSurfaceStyle({
        ...amber,
        panelOpacity: 0.94,
    });
    assert.ok(surface.background.includes('0.94'));
    assert.ok(surface.borderColor.includes('245, 158, 11'));
});
