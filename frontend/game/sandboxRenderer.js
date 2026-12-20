import { getCurrentState } from './physics.js';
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
            return m
                ? {
                      x: m.baseX - m.radius - 6,
                      y: m.baseY - m.radius - 6,
                      w: (m.radius + 6) * 2,
                      h: (m.radius + 6) * 2,
                  }
                : null;
        }
        case 'buoy': {
            const b = bp.buoys.find((x) => x.id === selection.id);
            return b
                ? {
                      x: b.x - b.radius - 5,
                      y: b.y - b.radius - 5,
                      w: (b.radius + 5) * 2,
                      h: (b.radius + 5) * 2,
                  }
                : null;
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
    return (
        kind === 'water' ||
        kind === 'current' ||
        kind === 'wall' ||
        kind === 'spike' ||
        kind === 'gate' ||
        kind === 'dock'
    );
}

/**
 * Computes smooth pulsing wave & expanding ring progress for builder grid hazard fields.
 */
export function computeHazardPulseState(elapsed = 0, phaseOffset = 0) {
    const safeTime = Number.isFinite(elapsed) ? elapsed : 0;
    const safeOffset = Number.isFinite(phaseOffset) ? phaseOffset : 0;
    const wave = 0.5 + 0.5 * Math.sin(safeTime * 3.4 + safeOffset);
    const rawRing = (safeTime * 0.72 + safeOffset / (Math.PI * 2)) % 1;
    const ringProgress = rawRing < 0 ? rawRing + 1 : rawRing;

    return {
        wave: Number(wave.toFixed(4)),
        ringProgress: Number(ringProgress.toFixed(4)),
        glowAlpha: Number((0.12 + wave * 0.22).toFixed(3)),
        borderAlpha: Number((0.46 + wave * 0.44).toFixed(3)),
        padPx: Number((5 + wave * 6).toFixed(2)),
    };
}

/**
 * Computes patrol corridor bounds and proximity danger radius for a naval mine on the builder grid.
 */
export function buildMinePatrolBounds(mine) {
    const ampX = Math.max(0, Number(mine?.patrolAmpX) || 0);
    const ampY = Math.max(0, Number(mine?.patrolAmpY) || 0);
    const radius = Math.max(8, Number(mine?.radius) || 17);
    const baseX = Number(mine?.baseX) || 0;
    const baseY = Number(mine?.baseY) || 0;

    return {
        minX: baseX - ampX,
        maxX: baseX + ampX,
        minY: baseY - ampY,
        maxY: baseY + ampY,
        ampX,
        ampY,
        dangerRadius: radius + 16,
    };
}

/**
 * Computes animated directional flow arrow descriptors for a water current zone on the builder grid.
 */
