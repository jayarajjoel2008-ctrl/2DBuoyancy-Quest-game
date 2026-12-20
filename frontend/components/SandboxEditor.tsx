import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CustomExpedition } from '../game/expedition';
import { clampParAir, clampParTime, ExpeditionMedalRecord } from '../game/medals';
import { ParticlePool } from '../game/particles';
import { createWorldFromConfig } from '../game/physics';
import { computeViewportTransform, renderGame, ViewportTransform } from '../game/renderer';
import {
  clampWorldX,
  clampWorldY,
  compileSandboxBlueprint,
  createBlankTemplate,
  makeId,
  SANDBOX_TEMPLATES,
  SandboxBlueprint,
  SandboxSelection,
  SandboxTool,
  snapToGrid,
  validateSandboxBlueprint,
} from '../game/sandbox';
import {
  getSelectionRect,
  isResizableKind,
  renderEditorOverlay,
} from '../game/sandboxRenderer';
import { CampaignCreatorPanel } from './CampaignCreatorPanel';
import {
  CurrentZone,
  GateConfig,
  Rect,
  SpikeHazardConfig,
  SpikeOrientation,
  SwitchConfig,
  WaterZoneConfig,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../game/types';

interface SandboxEditorProps {
  activeTab: 'builder' | 'campaigns';
  onChangeTab: (tab: 'builder' | 'campaigns') => void;
  blueprint: SandboxBlueprint;
  savedBlueprints: SandboxBlueprint[];
  onChangeBlueprint: (next: SandboxBlueprint) => void;
  onSaveBlueprint: (bp: SandboxBlueprint) => void;
  onLoadBlueprint: (bp: SandboxBlueprint) => void;
  onDeleteBlueprint: (id: string) => void;
  onTestLevel: (bp: SandboxBlueprint) => void;
  expedition: CustomExpedition;
  savedExpeditions: CustomExpedition[];
  expeditionMedals: Record<string, ExpeditionMedalRecord>;
  onChangeExpedition: (next: CustomExpedition) => void;
  onSaveExpedition: (exp: CustomExpedition) => void;
  onSelectExpedition: (exp: CustomExpedition) => void;
  onDeleteExpedition: (id: string) => void;
  onPlayExpedition: (exp: CustomExpedition, library: SandboxBlueprint[]) => void;
  onExitToTitle: () => void;
}

interface ToolDef {
  id: SandboxTool;
  label: string;
  hint: string;
  color: string;
  group: 'Edit' | 'Fluids' | 'Mechanisms' | 'Hazards' | 'Spawns';
}

const TOOLS: ToolDef[] = [
  { id: 'select', label: 'Select / Move', hint: 'Click to select, drag to move, drag gold corner to resize', color: '#FFD166', group: 'Edit' },
  { id: 'water', label: 'Water Zone', hint: 'Drag to place a custom-density water basin (Fresh, Brine, Aerated)', color: '#5AD6F5', group: 'Fluids' },
  { id: 'current', label: 'Current', hint: 'Drag to place a directional, oscillating, or reversing water current', color: '#2EE6A6', group: 'Fluids' },
  { id: 'weight_plate', label: 'Weight Switch', hint: 'Click to place a floor weight plate triggered by heavy ballast', color: '#E5A135', group: 'Mechanisms' },
  { id: 'buoyancy_valve', label: 'Valve Switch', hint: 'Click to place an overhead buoyancy valve triggered by floating ballast', color: '#F2C14E', group: 'Mechanisms' },
  { id: 'gate', label: 'Hydraulic Gate', hint: 'Drag or click to place a sliding bulkhead gate controlled by switches', color: '#C99B4E', group: 'Mechanisms' },
  { id: 'wall', label: 'Steel Wall', hint: 'Drag to place solid structural masonry bulkheads', color: '#7D9AB0', group: 'Mechanisms' },
  { id: 'spike', label: 'Hazard Spikes', hint: 'Drag or click to place crimson-tipped hull-breaching spikes', color: '#EF476F', group: 'Hazards' },
  { id: 'mine', label: 'Naval Mine', hint: 'Click to place a tethered contact mine', color: '#FF6B8E', group: 'Hazards' },
  { id: 'buoy', label: 'Bonus Buoy', hint: 'Click to place a collectible brass score buoy', color: '#FFD166', group: 'Spawns' },
  { id: 'core', label: 'Core Pod [1]', hint: 'Click to move Core Pod [1] starting position', color: '#F5C76B', group: 'Spawns' },
  { id: 'anchor', label: 'Anchor Pod [2]', hint: 'Click to enable & place secondary Anchor Pod [2]', color: '#9CB8C9', group: 'Spawns' },
  { id: 'dock', label: 'Extract Dock', hint: 'Click to reposition the emerald extraction dock', color: '#2EE6A6', group: 'Spawns' },
];

const DRAG_TOOLS = new Set<SandboxTool>(['water', 'current', 'wall', 'spike', 'gate']);

function pointInRect(px: number, py: number, r: Rect, pad = 4): boolean {
  return px >= r.x - pad && px <= r.x + r.w + pad && py >= r.y - pad && py <= r.y + r.h + pad;
}

function hitTestBlueprint(bp: SandboxBlueprint, x: number, y: number): SandboxSelection | null {
  if (Math.hypot(x - bp.coreSpawn.x, y - bp.coreSpawn.y) <= 28) {
    return { kind: 'core', id: 'core' };
  }
  if (bp.hasAnchorPod && Math.hypot(x - bp.anchorSpawn.x, y - bp.anchorSpawn.y) <= 26) {
    return { kind: 'anchor', id: 'anchor' };
  }
  for (let i = bp.mines.length - 1; i >= 0; i--) {
    const m = bp.mines[i];
    if (Math.hypot(x - m.baseX, y - m.baseY) <= m.radius + 10) {
      return { kind: 'mine', id: m.id };
    }
  }
  for (let i = bp.buoys.length - 1; i >= 0; i--) {
    const b = bp.buoys[i];
    if (Math.hypot(x - b.x, y - b.y) <= b.radius + 10) {
      return { kind: 'buoy', id: b.id };
    }
  }
  for (let i = bp.switches.length - 1; i >= 0; i--) {
    if (pointInRect(x, y, bp.switches[i], 8)) {
      return { kind: 'switch', id: bp.switches[i].id };
    }
  }
  for (let i = bp.spikes.length - 1; i >= 0; i--) {
    if (pointInRect(x, y, bp.spikes[i], 6)) {
      return { kind: 'spike', id: bp.spikes[i].id };
    }
  }
  for (let i = bp.gates.length - 1; i >= 0; i--) {
    if (pointInRect(x, y, bp.gates[i], 6)) {
      return { kind: 'gate', id: bp.gates[i].id };
    }
  }
  for (let i = bp.walls.length - 1; i >= 0; i--) {
    if (pointInRect(x, y, bp.walls[i], 4)) {
      return { kind: 'wall', id: bp.walls[i].id };
    }
  }
  if (pointInRect(x, y, bp.dock, 4)) {
    return { kind: 'dock', id: 'dock' };
  }
  for (let i = bp.currents.length - 1; i >= 0; i--) {
    if (pointInRect(x, y, bp.currents[i], 2)) {
      return { kind: 'current', id: bp.currents[i].id };
    }
  }
  for (let i = bp.waterZones.length - 1; i >= 0; i--) {
    if (pointInRect(x, y, bp.waterZones[i], 0)) {
      return { kind: 'water', id: bp.waterZones[i].id };
    }
  }
  return null;
}

export function SandboxEditor({
  activeTab,
  onChangeTab,
  blueprint,
  savedBlueprints,
  onChangeBlueprint,
  onSaveBlueprint,
  onLoadBlueprint,
  onDeleteBlueprint,
  onTestLevel,
  expedition,
  savedExpeditions,
  expeditionMedals,
  onChangeExpedition,
  onSaveExpedition,
  onSelectExpedition,
  onDeleteExpedition,
  onPlayExpedition,
  onExitToTitle,
}: SandboxEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const vpRef = useRef<ViewportTransform>(computeViewportTransform(900, 540));
  const emptyParticlesRef = useRef(new ParticlePool(1));

  const [tool, setTool] = useState<SandboxTool>('select');
  const [selection, setSelection] = useState<SandboxSelection | null>(null);
  const [showSavedMenu, setShowSavedMenu] = useState(false);
  const [saveBanner, setSaveBanner] = useState(false);
  const [cursorWorld, setCursorWorld] = useState<{ x: number; y: number } | null>(null);
  const [draftRect, setDraftRect] = useState<Rect | null>(null);
  const [showGridOverlays, setShowGridOverlays] = useState(true);

  const blueprintRef = useRef(blueprint);
  blueprintRef.current = blueprint;
  const selectionRef = useRef(selection);
  selectionRef.current = selection;
  const draftRectRef = useRef(draftRect);
  draftRectRef.current = draftRect;
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const showGridOverlaysRef = useRef(showGridOverlays);
  showGridOverlaysRef.current = showGridOverlays;

  const dragStateRef = useRef<
    | null
    | { mode: 'draw'; startX: number; startY: number }
    | {
        mode: 'move';
        sel: SandboxSelection;
        offsetX: number;
        offsetY: number;
      }
    | {
        mode: 'resize';
        sel: SandboxSelection;
        originX: number;
        originY: number;
      }
  >(null);

  const compiledPreview = useMemo(() => {
    const cfg = compileSandboxBlueprint(blueprint);
    return createWorldFromConfig(cfg, -1);
  }, [blueprint]);

  const previewWorldRef = useRef(compiledPreview);
  previewWorldRef.current = compiledPreview;

  const warnings = useMemo(() => validateSandboxBlueprint(blueprint), [blueprint]);

  const deleteSelected = useCallback(() => {
    const sel = selectionRef.current;
    if (!sel) return;
    if (sel.kind === 'core' || sel.kind === 'dock') return;
    const bp = blueprintRef.current;
    let next: SandboxBlueprint = bp;
    switch (sel.kind) {
      case 'water':
        next = { ...bp, waterZones: bp.waterZones.filter((z) => z.id !== sel.id) };
        break;
      case 'current':
        next = { ...bp, currents: bp.currents.filter((c) => c.id !== sel.id) };
        break;
      case 'switch':
        next = { ...bp, switches: bp.switches.filter((s) => s.id !== sel.id) };
        break;
      case 'gate':
        next = { ...bp, gates: bp.gates.filter((g) => g.id !== sel.id) };
        break;
      case 'spike':
        next = { ...bp, spikes: bp.spikes.filter((sp) => sp.id !== sel.id) };
        break;
      case 'wall':
        next = { ...bp, walls: bp.walls.filter((w) => w.id !== sel.id) };
        break;
      case 'mine':
        next = { ...bp, mines: bp.mines.filter((m) => m.id !== sel.id) };
        break;
      case 'buoy':
        next = { ...bp, buoys: bp.buoys.filter((b) => b.id !== sel.id) };
        break;
      case 'anchor':
        next = { ...bp, hasAnchorPod: false };
        break;
    }
    setSelection(null);
    onChangeBlueprint(next);
  }, [onChangeBlueprint]);

  // Keyboard shortcuts (Delete/Backspace removes selected element; Escape returns to Select)
  useEffect(() => {
    if (activeTab !== 'builder') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelected();
      } else if (e.key === 'Escape') {
        setTool('select');
        setSelection(null);
        setShowSavedMenu(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, deleteSelected]);

  // Live preview render loop (renders animated water waves, current chevrons, & blueprint grid)
  useEffect(() => {
    if (activeTab !== 'builder') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId: number | null = null;
    let frameTimerId: number | null = null;
    let lastTime = performance.now();
    let animElapsed = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      const w = parent ? parent.clientWidth : 900;
      const h = parent ? parent.clientHeight : 540;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      vpRef.current = computeViewportTransform(w, h);
    };

    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      animElapsed += dt;

      const world = previewWorldRef.current;
      world.elapsed = animElapsed;

      const t0 = performance.now();
      renderGame(ctx, world, emptyParticlesRef.current, vpRef.current, false);
      const activeToolMeta = TOOLS.find((t) => t.id === toolRef.current);
      renderEditorOverlay(
        ctx,
        blueprintRef.current,
        selectionRef.current,
        draftRectRef.current,
        activeToolMeta?.color ?? '#FFD166',
        vpRef.current,
        animElapsed,
        {
          draftTool: toolRef.current,
          showGridOverlays: showGridOverlaysRef.current,
        }
      );
      const elapsedMs = performance.now() - t0;

      if (elapsedMs > 10) {
        frameTimerId = window.setTimeout(() => {
          frameTimerId = null;
          rafId = requestAnimationFrame(tick);
        }, 28);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (frameTimerId !== null) window.clearTimeout(frameTimerId);
      ro.disconnect();
    };
  }, [activeTab]);

  const toWorldPoint = (clientX: number, clientY: number): { x: number; y: number } => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const vp = vpRef.current;
    return {
      x: (clientX - rect.left - vp.offsetX) / vp.scale,
      y: (clientY - rect.top - vp.offsetY) / vp.scale,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setShowSavedMenu(false);
    const pt = toWorldPoint(e.clientX, e.clientY);
    if (pt.x < 0 || pt.x > WORLD_WIDTH || pt.y < 0 || pt.y > WORLD_HEIGHT) return;

    const bp = blueprint;

    if (tool === 'select') {
      // Check resize handle on current selection first
      const currentRect = getSelectionRect(bp, selection);
      if (selection && currentRect && isResizableKind(selection.kind)) {
        const hx = currentRect.x + currentRect.w;
        const hy = currentRect.y + currentRect.h;
        if (Math.hypot(pt.x - hx, pt.y - hy) <= 14) {
          dragStateRef.current = {
            mode: 'resize',
            sel: selection,
            originX: currentRect.x,
            originY: currentRect.y,
          };
          return;
        }
      }

      const hit = hitTestBlueprint(bp, pt.x, pt.y);
      setSelection(hit);
      if (hit) {
        const hitRect = getSelectionRect(bp, hit);
        dragStateRef.current = {
          mode: 'move',
          sel: hit,
          offsetX: hitRect ? pt.x - hitRect.x : 0,
          offsetY: hitRect ? pt.y - hitRect.y : 0,
        };
      }
      return;
    }

    if (DRAG_TOOLS.has(tool)) {
      const sx = snapToGrid(clampWorldX(pt.x, 32));
      const sy = snapToGrid(clampWorldY(pt.y, 20));
      dragStateRef.current = { mode: 'draw', startX: sx, startY: sy };
      setDraftRect({ x: sx, y: sy, w: 0, h: 0 });
      return;
    }

    // Single-click placement tools
    const gx = snapToGrid(clampWorldX(pt.x, 48));
    const gy = snapToGrid(clampWorldY(pt.y, 48));

    if (tool === 'weight_plate' || tool === 'buoyancy_valve') {
      const isWeight = tool === 'weight_plate';
      const defaultGateId = bp.gates[bp.gates.length - 1]?.id ?? '';
      const swId = makeId('sw');
      const sw: SwitchConfig = {
        id: swId,
        kind: tool,
        x: Math.max(40, Math.min(WORLD_WIDTH - 160, gx - 60)),
        y: isWeight ? Math.min(WORLD_HEIGHT - 50, gy) : Math.max(24, gy),
        w: 120,
        h: 18,
        targetGateId: defaultGateId,
        requiredDensity: isWeight ? 1.22 : 0.8,
        latching: false,
        timerDuration: 0,
        label: isWeight ? `PLATE ${bp.switches.length + 1}` : `VALVE ${bp.switches.length + 1}`,
        conduitPoints: [],
      };
      onChangeBlueprint({ ...bp, switches: [...bp.switches, sw] });
      setSelection({ kind: 'switch', id: swId });
      setTool('select');
    } else if (tool === 'mine') {
      const mineId = makeId('mine');
      onChangeBlueprint({
        ...bp,
        mines: [
          ...bp.mines,
          {
            id: mineId,
            anchorX: gx,
            anchorY: WORLD_HEIGHT - 32,
            baseX: gx,
            baseY: gy,
            radius: 17,
            patrolAmpX: 0,
            patrolAmpY: 36,
            patrolSpeed: 1.4,
            patrolPhase: 0,
          },
        ],
      });
      setSelection({ kind: 'mine', id: mineId });
    } else if (tool === 'buoy') {
      const buoyId = makeId('buoy');
      onChangeBlueprint({
        ...bp,
        buoys: [...bp.buoys, { id: buoyId, x: gx, y: gy, radius: 13, points: 250 }],
      });
      setSelection({ kind: 'buoy', id: buoyId });
    } else if (tool === 'core') {
      onChangeBlueprint({
        ...bp,
        coreSpawn: { ...bp.coreSpawn, x: gx, y: gy },
      });
      setSelection({ kind: 'core', id: 'core' });
      setTool('select');
    } else if (tool === 'anchor') {
      onChangeBlueprint({
        ...bp,
        hasAnchorPod: true,
        anchorSpawn: { ...bp.anchorSpawn, x: gx, y: gy },
      });
      setSelection({ kind: 'anchor', id: 'anchor' });
      setTool('select');
    } else if (tool === 'dock') {
      onChangeBlueprint({
        ...bp,
        dock: {
          ...bp.dock,
          x: Math.max(40, Math.min(WORLD_WIDTH - bp.dock.w - 36, gx - Math.round(bp.dock.w * 0.5))),
          y: Math.max(40, Math.min(WORLD_HEIGHT - bp.dock.h - 36, gy - Math.round(bp.dock.h * 0.5))),
        },
      });
      setSelection({ kind: 'dock', id: 'dock' });
      setTool('select');
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toWorldPoint(e.clientX, e.clientY);
    if (pt.x >= 0 && pt.x <= WORLD_WIDTH && pt.y >= 0 && pt.y <= WORLD_HEIGHT) {
      setCursorWorld({ x: snapToGrid(pt.x), y: snapToGrid(pt.y) });
    } else {
      setCursorWorld(null);
    }

    const drag = dragStateRef.current;
    if (!drag) return;

    const bp = blueprint;

    if (drag.mode === 'draw') {
      const ex = snapToGrid(clampWorldX(pt.x, 32));
      const ey = snapToGrid(clampWorldY(pt.y, 20));
      setDraftRect({
        x: Math.min(drag.startX, ex),
        y: Math.min(drag.startY, ey),
        w: Math.abs(ex - drag.startX),
        h: Math.abs(ey - drag.startY),
      });
      return;
    }

    if (drag.mode === 'move') {
      const nx = snapToGrid(pt.x - drag.offsetX);
      const ny = snapToGrid(pt.y - drag.offsetY);
      const sel = drag.sel;

      if (sel.kind === 'core') {
        onChangeBlueprint({
          ...bp,
          coreSpawn: {
            ...bp.coreSpawn,
            x: clampWorldX(snapToGrid(pt.x), 56),
            y: clampWorldY(snapToGrid(pt.y), 48),
          },
        });
      } else if (sel.kind === 'anchor') {
        onChangeBlueprint({
          ...bp,
          anchorSpawn: {
            ...bp.anchorSpawn,
            x: clampWorldX(snapToGrid(pt.x), 56),
            y: clampWorldY(snapToGrid(pt.y), 48),
          },
        });
      } else if (sel.kind === 'dock') {
        onChangeBlueprint({
          ...bp,
          dock: {
            ...bp.dock,
            x: Math.max(36, Math.min(WORLD_WIDTH - bp.dock.w - 36, nx)),
            y: Math.max(36, Math.min(WORLD_HEIGHT - bp.dock.h - 36, ny)),
          },
        });
      } else if (sel.kind === 'water') {
        onChangeBlueprint({
          ...bp,
          waterZones: bp.waterZones.map((z) =>
            z.id === sel.id
              ? {
                  ...z,
                  x: Math.max(32, Math.min(WORLD_WIDTH - z.w - 32, nx)),
                  y: Math.max(20, Math.min(WORLD_HEIGHT - z.h - 32, ny)),
                }
              : z
          ),
        });
      } else if (sel.kind === 'current') {
        onChangeBlueprint({
          ...bp,
          currents: bp.currents.map((c) =>
            c.id === sel.id
              ? {
                  ...c,
                  x: Math.max(32, Math.min(WORLD_WIDTH - c.w - 32, nx)),
                  y: Math.max(20, Math.min(WORLD_HEIGHT - c.h - 32, ny)),
                }
              : c
          ),
        });
      } else if (sel.kind === 'wall') {
        onChangeBlueprint({
          ...bp,
          walls: bp.walls.map((w) =>
            w.id === sel.id
              ? {
                  ...w,
                  x: Math.max(32, Math.min(WORLD_WIDTH - w.w - 32, nx)),
                  y: Math.max(20, Math.min(WORLD_HEIGHT - w.h - 32, ny)),
                }
              : w
          ),
        });
      } else if (sel.kind === 'spike') {
        onChangeBlueprint({
          ...bp,
          spikes: bp.spikes.map((sp) =>
            sp.id === sel.id
              ? {
                  ...sp,
                  x: Math.max(32, Math.min(WORLD_WIDTH - sp.w - 32, nx)),
                  y: Math.max(20, Math.min(WORLD_HEIGHT - sp.h - 32, ny)),
                }
              : sp
          ),
        });
      } else if (sel.kind === 'switch') {
        onChangeBlueprint({
          ...bp,
          switches: bp.switches.map((s) =>
            s.id === sel.id
              ? {
                  ...s,
                  x: Math.max(36, Math.min(WORLD_WIDTH - s.w - 36, nx)),
                  y: Math.max(20, Math.min(WORLD_HEIGHT - s.h - 32, ny)),
                }
              : s
          ),
        });
      } else if (sel.kind === 'gate') {
        onChangeBlueprint({
          ...bp,
          gates: bp.gates.map((g) =>
            g.id === sel.id
              ? {
                  ...g,
                  x: Math.max(36, Math.min(WORLD_WIDTH - g.w - 36, nx)),
                  y: Math.max(20, Math.min(WORLD_HEIGHT - g.h - 32, ny)),
                }
              : g
          ),
        });
      } else if (sel.kind === 'mine') {
        const mx = clampWorldX(snapToGrid(pt.x), 56);
        const my = clampWorldY(snapToGrid(pt.y), 56);
        onChangeBlueprint({
          ...bp,
          mines: bp.mines.map((m) =>
            m.id === sel.id ? { ...m, baseX: mx, baseY: my, anchorX: mx } : m
          ),
        });
      } else if (sel.kind === 'buoy') {
        const bx = clampWorldX(snapToGrid(pt.x), 52);
        const by = clampWorldY(snapToGrid(pt.y), 52);
        onChangeBlueprint({
          ...bp,
          buoys: bp.buoys.map((b) => (b.id === sel.id ? { ...b, x: bx, y: by } : b)),
        });
      }
      return;
    }

    if (drag.mode === 'resize') {
      const sel = drag.sel;
      const w = Math.max(24, snapToGrid(pt.x - drag.originX));
      const h = Math.max(24, snapToGrid(pt.y - drag.originY));

      if (sel.kind === 'water') {
        onChangeBlueprint({
          ...bp,
          waterZones: bp.waterZones.map((z) =>
            z.id === sel.id ? { ...z, w: Math.max(60, w), h: Math.max(60, h) } : z
          ),
        });
      } else if (sel.kind === 'current') {
        onChangeBlueprint({
          ...bp,
          currents: bp.currents.map((c) =>
            c.id === sel.id ? { ...c, w: Math.max(60, w), h: Math.max(40, h) } : c
          ),
        });
      } else if (sel.kind === 'wall') {
        onChangeBlueprint({
          ...bp,
          walls: bp.walls.map((el) =>
            el.id === sel.id ? { ...el, w: Math.max(24, w), h: Math.max(24, h) } : el
          ),
        });
      } else if (sel.kind === 'spike') {
        onChangeBlueprint({
          ...bp,
          spikes: bp.spikes.map((sp) => {
            if (sp.id !== sel.id) return sp;
            const horiz = sp.orientation === 'up' || sp.orientation === 'down';
            return horiz
              ? { ...sp, w: Math.max(40, w), h: 24 }
              : { ...sp, w: 24, h: Math.max(40, h) };
          }),
        });
      } else if (sel.kind === 'gate') {
        onChangeBlueprint({
          ...bp,
          gates: bp.gates.map((g) =>
            g.id === sel.id
              ? {
                  ...g,
                  w: Math.max(24, w),
                  h: Math.max(60, h),
                  openOffsetY: g.openOffsetY < 0 ? -Math.max(60, h) : g.openOffsetY > 0 ? Math.max(60, h) : 0,
                }
              : g
          ),
        });
      } else if (sel.kind === 'dock') {
        onChangeBlueprint({
          ...bp,
          dock: { ...bp.dock, w: Math.max(90, w), h: Math.max(80, h) },
        });
      }
    }
  };

  const handlePointerUp = () => {
    const drag = dragStateRef.current;
    dragStateRef.current = null;
    if (!drag || drag.mode !== 'draw') {
      setDraftRect(null);
      return;
    }

    const r = draftRectRef.current;
    setDraftRect(null);
    if (!r) return;

    const bp = blueprint;
    const isClickOnly = r.w < 20 && r.h < 20;

    if (tool === 'water') {
      const id = makeId('wz');
      const zone: WaterZoneConfig = {
        id,
        x: r.x,
        y: r.y,
        w: isClickOnly ? 260 : Math.max(80, r.w),
        h: isClickOnly ? 220 : Math.max(80, r.h),
        density: 1.0,
        label: 'WATER ZONE',
      };
      onChangeBlueprint({ ...bp, waterZones: [...bp.waterZones, zone] });
      setSelection({ kind: 'water', id });
    } else if (tool === 'current') {
      const id = makeId('cur');
      const cur: CurrentZone = {
        id,
        x: r.x,
        y: r.y,
        w: isClickOnly ? 220 : Math.max(60, r.w),
        h: isClickOnly ? 100 : Math.max(40, r.h),
        vx: 135,
        vy: 0,
        label: 'CURRENT',
      };
      onChangeBlueprint({ ...bp, currents: [...bp.currents, cur] });
      setSelection({ kind: 'current', id });
    } else if (tool === 'wall') {
      const id = makeId('wall');
      const w = isClickOnly ? 28 : Math.max(24, r.w);
      const h = isClickOnly ? 160 : Math.max(24, r.h);
      onChangeBlueprint({ ...bp, walls: [...bp.walls, { id, x: r.x, y: r.y, w, h }] });
      setSelection({ kind: 'wall', id });
    } else if (tool === 'spike') {
      const id = makeId('sp');
      const vertical = !isClickOnly && r.h > r.w * 1.4;
      const spike: SpikeHazardConfig = vertical
        ? { id, x: r.x, y: r.y, w: 24, h: Math.max(60, r.h), orientation: 'right' }
        : { id, x: r.x, y: r.y, w: isClickOnly ? 140 : Math.max(40, r.w), h: 24, orientation: 'up' };
      onChangeBlueprint({ ...bp, spikes: [...bp.spikes, spike] });
      setSelection({ kind: 'spike', id });
    } else if (tool === 'gate') {
      const id = makeId('gate');
      const gh = isClickOnly ? 160 : Math.max(60, r.h);
      const gw = isClickOnly ? 28 : Math.min(80, Math.max(24, r.w));
      const gate: GateConfig = {
        id,
        x: r.x,
        y: r.y,
        w: gw,
        h: gh,
        openOffsetX: 0,
        openOffsetY: -gh,
        label: `GATE ${String.fromCharCode(65 + (bp.gates.length % 26))}`,
      };
      // Auto-link any unlinked switch to this newly created gate for effortless puzzle building!
      const updatedSwitches = bp.switches.map((sw) =>
        !sw.targetGateId || !bp.gates.some((g) => g.id === sw.targetGateId)
          ? { ...sw, targetGateId: id }
          : sw
      );
      onChangeBlueprint({ ...bp, gates: [...bp.gates, gate], switches: updatedSwitches });
      setSelection({ kind: 'gate', id });
    }
  };

  const handleSaveClick = () => {
    onSaveBlueprint(blueprint);
    setSaveBanner(true);
    window.setTimeout(() => setSaveBanner(false), 1800);
  };

  // Helpers for updating selected entities in the Inspector
  const selectedWater =
    selection?.kind === 'water'
      ? blueprint.waterZones.find((z) => z.id === selection.id) ?? null
      : null;
  const selectedCurrent =
    selection?.kind === 'current'
      ? blueprint.currents.find((c) => c.id === selection.id) ?? null
      : null;
  const selectedSwitch =
    selection?.kind === 'switch'
      ? blueprint.switches.find((s) => s.id === selection.id) ?? null
      : null;
  const selectedGate =
    selection?.kind === 'gate'
      ? blueprint.gates.find((g) => g.id === selection.id) ?? null
      : null;
  const selectedSpike =
    selection?.kind === 'spike'
      ? blueprint.spikes.find((sp) => sp.id === selection.id) ?? null
      : null;
  const selectedMine =
    selection?.kind === 'mine'
      ? blueprint.mines.find((m) => m.id === selection.id) ?? null
      : null;

  const activeToolDef = TOOLS.find((t) => t.id === tool) ?? TOOLS[0];

  const updateWater = (patch: Partial<WaterZoneConfig>) => {
    if (!selectedWater) return;
    onChangeBlueprint({
      ...blueprint,
      waterZones: blueprint.waterZones.map((z) =>
        z.id === selectedWater.id ? { ...z, ...patch } : z
      ),
    });
  };

  const updateCurrent = (patch: Partial<CurrentZone>) => {
    if (!selectedCurrent) return;
    onChangeBlueprint({
      ...blueprint,
      currents: blueprint.currents.map((c) =>
        c.id === selectedCurrent.id ? { ...c, ...patch } : c
      ),
    });
  };

  const updateSwitch = (patch: Partial<SwitchConfig>) => {
    if (!selectedSwitch) return;
    onChangeBlueprint({
      ...blueprint,
      switches: blueprint.switches.map((s) =>
        s.id === selectedSwitch.id ? { ...s, ...patch } : s
      ),
    });
  };

  const updateGate = (patch: Partial<GateConfig>) => {
    if (!selectedGate) return;
    onChangeBlueprint({
      ...blueprint,
      gates: blueprint.gates.map((g) => (g.id === selectedGate.id ? { ...g, ...patch } : g)),
    });
  };

  const updateSpikeOrientation = (orientation: SpikeOrientation) => {
    if (!selectedSpike) return;
    const wasHoriz = selectedSpike.orientation === 'up' || selectedSpike.orientation === 'down';
    const nextHoriz = orientation === 'up' || orientation === 'down';
    const nextW = wasHoriz === nextHoriz ? selectedSpike.w : selectedSpike.h;
    const nextH = wasHoriz === nextHoriz ? selectedSpike.h : selectedSpike.w;
    onChangeBlueprint({
      ...blueprint,
      spikes: blueprint.spikes.map((sp) =>
        sp.id === selectedSpike.id ? { ...sp, orientation, w: nextW, h: nextH } : sp
      ),
    });
  };

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col bg-[#06111A] text-[#E6F1F5]"
      data-testid="sandbox-editor"
    >
      {/* Top Studio Toolbar */}
      <header className="h-12 shrink-0 flex items-center justify-between gap-2 px-3 bg-[#081926] border-b border-[#C99B4E]/35">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onExitToTitle}
            className="px-2.5 py-1.5 rounded-sm bg-[#0D2333] border border-[#2C485B] text-xs font-semibold text-[#B8D4E3] hover:border-[#FFD166] hover:text-[#FFD166] transition-colors cursor-pointer whitespace-nowrap"
          >
            ← Title
          </button>

          <div className="h-5 w-px bg-[#243E50]" aria-hidden="true" />

          {/* Studio Mode Switcher: Level Builder | Campaigns */}
          <div
            className="flex items-center rounded-sm bg-[#06131D] border border-[#243E50] p-0.5 shrink-0"
            role="tablist"
            aria-label="Sandbox workspace mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'builder'}
              data-testid="tab-level-builder"
              onClick={() => {
                setShowSavedMenu(false);
                onChangeTab('builder');
              }}
              className={`px-2.5 py-1 rounded-xs text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'builder'
                  ? 'bg-[#15364D] text-[#FFD166]'
                  : 'text-[#8EB4C9] hover:text-[#E6F1F5]'
              }`}
            >
              Level Builder
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'campaigns'}
              data-testid="tab-campaigns"
              onClick={() => {
                setShowSavedMenu(false);
                onChangeTab('campaigns');
              }}
              className={`px-2.5 py-1 rounded-xs text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'campaigns'
                  ? 'bg-[#15364D] text-[#2EE6A6]'
                  : 'text-[#8EB4C9] hover:text-[#E6F1F5]'
              }`}
            >
              Campaigns ({savedExpeditions.length})
            </button>
          </div>

          {activeTab === 'builder' && (
            <>
              <div className="h-5 w-px bg-[#243E50] hidden sm:block" aria-hidden="true" />

              <label htmlFor="sandbox-name" className="sr-only">
                Blueprint Name
              </label>
              <input
                id="sandbox-name"
                type="text"
                maxLength={28}
                value={blueprint.name}
                onChange={(e) => onChangeBlueprint({ ...blueprint, name: e.target.value })}
                placeholder="Custom Puzzle Name"
                className="w-36 sm:w-44 px-2.5 py-1.5 rounded-sm bg-[#06141F] border border-[#2D4D62] text-xs sm:text-sm font-display font-bold text-[#F4F9FC] focus:outline-none focus:border-[#FFD166]"
              />

              <div className="hidden lg:flex items-center gap-1 ml-1">
                {SANDBOX_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setSelection(null);
                      onChangeBlueprint(tpl.create());
                    }}
                    className="px-2 py-1 rounded-sm bg-[#0B2030] border border-[#243E50] text-[11px] font-mono-num text-[#9AC0D4] hover:border-[#78BED9] hover:text-[#F2F8FB] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {activeTab === 'builder' ? (
          <div className="flex items-center gap-2 shrink-0 relative">
            <button
              type="button"
              onClick={() => setShowSavedMenu((prev) => !prev)}
              className="px-2.5 py-1.5 rounded-sm bg-[#0D2333] border border-[#2C485B] text-xs font-mono-num text-[#C5DFED] hover:border-[#78BED9] transition-colors cursor-pointer whitespace-nowrap"
            >
              Saved ({savedBlueprints.length})
            </button>

            <button
              type="button"
              onClick={handleSaveClick}
              className="px-3 py-1.5 rounded-sm bg-[#123044] border border-[#C99B4E]/55 text-xs font-semibold text-[#FFD166] hover:border-[#FFD166] transition-colors cursor-pointer whitespace-nowrap"
            >
              {saveBanner ? 'Saved!' : 'Save'}
            </button>

            <button
              type="button"
              data-testid="sandbox-test-btn"
              onClick={() => onTestLevel(blueprint)}
              className="px-4 py-1.5 rounded-sm font-display font-bold text-xs sm:text-sm bg-[#2EE6A6] text-[#06151C] hover:bg-[#6DF2C4] transition-colors cursor-pointer whitespace-nowrap"
            >
              Test Level ▶
            </button>

            {/* Saved Blueprints Dropdown */}
            {showSavedMenu && (
              <div
                className="absolute right-0 top-11 z-50 w-72 rounded-md border border-[#C99B4E]/45 p-2.5"
                style={{
                  background: 'rgba(7, 20, 31, 0.98)',
                  boxShadow: '0 16px 40px rgba(1, 6, 12, 0.85)',
                }}
              >
                <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-[#1E3647]">
                  <span className="text-[11px] font-mono-num font-bold text-[#9AC0D4]">
                    SAVED BLUEPRINTS
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSavedMenu(false)}
                    className="text-xs text-[#8BB0C4] hover:text-[#F4F9FC] cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                {savedBlueprints.length === 0 ? (
                  <p className="text-xs text-[#7FA2B8] py-3 text-center">
                    No saved blueprints yet. Click Save to store this puzzle locally.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-60 overflow-y-auto">
                    {savedBlueprints.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-sm bg-[#0B1F2E] border border-[#223B4D]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelection(null);
                            onLoadBlueprint(item);
                            setShowSavedMenu(false);
                          }}
                          className="flex-1 text-left min-w-0 cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-[#F2F8FB] truncate">
                            {item.name}
                          </div>
                          <div className="text-[10px] font-mono-num text-[#83A7BC]">
                            {item.waterZones.length}W · {item.currents.length}C · {item.switches.length}S · {item.spikes.length}Sp
                          </div>
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${item.name}`}
                          onClick={() => onDeleteBlueprint(item.id)}
                          className="px-1.5 py-0.5 text-[11px] font-mono-num text-[#FF8AA5] hover:bg-[#3A1622] rounded-xs cursor-pointer"
                        >
                          Del
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="hidden sm:flex items-center gap-2 font-mono-num text-[11px] text-[#8EB4C9] shrink-0">
            <span>CAMPAIGN CREATOR</span>
            <span className="text-[#2C485B]">·</span>
            <span className="text-[#2EE6A6]">MULTI-STAGE EXPEDITIONS</span>
          </div>
        )}
      </header>

      {activeTab === 'campaigns' ? (
        <CampaignCreatorPanel
          expedition={expedition}
          savedExpeditions={savedExpeditions}
          expeditionMedals={expeditionMedals}
          savedBlueprints={savedBlueprints}
          activeDraft={blueprint}
          onChangeExpedition={onChangeExpedition}
          onSaveExpedition={onSaveExpedition}
          onSelectExpedition={onSelectExpedition}
          onDeleteExpedition={onDeleteExpedition}
          onPlayExpedition={onPlayExpedition}
          onEditStageInBuilder={(bp) => {
            setSelection(null);
            onChangeBlueprint(bp);
            onChangeTab('builder');
          }}
          onCreateNewStage={() => {
            setSelection(null);
            onChangeBlueprint(createBlankTemplate());
            onChangeTab('builder');
          }}
        />
      ) : (
      /* Main 3-Column Editor Workspace */
      <div className="flex-1 flex min-h-0">
        {/* Left Tool Palette */}
        <aside className="w-44 shrink-0 bg-[#071622] border-r border-[#1F3748] p-2.5 flex flex-col justify-between overflow-y-auto">
          <div className="space-y-2.5">
            {(['Edit', 'Fluids', 'Mechanisms', 'Hazards', 'Spawns'] as const).map((group) => (
              <div key={group}>
                <div className="text-[10px] font-mono-num tracking-wider text-[#7297AD] mb-1 px-1">
                  {group.toUpperCase()}
                </div>
                <div className="space-y-1">
                  {TOOLS.filter((t) => t.group === group).map((item) => {
                    const active = tool === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTool(item.id)}
                        aria-pressed={active}
                        className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-sm text-left text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#123044] border-[#FFD166] text-[#F4F9FC] font-bold'
                            : 'bg-[#0A1C29] border-[#1F3647] text-[#B8D4E3] hover:border-[#6EAAC4]'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: item.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Live Blueprint Object Counters */}
          <div className="mt-3 pt-2.5 border-t border-[#1E3546] grid grid-cols-2 gap-1 font-mono-num text-[10px] text-[#8EB4C9]">
            <span>Water: {blueprint.waterZones.length}</span>
            <span>Current: {blueprint.currents.length}</span>
            <span>Switch: {blueprint.switches.length}</span>
            <span>Spikes: {blueprint.spikes.length}</span>
            <span>Gates: {blueprint.gates.length}</span>
            <span>Walls: {blueprint.walls.length}</span>
          </div>
        </aside>

        {/* Center Interactive Blueprint Canvas */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#051019]">
          <div className="flex-1 relative min-h-0">
            <canvas
              ref={canvasRef}
              data-testid="sandbox-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="block w-full h-full touch-none"
              style={{ cursor: tool === 'select' ? 'default' : 'crosshair' }}
            />
          </div>

          {/* Bottom Editor Status Strip */}
          <div className="h-7 shrink-0 flex items-center justify-between gap-2 px-3 bg-[#071622] border-t border-[#1F3748] text-[11px] font-mono-num text-[#95B9CE]">
            <span className="truncate">{activeToolDef.hint}</span>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                data-testid="sandbox-grid-fx-toggle"
                aria-pressed={showGridOverlays}
                onClick={() => setShowGridOverlays((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs border text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  showGridOverlays
                    ? 'bg-[#0C2738] border-[#67E8F9]/55 text-[#D8F3FF] hover:border-[#67E8F9]'
                    : 'bg-[#0A1824] border-[#264154] text-[#7A9BB0] hover:border-[#6EAAC4]'
                }`}
                title="Toggle animated water-current flow arrows and pulsing hazard fields on the builder grid"
              >
                <span
                  className={`inline-block w-1.5 h-1.5 rounded-full ${
                    showGridOverlays ? 'bg-[#EF476F]' : 'bg-[#4E697A]'
                  }`}
                />
                <span className={showGridOverlays ? 'text-[#67E8F9]' : ''}>
                  → Flow &amp; Hazards {showGridOverlays ? 'ON' : 'OFF'}
                </span>
              </button>
              <span className="text-[#7EA4BA]">
                {cursorWorld ? `X:${cursorWorld.x} Y:${cursorWorld.y} · SNAP 20px` : 'SNAP 20px'}
              </span>
            </div>
          </div>
        </div>

        {/* Right Properties Inspector */}
        <aside className="w-64 shrink-0 bg-[#071622] border-l border-[#1F3748] p-3 overflow-y-auto space-y-4">
          {selection ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#1E3647]">
                <span className="font-mono-num text-xs font-bold text-[#FFD166] uppercase">
                  {selection.kind} Properties
                </span>
                <div className="flex items-center gap-1.5">
                  {selection.kind !== 'core' && selection.kind !== 'dock' && (
                    <button
                      type="button"
                      onClick={deleteSelected}
                      className="px-2 py-0.5 rounded-xs bg-[#3A1622] border border-[#EF476F]/60 text-[11px] font-mono-num text-[#FF8AA5] hover:bg-[#EF476F] hover:text-[#07131D] cursor-pointer"
                    >
                      Delete
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelection(null)}
                    className="text-[11px] font-mono-num text-[#8EB4C9] hover:text-[#F4F9FC] cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>

              {/* Water Zone Properties */}
              {selectedWater && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[10px] font-mono-num text-[#8EB4C9] mb-1">
                      FLUID PRESET
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      {[
                        { label: 'Aerated', d: 0.78, tag: 'AERATED' },
                        { label: 'Fresh', d: 1.0, tag: 'FRESH BASIN' },
                        { label: 'Brine', d: 1.32, tag: 'DENSE BRINE' },
                      ].map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => updateWater({ density: p.d, label: p.tag })}
                          className={`py-1 rounded-xs text-[11px] font-mono-num border cursor-pointer ${
                            Math.abs(selectedWater.density - p.d) < 0.04
                              ? 'bg-[#123044] border-[#2EE6A6] text-[#F4F9FC] font-bold'
                              : 'bg-[#0B1F2E] border-[#243E50] text-[#9AC0D4]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] font-mono-num mb-1">
                      <span className="text-[#8EB4C9]">DENSITY ρ</span>
                      <span className="text-[#2EE6A6] font-bold">
                        {selectedWater.density.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.65}
                      max={1.45}
                      step={0.01}
                      value={selectedWater.density}
                      onChange={(e) => updateWater({ density: Number(e.target.value) })}
                      className="w-full accent-[#2EE6A6]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono-num text-[#8EB4C9] mb-1">
                      ZONE LABEL
                    </label>
                    <input
                      type="text"
                      maxLength={18}
                      value={selectedWater.label ?? ''}
                      onChange={(e) => updateWater({ label: e.target.value })}
                      className="w-full px-2 py-1 rounded-xs bg-[#0A1C29] border border-[#294558] text-xs font-mono-num text-[#F2F8FB]"
                    />
                  </div>
                </div>
              )}

              {/* Current Properties */}
              {selectedCurrent && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[10px] font-mono-num text-[#8EB4C9] mb-1">
                      FLOW DIRECTION
                    </label>
                    <div className="grid grid-cols-4 gap-1">
                      {[
                        { label: '→', vx: 140, vy: 0 },
                        { label: '←', vx: -140, vy: 0 },
                        { label: '↑', vx: 0, vy: -135 },
                        { label: '↓', vx: 0, vy: 135 },
                      ].map((dir) => (
                        <button
                          key={dir.label}
                          type="button"
                          onClick={() => updateCurrent({ vx: dir.vx, vy: dir.vy })}
                          className="py-1.5 rounded-xs bg-[#0B1F2E] border border-[#294558] text-sm font-bold text-[#E6F1F5] hover:border-[#2EE6A6] cursor-pointer"
                        >
                          {dir.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] font-mono-num mb-1">
                      <span className="text-[#8EB4C9]">HORIZONTAL VX</span>
                      <span className="text-[#FFD166]">{Math.round(selectedCurrent.vx)}</span>
                    </div>
                    <input
                      type="range"
                      min={-220}
                      max={220}
                      step={5}
                      value={selectedCurrent.vx}
                      onChange={(e) => updateCurrent({ vx: Number(e.target.value) })}
                      className="w-full accent-[#FFD166]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] font-mono-num mb-1">
                      <span className="text-[#8EB4C9]">VERTICAL VY</span>
                      <span className="text-[#2EE6A6]">{Math.round(selectedCurrent.vy)}</span>
                    </div>
                    <input
                      type="range"
                      min={-200}
                      max={200}
                      step={5}
                      value={selectedCurrent.vy}
                      onChange={(e) => updateCurrent({ vy: Number(e.target.value) })}
                      className="w-full accent-[#2EE6A6]"
                    />
                  </div>
                  <div className="space-y-1.5 pt-1 border-t border-[#1A3040]">
                    <label className="flex items-center justify-between text-xs text-[#C5DFED] cursor-pointer">
                      <span>Oscillate Vertically</span>
                      <input
                        type="checkbox"
                        checked={Boolean(selectedCurrent.moveAmpY)}
                        onChange={(e) =>
                          updateCurrent(
                            e.target.checked
                              ? { moveAmpY: 36, moveSpeed: 1.25 }
                              : { moveAmpY: 0, moveSpeed: 0 }
                          )
                        }
                      />
                    </label>
                    <label className="flex items-center justify-between text-xs text-[#C5DFED] cursor-pointer">
                      <span>Reversing Tidal Shear (7s)</span>
                      <input
                        type="checkbox"
                        checked={Boolean(selectedCurrent.reversePeriod)}
                        onChange={(e) =>
                          updateCurrent({ reversePeriod: e.target.checked ? 7.0 : 0 })
                        }
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Switch Properties */}
              {selectedSwitch && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[10px] font-mono-num text-[#8EB4C9] mb-1">
                      SWITCH TYPE
                    </label>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateSwitch({ kind: 'weight_plate', requiredDensity: 1.22 })
                        }
                        className={`py-1 rounded-xs text-[11px] font-mono-num border cursor-pointer ${
                          selectedSwitch.kind === 'weight_plate'
                            ? 'bg-[#123044] border-[#FFD166] text-[#F4F9FC]'
                            : 'bg-[#0B1F2E] border-[#243E50] text-[#9AC0D4]'
                        }`}
                      >
                        Weight Plate
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSwitch({ kind: 'buoyancy_valve', requiredDensity: 0.8 })
                        }
                        className={`py-1 rounded-xs text-[11px] font-mono-num border cursor-pointer ${
                          selectedSwitch.kind === 'buoyancy_valve'
                            ? 'bg-[#123044] border-[#FFD166] text-[#F4F9FC]'
                            : 'bg-[#0B1F2E] border-[#243E50] text-[#9AC0D4]'
                        }`}
                      >
                        Buoyancy Valve
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-mono-num text-[#8EB4C9] mb-1">
                      TRIGGER MODE
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      {[
                        { label: 'Hold', latching: false, timerDuration: 0 },
                        { label: 'Latch', latching: true, timerDuration: 0 },
                        { label: 'Timed', latching: false, timerDuration: 8.5 },
                      ].map((m) => {
                        const isActive =
                          Boolean(selectedSwitch.timerDuration) === Boolean(m.timerDuration) &&
                          selectedSwitch.latching === m.latching;
                        return (
                          <button
                            key={m.label}
                            type="button"
                            onClick={() =>
                              updateSwitch({
                                latching: m.latching,
                                timerDuration: m.timerDuration,
                              })
                            }
                            className={`py-1 rounded-xs text-[11px] font-mono-num border cursor-pointer ${
                              isActive
                                ? 'bg-[#123044] border-[#2EE6A6] text-[#F4F9FC] font-bold'
                                : 'bg-[#0B1F2E] border-[#243E50] text-[#9AC0D4]'
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {Boolean(selectedSwitch.timerDuration) && (
                    <div>
                      <div className="flex justify-between text-[11px] font-mono-num mb-1">
                        <span className="text-[#8EB4C9]">OPEN DURATION</span>
                        <span className="text-[#2EE6A6]">
                          {(selectedSwitch.timerDuration ?? 8).toFixed(1)}s
                        </span>
                      </div>
                      <input
                        type="range"
                        min={4}
                        max={16}
                        step={0.5}
                        value={selectedSwitch.timerDuration ?? 8.5}
                        onChange={(e) =>
                          updateSwitch({ timerDuration: Number(e.target.value) })
                        }
                        className="w-full accent-[#2EE6A6]"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="switch-target-gate"
                      className="block text-[10px] font-mono-num text-[#8EB4C9] mb-1"
                    >
                      TARGET GATE
                    </label>
                    <select
                      id="switch-target-gate"
                      value={selectedSwitch.targetGateId}
                      onChange={(e) => updateSwitch({ targetGateId: e.target.value })}
                      className="w-full px-2 py-1.5 rounded-xs bg-[#0A1C29] border border-[#294558] text-xs font-mono-num text-[#F2F8FB]"
                    >
                      <option value="">-- Unlinked --</option>
                      {blueprint.gates.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] font-mono-num mb-1">
                      <span className="text-[#8EB4C9]">REQUIRED ρ</span>
                      <span className="text-[#FFD166]">
                        {selectedSwitch.kind === 'weight_plate' ? '≥ ' : '≤ '}
                        {selectedSwitch.requiredDensity.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.62}
                      max={1.45}
                      step={0.02}
                      value={selectedSwitch.requiredDensity}
                      onChange={(e) =>
                        updateSwitch({ requiredDensity: Number(e.target.value) })
                      }
                      className="w-full accent-[#FFD166]"
                    />
                  </div>
                </div>
              )}

              {/* Gate Properties */}
              {selectedGate && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[10px] font-mono-num text-[#8EB4C9] mb-1">
                      GATE LABEL
                    </label>
                    <input
                      type="text"
                      maxLength={14}
                      value={selectedGate.label}
                      onChange={(e) => updateGate({ label: e.target.value })}
                      className="w-full px-2 py-1 rounded-xs bg-[#0A1C29] border border-[#294558] text-xs font-mono-num text-[#F2F8FB]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono-num text-[#8EB4C9] mb-1">
                      OPEN SLIDE DIRECTION
                    </label>
                    <div className="grid grid-cols-2 gap-1">
                      {[
                        { label: 'Slide Up', ox: 0, oy: -selectedGate.h },
                        { label: 'Slide Down', ox: 0, oy: selectedGate.h },
                        { label: 'Slide Left', ox: -selectedGate.w * 4, oy: 0 },
                        { label: 'Slide Right', ox: selectedGate.w * 4, oy: 0 },
                      ].map((d) => (
                        <button
                          key={d.label}
                          type="button"
                          onClick={() => updateGate({ openOffsetX: d.ox, openOffsetY: d.oy })}
                          className="py-1 rounded-xs bg-[#0B1F2E] border border-[#294558] text-[11px] font-mono-num text-[#C5DFED] hover:border-[#FFD166] cursor-pointer"
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Hazard Spikes Properties */}
              {selectedSpike && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[10px] font-mono-num text-[#8EB4C9] mb-1">
                      SPIKE ORIENTATION
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'up', label: '↑ Point Up' },
                          { id: 'down', label: '↓ Point Down' },
                          { id: 'left', label: '← Point Left' },
                          { id: 'right', label: '→ Point Right' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateSpikeOrientation(opt.id)}
                          className={`py-1.5 rounded-xs text-[11px] font-mono-num border cursor-pointer ${
                            selectedSpike.orientation === opt.id
                              ? 'bg-[#2B1520] border-[#EF476F] text-[#FF8AA5] font-bold'
                              : 'bg-[#0B1F2E] border-[#243E50] text-[#B8D4E3]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-[11px] text-[#83A7BC] leading-snug">
                    Drag the gold corner handle on the canvas to stretch spike strip length.
                  </p>
                </div>
              )}

              {/* Mine Properties */}
              {selectedMine && (
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-[11px] font-mono-num mb-1">
                      <span className="text-[#8EB4C9]">VERTICAL PATROL</span>
                      <span className="text-[#FF8AA5]">{selectedMine.patrolAmpY}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={110}
                      step={5}
                      value={selectedMine.patrolAmpY}
                      onChange={(e) =>
                        onChangeBlueprint({
                          ...blueprint,
                          mines: blueprint.mines.map((m) =>
                            m.id === selectedMine.id
                              ? { ...m, patrolAmpY: Number(e.target.value) }
                              : m
                          ),
                        })
                      }
                      className="w-full accent-[#EF476F]"
                    />
                  </div>
                </div>
              )}

              {/* Core / Anchor Pod Properties */}
              {(selection.kind === 'core' || selection.kind === 'anchor') && (
                <div>
                  <div className="flex justify-between text-[11px] font-mono-num mb-1">
                    <span className="text-[#8EB4C9]">START BALLAST ρ</span>
                    <span className="text-[#FFD166]">
                      {(selection.kind === 'core'
                        ? blueprint.coreSpawn.initialDensity
                        : blueprint.anchorSpawn.initialDensity
                      ).toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.65}
                    max={1.4}
                    step={0.02}
                    value={
                      selection.kind === 'core'
                        ? blueprint.coreSpawn.initialDensity
                        : blueprint.anchorSpawn.initialDensity
                    }
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (selection.kind === 'core') {
                        onChangeBlueprint({
                          ...blueprint,
                          coreSpawn: { ...blueprint.coreSpawn, initialDensity: val },
                        });
                      } else {
                        onChangeBlueprint({
                          ...blueprint,
                          anchorSpawn: { ...blueprint.anchorSpawn, initialDensity: val },
                        });
                      }
                    }}
                    className="w-full accent-[#FFD166]"
                  />
                </div>
              )}
            </div>
          ) : (
            /* Stage Rules Inspector (nothing selected) */
            <div className="space-y-3.5">
              <div className="pb-2 border-b border-[#1E3647]">
                <span className="font-mono-num text-xs font-bold text-[#9AC0D4]">
                  STAGE RULES
                </span>
              </div>

              <div>
                <div className="flex justify-between text-[11px] font-mono-num mb-1">
                  <span className="text-[#8EB4C9]">COMPRESSED AIR</span>
                  <span className="text-[#FFD166] font-bold">{blueprint.maxAir}</span>
                </div>
                <input
                  type="range"
                  aria-label="Compressed air limit"
                  min={50}
                  max={240}
                  step={5}
                  value={blueprint.maxAir}
                  onChange={(e) => {
                    const nextMaxAir = Number(e.target.value);
                    onChangeBlueprint({
                      ...blueprint,
                      maxAir: nextMaxAir,
                      parAir: clampParAir(blueprint.parAir, nextMaxAir),
                    });
                  }}
                  className="w-full accent-[#FFD166]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] font-mono-num mb-1">
                  <span className="text-[#8EB4C9]">TIME LIMIT</span>
                  <span className="text-[#F2F8FB] font-bold">{blueprint.timeLimit}s</span>
                </div>
                <input
                  type="range"
                  aria-label="Stage time limit"
                  min={30}
                  max={180}
                  step={5}
                  value={blueprint.timeLimit}
                  onChange={(e) => {
                    const nextTimeLimit = Number(e.target.value);
                    onChangeBlueprint({
                      ...blueprint,
                      timeLimit: nextTimeLimit,
                      parTime: clampParTime(blueprint.parTime, nextTimeLimit),
                    });
                  }}
                  className="w-full accent-[#2EE6A6]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] font-mono-num mb-1">
                  <span className="text-[#8EB4C9]">HULL INTEGRITY</span>
                  <span className="text-[#2EE6A6] font-bold">{blueprint.maxHull}</span>
                </div>
                <input
                  type="range"
                  aria-label="Hull integrity"
                  min={1}
                  max={5}
                  step={1}
                  value={blueprint.maxHull}
                  onChange={(e) =>
                    onChangeBlueprint({ ...blueprint, maxHull: Number(e.target.value) })
                  }
                  className="w-full accent-[#2EE6A6]"
                />
              </div>

              {/* Author Par Targets for Gold/Silver/Bronze Medals */}
              <div className="space-y-3 pt-2.5 border-t border-[#1A3040]" data-testid="author-par-section">
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-[11px] font-bold text-[#FFD166]">
                    AUTHOR PAR TARGETS
                  </span>
                  <span className="font-mono-num text-[10px] text-[#7FA2B8]">GOLD GOAL</span>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] font-mono-num mb-1">
                    <label htmlFor="par-time-input" className="text-[#8EB4C9]">
                      PAR TIME
                    </label>
                    <span className="text-[#2EE6A6] font-bold">≤ {blueprint.parTime}s</span>
                  </div>
                  <input
                    id="par-time-input"
                    data-testid="par-time-slider"
                    type="range"
                    min={5}
                    max={blueprint.timeLimit}
                    step={1}
                    value={clampParTime(blueprint.parTime, blueprint.timeLimit)}
                    onChange={(e) =>
                      onChangeBlueprint({
                        ...blueprint,
                        parTime: clampParTime(Number(e.target.value), blueprint.timeLimit),
                      })
                    }
                    className="w-full accent-[#2EE6A6]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] font-mono-num mb-1">
                    <label htmlFor="par-air-input" className="text-[#8EB4C9]">
                      PAR AIR USED
                    </label>
                    <span className="text-[#FFD166] font-bold">≤ {blueprint.parAir}</span>
                  </div>
                  <input
                    id="par-air-input"
                    data-testid="par-air-slider"
                    type="range"
                    min={5}
                    max={blueprint.maxAir}
                    step={1}
                    value={clampParAir(blueprint.parAir, blueprint.maxAir)}
                    onChange={(e) =>
                      onChangeBlueprint({
                        ...blueprint,
                        parAir: clampParAir(Number(e.target.value), blueprint.maxAir),
                      })
                    }
                    className="w-full accent-[#FFD166]"
                  />
                </div>

                <p className="text-[10px] font-mono-num text-[#7FA2B8] leading-snug">
                  Gold: beat both pars · Silver: beat 1 par · Bronze: clear stage
                </p>
              </div>

              <div className="space-y-2 pt-2 border-t border-[#1A3040]">
                <label className="flex items-center justify-between text-xs text-[#C5DFED] cursor-pointer">
                  <span>Strict Air Cap (Hard)</span>
                  <input
                    type="checkbox"
                    checked={blueprint.strictAirCap}
                    onChange={(e) =>
                      onChangeBlueprint({ ...blueprint, strictAirCap: e.target.checked })
                    }
                  />
                </label>
                <label className="flex items-center justify-between text-xs text-[#C5DFED] cursor-pointer">
                  <span>Enable Anchor Pod [2]</span>
                  <input
                    type="checkbox"
                    checked={blueprint.hasAnchorPod}
                    onChange={(e) =>
                      onChangeBlueprint({ ...blueprint, hasAnchorPod: e.target.checked })
                    }
                  />
                </label>
              </div>

              {/* Live Blueprint Diagnostics */}
              <div className="pt-2 border-t border-[#1A3040]">
                <div className="text-[10px] font-mono-num text-[#7297AD] mb-1.5">
                  BLUEPRINT CHECK
                </div>
                {warnings.length === 0 ? (
                  <div className="px-2.5 py-2 rounded-sm bg-[#0A2422] border border-[#2EE6A6]/40 text-[11px] text-[#7EF7CC]">
                    Ready to playtest — all switches, zones, and spawn clearances look valid.
                  </div>
                ) : (
                  <ul className="space-y-1.5">
                    {warnings.map((w, i) => (
                      <li
                        key={i}
                        className="px-2.5 py-1.5 rounded-sm bg-[#2A1C12] border border-[#E5A135]/50 text-[11px] text-[#FFD166]"
                      >
                        {w}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
      )}
    </div>
  );
}
