import { SANDBOX_GRID } from './sandbox.js';
import { WORLD_HEIGHT, WORLD_WIDTH } from './types.js';
export function getSelectionRect(bp, selection) {
    if (!selection)
        return null;
    switch (selection.kind) {
        case 'water':
            return bp.waterZones.find((z) => z.id === selection.id) ?? null;
        case 'current':
            return bp.currents.find((c) => c.id === selection.id) ?? null;
        case 'switch':
            return bp.switches.find((s) => s.id === selection.id) ?? null;
        case 'gate':
            return bp.gates.find((g) => g.id === selection.id) ?? null;
        case 'spike':
            return bp.spikes.find((sp) => sp.id === selection.id) ?? null;
        case 'wall':
            return bp.walls.find((w) => w.id === selection.id) ?? null;
        case 'mine': {
            const m = bp.mines.find((x) => x.id === selection.id);
            return m ? { x: m.baseX - m.radius - 6, y: m.baseY - m.radius - 6, w: (m.radius + 6) * 2, h: (m.radius + 6) * 2 } : null;
        }
        case 'buoy': {
            const b = bp.buoys.find((x) => x.id === selection.id);
            return b ? { x: b.x - b.radius - 5, y: b.y - b.radius - 5, w: (b.radius + 5) * 2, h: (b.radius + 5) * 2 } : null;
        }
        case 'core':
            return { x: bp.coreSpawn.x - 28, y: bp.coreSpawn.y - 28, w: 56, h: 56 };
        case 'anchor':
            return bp.hasAnchorPod
                ? { x: bp.anchorSpawn.x - 26, y: bp.anchorSpawn.y - 26, w: 52, h: 52 }
                : null;
        case 'dock':
            return bp.dock;
    }
}
export function isResizableKind(kind) {
    return (kind === 'water' ||
        kind === 'current' ||
        kind === 'wall' ||
        kind === 'spike' ||
        kind === 'gate' ||
        kind === 'dock');
}
export function renderEditorOverlay(ctx, bp, selection, draftRect, draftColor, vp) {
    const { scale, offsetX, offsetY } = vp;
    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);
    // Subtle blueprint snap grid (20px minor, 100px major)
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(155, 224, 248, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 40; x < WORLD_WIDTH - 20; x += SANDBOX_GRID) {
        if (x % 100 === 0)
            continue;
        ctx.moveTo(x, 20);
        ctx.lineTo(x, WORLD_HEIGHT - 20);
    }
    for (let y = 40; y < WORLD_HEIGHT - 20; y += SANDBOX_GRID) {
        if (y % 100 === 0)
            continue;
        ctx.moveTo(20, y);
        ctx.lineTo(WORLD_WIDTH - 20, y);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(155, 224, 248, 0.13)';
    ctx.lineWidth = 1;
    for (let x = 100; x < WORLD_WIDTH; x += 100) {
        ctx.moveTo(x, 20);
        ctx.lineTo(x, WORLD_HEIGHT - 20);
    }
    for (let y = 100; y < WORLD_HEIGHT; y += 100) {
        ctx.moveTo(20, y);
        ctx.lineTo(WORLD_WIDTH - 20, y);
    }
    ctx.stroke();
    // Drag-to-place ghost rectangle preview
    if (draftRect && draftRect.w > 4 && draftRect.h > 4) {
        ctx.fillStyle = `${draftColor}28`;
        ctx.fillRect(draftRect.x, draftRect.y, draftRect.w, draftRect.h);
        ctx.strokeStyle = draftColor;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(draftRect.x, draftRect.y, draftRect.w, draftRect.h);
        ctx.setLineDash([]);
        ctx.fillStyle = '#F4F9FC';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`${Math.round(draftRect.w)}×${Math.round(draftRect.h)}`, draftRect.x + 6, Math.max(16, draftRect.y - 6));
    }
    // Active selection frame + resize corner handle
    const selRect = getSelectionRect(bp, selection);
    if (selRect && selection) {
        ctx.strokeStyle = '#FFD166';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([7, 4]);
        ctx.strokeRect(selRect.x - 3, selRect.y - 3, selRect.w + 6, selRect.h + 6);
        ctx.setLineDash([]);
        if (isResizableKind(selection.kind)) {
            const hx = selRect.x + selRect.w;
            const hy = selRect.y + selRect.h;
            ctx.fillStyle = '#FFD166';
            ctx.strokeStyle = '#07131D';
            ctx.lineWidth = 2;
            ctx.fillRect(hx - 6, hy - 6, 12, 12);
            ctx.strokeRect(hx - 6, hy - 6, 12, 12);
        }
    }
    ctx.restore();
}