export function computeCurrentFlowArrowLayout(cur, elapsed = 0) {
    const safeTime = Number.isFinite(elapsed) ? elapsed : 0;
    const active = getCurrentState(cur, safeTime, 0);
    const rect = { x: active.x, y: active.y, w: active.w, h: active.h };

    if (active.whirlpool) {
        const cx = rect.x + rect.w * 0.5;
        const cy = rect.y + rect.h * 0.5;
        const rx = Math.max(18, rect.w * 0.34);
        const ry = Math.max(16, rect.h * 0.34);
        const swirlDirection = active.swirlDirection ?? 1;
        const count = 6;
        const arrows = [];

        for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2 + swirlDirection * safeTime * 1.45;
            const x = cx + Math.cos(angle) * rx;
            const y = cy + Math.sin(angle) * ry;
            const tx = -Math.sin(angle) * swirlDirection;
            const ty = Math.cos(angle) * swirlDirection;
            const tMag = Math.hypot(tx, ty) || 1;
            arrows.push({
                x: Number(x.toFixed(2)),
                y: Number(y.toFixed(2)),
                dx: Number((tx / tMag).toFixed(4)),
                dy: Number((ty / tMag).toFixed(4)),
                alpha: 0.85,
            });
        }

        return {
            rect,
            isWhirlpool: true,
            swirlDirection,
            dirX: 0,
            dirY: 0,
            speedMag: Math.round(Math.hypot(active.vx || 0, active.vy || 0)),
            reversingSoon: Boolean(active.reversingSoon),
            isReversing: Boolean(active.isReversing),
            arrows,
        };
    }

    const vx = Number(active.vx) || 0;
    const vy = Number(active.vy) || 0;
    const speedMag = Math.hypot(vx, vy);
    const dirX = speedMag > 0.01 ? vx / speedMag : 1;
    const dirY = speedMag > 0.01 ? vy / speedMag : 0;

    const spacingX = 64;
    const spacingY = 44;
    const scrollSpeed = Math.max(36, Math.min(180, speedMag * 0.55));
    const spanX = Math.max(spacingX, rect.w + spacingX);
    const spanY = Math.max(spacingY, rect.h + spacingY);
    const cols = Math.max(1, Math.ceil(rect.w / spacingX) + 1);
    const rows = Math.max(1, Math.ceil(rect.h / spacingY) + 1);
    const margin = 10;
    const arrows = [];

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const rawX =
                (((c * spacingX + dirX * safeTime * scrollSpeed + r * 20) % spanX) + spanX) %
                    spanX -
                spacingX * 0.4;
            const rawY =
                (((r * spacingY + dirY * safeTime * scrollSpeed) % spanY) + spanY) % spanY -
                spacingY * 0.4;
            const x = rect.x + rawX;
            const y = rect.y + rawY;

            if (
                x < rect.x + margin ||
                x > rect.x + rect.w - margin ||
                y < rect.y + margin ||
                y > rect.y + rect.h - margin
            ) {
                continue;
            }

            // Fade smoothly near zone entry/exit edges
            const edgeDist = Math.min(
                x - rect.x,
                rect.x + rect.w - x,
                y - rect.y,
                rect.y + rect.h - y
            );
            const alpha = Number(Math.max(0.32, Math.min(0.92, edgeDist / 24)).toFixed(3));
            arrows.push({
                x: Number(x.toFixed(2)),
                y: Number(y.toFixed(2)),
                dx: Number(dirX.toFixed(4)),
                dy: Number(dirY.toFixed(4)),
                alpha,
            });
        }
    }

    return {
        rect,
        isWhirlpool: false,
        swirlDirection: 1,
        dirX: Number(dirX.toFixed(4)),
        dirY: Number(dirY.toFixed(4)),
        speedMag: Math.round(speedMag),
        reversingSoon: Boolean(active.reversingSoon),
        isReversing: Boolean(active.isReversing),
        arrows,
    };
}

function drawDirectionalFlowArrow(ctx, x, y, dx, dy, shaftLen, headSize) {
    const px = -dy;
    const py = dx;
    const tailX = x - dx * (shaftLen * 0.55);
    const tailY = y - dy * (shaftLen * 0.55);
    const tipX = x + dx * (shaftLen * 0.55);
    const tipY = y + dy * (shaftLen * 0.55);
    const baseX = tipX - dx * headSize;
    const baseY = tipY - dy * headSize;

    // Shaft
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(baseX, baseY);
    ctx.stroke();

    // Filled sharp arrowhead
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(baseX + px * (headSize * 0.58), baseY + py * (headSize * 0.58));
    ctx.lineTo(baseX - px * (headSize * 0.58), baseY - py * (headSize * 0.58));
    ctx.closePath();
    ctx.fill();
}

function drawBuilderCurrentFlowOverlay(ctx, cur, elapsed) {
    const layout = computeCurrentFlowArrowLayout(cur, elapsed);
    const { rect } = layout;

    let strokeColor = '#67E8F9';
    let badgeTint = 'rgba(10, 42, 60, 0.86)';
    if (layout.reversingSoon) {
        strokeColor = '#FFB84D';
        badgeTint = 'rgba(54, 30, 8, 0.88)';
    } else if (layout.isWhirlpool) {
        strokeColor = '#38BDF8';
    } else if (layout.dirX < -0.25) {
        strokeColor = '#FBBF24';
        badgeTint = 'rgba(46, 30, 8, 0.86)';
    } else if (layout.dirY < -0.3) {
        strokeColor = '#2EE6A6';
        badgeTint = 'rgba(9, 44, 38, 0.86)';
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
    ctx.clip();

    // Animated directional grid flow arrows
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const arrow of layout.arrows) {
        ctx.globalAlpha = arrow.alpha;
        ctx.strokeStyle = strokeColor;
        ctx.fillStyle = strokeColor;
        drawDirectionalFlowArrow(ctx, arrow.x, arrow.y, arrow.dx, arrow.dy, 22, 7.5);
    }

    // Center flow vector readout chip when current is large enough
    if (rect.w >= 72 && rect.h >= 40) {
        ctx.globalAlpha = 0.94;
        const cx = rect.x + rect.w * 0.5;
        const cy = rect.y + rect.h * 0.5;
        const tag = layout.isWhirlpool
            ? `${layout.swirlDirection > 0 ? '↻' : '↺'} VORTEX`
            : `${layout.speedMag} px/s${cur.reversePeriod ? ' ⇄' : ''}`;
        ctx.font = '700 10px "JetBrains Mono", monospace';
        const textW = ctx.measureText(tag).width;
        const chipW = textW + (layout.isWhirlpool ? 14 : 30);
        const chipH = 18;

        ctx.fillStyle = badgeTint;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(cx - chipW * 0.5, cy - chipH * 0.5, chipW, chipH, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#F4F9FC';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        if (!layout.isWhirlpool) {
            ctx.strokeStyle = strokeColor;
            ctx.fillStyle = strokeColor;
            drawDirectionalFlowArrow(
                ctx,
                cx - chipW * 0.5 + 11,
                cy,
                layout.dirX,
                layout.dirY,
                11,
                4.5
            );
            ctx.fillStyle = '#F4F9FC';
            ctx.fillText(tag, cx - chipW * 0.5 + 22, cy + 0.5);
        } else {
            ctx.textAlign = 'center';
            ctx.fillText(tag, cx, cy + 0.5);
        }
    }

    ctx.restore();
}

function drawSpikeHazardField(ctx, sp, elapsed, index) {
    const pulse = computeHazardPulseState(elapsed, index * 0.95);
    const pad = pulse.padPx;
    const fx = sp.x - (sp.orientation === 'left' ? pad : 4);
    const fy = sp.y - (sp.orientation === 'up' ? pad : 4);
    const fw = sp.w + (sp.orientation === 'left' || sp.orientation === 'right' ? pad + 4 : 8);
    const fh = sp.h + (sp.orientation === 'up' || sp.orientation === 'down' ? pad + 4 : 8);

    ctx.save();
    // Pulsing danger zone glow
    ctx.fillStyle = `rgba(239, 71, 111, ${pulse.glowAlpha})`;
    ctx.fillRect(fx, fy, fw, fh);

    // Marching dashed hazard perimeter
    ctx.strokeStyle = `rgba(255, 92, 138, ${pulse.borderAlpha})`;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -elapsed * 22;
    ctx.strokeRect(fx, fy, fw, fh);
    ctx.setLineDash([]);

    // Pulsing directional danger triangles outside the spike edge
    const dirX = sp.orientation === 'right' ? 1 : sp.orientation === 'left' ? -1 : 0;
    const dirY = sp.orientation === 'down' ? 1 : sp.orientation === 'up' ? -1 : 0;
    const isHoriz = dirY !== 0;
    const span = isHoriz ? sp.w : sp.h;
    const markers = Math.max(1, Math.min(5, Math.floor(span / 38)));
    ctx.fillStyle = `rgba(255, 138, 165, ${(0.55 + pulse.wave * 0.45).toFixed(3)})`;
    for (let i = 0; i < markers; i++) {
        const frac = (i + 0.5) / markers;
        const mx = isHoriz
            ? sp.x + sp.w * frac
            : sp.x + (dirX > 0 ? sp.w + 4 + pulse.wave * 4 : -4 - pulse.wave * 4);
        const my = isHoriz
            ? sp.y + (dirY > 0 ? sp.h + 4 + pulse.wave * 4 : -4 - pulse.wave * 4)
            : sp.y + sp.h * frac;
        const px = -dirY;
        const py = dirX;
        ctx.beginPath();
        ctx.moveTo(mx + dirX * 5, my + dirY * 5);
        ctx.lineTo(mx - dirX * 3 + px * 4, my - dirY * 3 + py * 4);
        ctx.lineTo(mx - dirX * 3 - px * 4, my - dirY * 3 - py * 4);
        ctx.closePath();
        ctx.fill();
    }
    ctx.restore();
}

function drawMineHazardField(ctx, mine, elapsed, index) {
    const pulse = computeHazardPulseState(elapsed, index * 1.15);
    const bounds = buildMinePatrolBounds(mine);

    ctx.save();
    // Patrol corridor envelope when mine oscillates along X or Y
    if (bounds.ampX > 0 || bounds.ampY > 0) {
        const corridorW = Math.max(bounds.dangerRadius * 2, bounds.maxX - bounds.minX + bounds.dangerRadius * 1.5);
        const corridorH = Math.max(bounds.dangerRadius * 2, bounds.maxY - bounds.minY + bounds.dangerRadius * 1.5);
        const cx = mine.baseX - corridorW * 0.5;
        const cy = mine.baseY - corridorH * 0.5;

        ctx.fillStyle = `rgba(239, 71, 111, ${(pulse.glowAlpha * 0.45).toFixed(3)})`;
        ctx.beginPath();
        ctx.roundRect(cx, cy, corridorW, corridorH, Math.min(corridorW, corridorH) * 0.48);
        ctx.fill();

        ctx.strokeStyle = `rgba(255, 107, 142, ${(pulse.borderAlpha * 0.8).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 5]);
        ctx.lineDashOffset = -elapsed * 18;
        ctx.beginPath();
        ctx.moveTo(bounds.minX, bounds.minY);
        ctx.lineTo(bounds.maxX, bounds.maxY);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    // Breathing hazard aura around mine anchor
    const auraR = bounds.dangerRadius + pulse.wave * 5;
    const grad = ctx.createRadialGradient(
        mine.baseX,
        mine.baseY,
        mine.radius * 0.6,
        mine.baseX,
        mine.baseY,
        auraR
    );
    grad.addColorStop(0, `rgba(239, 71, 111, ${(pulse.glowAlpha * 0.85).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(239, 71, 111, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(mine.baseX, mine.baseY, auraR, 0, Math.PI * 2);
    ctx.fill();

    // Two staggered expanding radar hazard pulse rings
    for (let rIdx = 0; rIdx < 2; rIdx++) {
        const p = (pulse.ringProgress + rIdx * 0.5) % 1;
        const ringR = mine.radius + 4 + p * 24;
        const ringAlpha = (1 - p) * 0.72;
        ctx.strokeStyle = `rgba(255, 92, 138, ${ringAlpha.toFixed(3)})`;
        ctx.lineWidth = 1.8 - p * 0.8;
        ctx.beginPath();
        ctx.arc(mine.baseX, mine.baseY, ringR, 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.restore();
}

export function renderEditorOverlay(
    ctx,
    bp,
    selection,
    draftRect,
    draftColor,
    vp,
    elapsed = 0,
    options = {}
) {
    const { scale, offsetX, offsetY } = vp;
    const showGridOverlays = options.showGridOverlays !== false;
    const draftTool = options.draftTool ?? null;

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

    // Builder Grid Overlays: Water-current directional flow arrows & pulsing hazard fields
    if (showGridOverlays) {
        for (const cur of bp.currents ?? []) {
            drawBuilderCurrentFlowOverlay(ctx, cur, elapsed);
        }
        const spikes = bp.spikes ?? [];
        for (let i = 0; i < spikes.length; i++) {
            drawSpikeHazardField(ctx, spikes[i], elapsed, i);
        }
        const mines = bp.mines ?? [];
        for (let i = 0; i < mines.length; i++) {
            drawMineHazardField(ctx, mines[i], elapsed, i);
        }
    }

    // Drag-to-place ghost rectangle preview (with live flow arrows or hazard field preview)
    if (draftRect && draftRect.w > 4 && draftRect.h > 4) {
        ctx.fillStyle = `${draftColor}28`;
        ctx.fillRect(draftRect.x, draftRect.y, draftRect.w, draftRect.h);

        if (showGridOverlays && draftTool === 'current') {
            drawBuilderCurrentFlowOverlay(
                ctx,
                {
                    id: 'draft-current',
                    x: draftRect.x,
                    y: draftRect.y,
                    w: draftRect.w,
                    h: draftRect.h,
                    vx: 135,
                    vy: 0,
                },
                elapsed
            );
        } else if (showGridOverlays && draftTool === 'spike') {
            const vertical = draftRect.h > draftRect.w * 1.4;
            drawSpikeHazardField(
                ctx,
                {
                    id: 'draft-spike',
                    x: draftRect.x,
                    y: draftRect.y,
                    w: draftRect.w,
                    h: draftRect.h,
                    orientation: vertical ? 'right' : 'up',
                },
                elapsed,
                0
            );
        }

        ctx.strokeStyle = draftColor;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(draftRect.x, draftRect.y, draftRect.w, draftRect.h);
        ctx.setLineDash([]);
        ctx.fillStyle = '#F4F9FC';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(
            `${Math.round(draftRect.w)}×${Math.round(draftRect.h)}`,
            draftRect.x + 6,
            Math.max(16, draftRect.y - 6)
        );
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
