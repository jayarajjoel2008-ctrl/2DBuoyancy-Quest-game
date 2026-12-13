export type HudThemeId = 'deep-sea-cyan' | 'crt-phosphor' | 'tactical-amber';

export interface HudCustomizationConfig {
  theme: HudThemeId;
  scanlines: boolean;
  panelOpacity: number;
  showObjectiveHint: boolean;
  pressureFxIntensity: number; // 0..1 screen distortion & chromatic aberration intensity
}

export interface HudThemePalette {
  id: HudThemeId;
  name: string;
  shortName: string;
  description: string;
  swatches: [string, string, string];
  panelRgb: string;
  panelBorder: string;
  panelShadow: string;
  divider: string;
  textPrimary: string;
  textMuted: string;
  textAccent: string;
  textScore: string;
  textGood: string;
  textWarning: string;
  textDanger: string;
  barTrackBg: string;
  barTrackBorder: string;
  airFill: string;
  airLowFill: string;
  airGhost: string;
  hullFill: string;
  hullStroke: string;
  hullHighlight: string;
  hullEmptyFill: string;
  hullEmptyStroke: string;
  shieldFill: string;
  shieldStroke: string;
  shieldInner: string;
  shieldText: string;
  densityFloat: string;
  densityNeutral: string;
  densitySink: string;
  btnBg: string;
  btnBorder: string;
  btnText: string;
  sonarReadyBg: string;
  sonarReadyBorder: string;
  sonarActiveText: string;
  sonarBarReady: string;
  sonarBarCharging: string;
  purgeReadyBg: string;
  purgeReadyBorder: string;
  purgeText: string;
  purgeCostCargo: string;
  purgeCostAir: string;
  purgeBarCargo: string;
  purgeBarAir: string;
  podActiveBg: string;
  podActiveText: string;
  podActiveBorder: string;
  podInactiveBg: string;
  podInactiveText: string;
  podInactiveBorder: string;
  scanlineTint: string;
  textGlow: string;
}

export const HUD_CONFIG_STORAGE_KEY = 'buoyancy-quest-hud-config-v1';

export const DEFAULT_HUD_CONFIG: HudCustomizationConfig = {
  theme: 'deep-sea-cyan',
  scanlines: false,
  panelOpacity: 0.88,
  showObjectiveHint: true,
  pressureFxIntensity: 0.85,
};

export const HUD_THEME_PALETTES: Record<HudThemeId, HudThemePalette> = {
  'deep-sea-cyan': {
    id: 'deep-sea-cyan',
    name: 'Deep-Sea Cyan',
    shortName: 'Cyan',
    description: 'Abyssal navy telemetry glass with crisp hydro-cyan & seafoam readouts.',
    swatches: ['#071D2B', '#38BDF8', '#2EE6A6'],
    panelRgb: '6, 19, 30',
    panelBorder: 'rgba(103, 232, 249, 0.44)',
    panelShadow: '0 6px 20px rgba(2, 10, 18, 0.55)',
    divider: '#1F4459',
    textPrimary: '#ECF8FF',
    textMuted: '#88B8CE',
    textAccent: '#67E8F9',
    textScore: '#7CF3FF',
    textGood: '#2EE6A6',
    textWarning: '#FCD34D',
    textDanger: '#FB7185',
    barTrackBg: '#071722',
    barTrackBorder: '#23495E',
    airFill: '#38BDF8',
    airLowFill: '#FB7185',
    airGhost: 'rgba(251, 113, 133, 0.65)',
    hullFill: '#2EE6A6',
    hullStroke: '#071722',
    hullHighlight: '#D8FFF0',
    hullEmptyFill: '#081823',
    hullEmptyStroke: '#2E566B',
    shieldFill: '#38BDF8',
    shieldStroke: '#E0FBFF',
    shieldInner: '#BAE6FD',
    shieldText: '#67E8F9',
    densityFloat: '#67E8F9',
    densityNeutral: '#2EE6A6',
    densitySink: '#60A5FA',
    btnBg: 'rgba(7, 22, 34, 0.92)',
    btnBorder: 'rgba(103, 232, 249, 0.42)',
    btnText: '#D6F3FF',
    sonarReadyBg: '#0A2B38',
    sonarReadyBorder: 'rgba(103, 232, 249, 0.72)',
    sonarActiveText: '#67E8F9',
    sonarBarReady: '#2EE6A6',
    sonarBarCharging: '#38BDF8',
    purgeReadyBg: '#2E1622',
    purgeReadyBorder: 'rgba(251, 113, 133, 0.78)',
    purgeText: '#FDA4AF',
    purgeCostCargo: '#FCD34D',
    purgeCostAir: '#67E8F9',
    purgeBarCargo: '#FCD34D',
    purgeBarAir: '#FB7185',
    podActiveBg: '#38BDF8',
    podActiveText: '#051520',
    podActiveBorder: '#A5F3FC',
    podInactiveBg: '#091E2C',
    podInactiveText: '#9AC6DA',
    podInactiveBorder: '#244A5F',
    scanlineTint: 'rgba(103, 232, 249, 0.08)',
    textGlow: 'none',
  },
  'crt-phosphor': {
    id: 'crt-phosphor',
    name: 'Retro CRT Phosphor Green',
    shortName: 'CRT Green',
    description: 'Vintage P31 phosphor green submarine monitor with subtle CRT scanlines.',
    swatches: ['#041409', '#39FF7A', '#9DFFBC'],
    panelRgb: '4, 16, 8',
    panelBorder: 'rgba(57, 255, 122, 0.56)',
    panelShadow: '0 0 18px rgba(34, 197, 94, 0.22), 0 6px 20px rgba(0, 8, 2, 0.72)',
    divider: '#1A522C',
    textPrimary: '#CCFFDA',
    textMuted: '#63C282',
    textAccent: '#39FF7A',
    textScore: '#7AFFA5',
    textGood: '#39FF7A',
    textWarning: '#B8FF57',
    textDanger: '#FF6B7B',
    barTrackBg: '#031207',
    barTrackBorder: '#1D5C31',
    airFill: '#39FF7A',
    airLowFill: '#FF6B7B',
    airGhost: 'rgba(255, 107, 123, 0.65)',
    hullFill: '#39FF7A',
    hullStroke: '#041409',
    hullHighlight: '#DCFFE6',
    hullEmptyFill: '#041208',
    hullEmptyStroke: '#1E5B31',
    shieldFill: '#6BFF9E',
    shieldStroke: '#DCFFE6',
    shieldInner: '#A8FFC4',
    shieldText: '#7AFFA5',
    densityFloat: '#B8FF57',
    densityNeutral: '#39FF7A',
    densitySink: '#22C55E',
    btnBg: 'rgba(4, 18, 9, 0.94)',
    btnBorder: 'rgba(57, 255, 122, 0.5)',
    btnText: '#B8FFCC',
    sonarReadyBg: '#082914',
    sonarReadyBorder: 'rgba(57, 255, 122, 0.8)',
    sonarActiveText: '#9DFFBC',
    sonarBarReady: '#39FF7A',
    sonarBarCharging: '#22C55E',
    purgeReadyBg: '#1F1B0A',
    purgeReadyBorder: 'rgba(184, 255, 87, 0.72)',
    purgeText: '#D9FF8C',
    purgeCostCargo: '#D9FF8C',
    purgeCostAir: '#7AFFA5',
    purgeBarCargo: '#B8FF57',
    purgeBarAir: '#FF6B7B',
    podActiveBg: '#39FF7A',
    podActiveText: '#031207',
    podActiveBorder: '#B8FFCC',
    podInactiveBg: '#061C0D',
    podInactiveText: '#7CD699',
    podInactiveBorder: '#1D5C31',
    scanlineTint: 'rgba(57, 255, 122, 0.14)',
    textGlow: '0 0 8px rgba(57, 255, 122, 0.42)',
  },
  'tactical-amber': {
    id: 'tactical-amber',
    name: 'Tactical Amber',
    shortName: 'Amber',
    description: 'High-contrast deep-dive command console in warm tactical brass & amber.',
    swatches: ['#1B1105', '#FFB020', '#FFE099'],
    panelRgb: '22, 13, 5',
    panelBorder: 'rgba(245, 158, 11, 0.54)',
    panelShadow: '0 0 16px rgba(217, 119, 6, 0.18), 0 6px 20px rgba(10, 5, 1, 0.68)',
    divider: '#573A16',
    textPrimary: '#FFF2D6',
    textMuted: '#C9A26B',
    textAccent: '#FFB020',
    textScore: '#FFD57A',
    textGood: '#FFD166',
    textWarning: '#FB923C',
    textDanger: '#FF6B6B',
    barTrackBg: '#140B03',
    barTrackBorder: '#5C3C14',
    airFill: '#F59E0B',
    airLowFill: '#FF6B6B',
    airGhost: 'rgba(255, 107, 107, 0.68)',
    hullFill: '#FFB020',
    hullStroke: '#1A0F04',
    hullHighlight: '#FFF3C4',
    hullEmptyFill: '#140B03',
    hullEmptyStroke: '#664319',
    shieldFill: '#FBBF24',
    shieldStroke: '#FEF3C7',
    shieldInner: '#FDE68A',
    shieldText: '#FDE68A',
    densityFloat: '#FFE08A',
    densityNeutral: '#FFB020',
    densitySink: '#D97706',
    btnBg: 'rgba(24, 14, 5, 0.94)',
    btnBorder: 'rgba(245, 158, 11, 0.48)',
    btnText: '#FDE6B8',
    sonarReadyBg: '#301E08',
    sonarReadyBorder: 'rgba(251, 191, 36, 0.76)',
    sonarActiveText: '#FDE68A',
    sonarBarReady: '#FFB020',
    sonarBarCharging: '#D97706',
    purgeReadyBg: '#3A1713',
    purgeReadyBorder: 'rgba(255, 107, 107, 0.8)',
    purgeText: '#FFB4A8',
    purgeCostCargo: '#FFD57A',
    purgeCostAir: '#FDBA74',
    purgeBarCargo: '#FFB020',
    purgeBarAir: '#FF6B6B',
    podActiveBg: '#F59E0B',
    podActiveText: '#140B03',
    podActiveBorder: '#FDE68A',
    podInactiveBg: '#1E1206',
    podInactiveText: '#D6B07B',
    podInactiveBorder: '#5C3C14',
    scanlineTint: 'rgba(255, 176, 32, 0.11)',
    textGlow: '0 0 7px rgba(255, 176, 32, 0.3)',
  },
};

export const HUD_THEME_LIST: HudThemePalette[] = [
  HUD_THEME_PALETTES['deep-sea-cyan'],
  HUD_THEME_PALETTES['crt-phosphor'],
  HUD_THEME_PALETTES['tactical-amber'],
];

export function isHudThemeId(value: unknown): value is HudThemeId {
  return (
    value === 'deep-sea-cyan' ||
    value === 'crt-phosphor' ||
    value === 'tactical-amber'
  );
}

export function getHudThemePalette(theme: HudThemeId): HudThemePalette {
  return HUD_THEME_PALETTES[theme] ?? HUD_THEME_PALETTES['deep-sea-cyan'];
}

export function clampPanelOpacity(value: unknown): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : DEFAULT_HUD_CONFIG.panelOpacity;
  return Math.round(Math.max(0.75, Math.min(0.98, num)) * 100) / 100;
}

export function clampPressureFxIntensity(value: unknown): number {
  const num =
    typeof value === 'number' && Number.isFinite(value)
      ? value
      : DEFAULT_HUD_CONFIG.pressureFxIntensity;
  return Math.round(Math.max(0, Math.min(1, num)) * 100) / 100;
}

export function sanitizeHudConfig(raw: unknown): HudCustomizationConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_HUD_CONFIG };
  }
  const obj = raw as Partial<HudCustomizationConfig>;
  const theme: HudThemeId = isHudThemeId(obj.theme) ? obj.theme : DEFAULT_HUD_CONFIG.theme;
  return {
    theme,
    scanlines:
      typeof obj.scanlines === 'boolean'
        ? obj.scanlines
        : theme === 'crt-phosphor',
    panelOpacity: clampPanelOpacity(obj.panelOpacity),
    showObjectiveHint:
      typeof obj.showObjectiveHint === 'boolean'
        ? obj.showObjectiveHint
        : DEFAULT_HUD_CONFIG.showObjectiveHint,
    pressureFxIntensity: clampPressureFxIntensity(obj.pressureFxIntensity),
  };
}

/**
 * Selects a HUD theme preset while automatically enabling authentic CRT scanlines
 * for Retro CRT Phosphor Green and turning them off for clean themes (still manually toggleable).
 */
export function applyHudThemePreset(
  current: HudCustomizationConfig,
  theme: HudThemeId
): HudCustomizationConfig {
  return {
    ...current,
    theme,
    scanlines: theme === 'crt-phosphor',
  };
}

export function getHudPanelSurfaceStyle(
  config: HudCustomizationConfig
): { background: string; borderColor: string; boxShadow: string } {
  const palette = getHudThemePalette(config.theme);
  const opacity = clampPanelOpacity(config.panelOpacity);
  return {
    background: `rgba(${palette.panelRgb}, ${opacity})`,
    borderColor: palette.panelBorder,
    boxShadow: palette.panelShadow,
  };
}

export function loadHudConfigFromStorage(): HudCustomizationConfig {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_HUD_CONFIG };
  }
  try {
    const raw = window.localStorage.getItem(HUD_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_HUD_CONFIG };
    return sanitizeHudConfig(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_HUD_CONFIG };
  }
}

export function saveHudConfigToStorage(
  config: HudCustomizationConfig
): HudCustomizationConfig {
  const sanitized = sanitizeHudConfig(config);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(HUD_CONFIG_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // Ignore storage quota / private mode failures
    }
  }
  return sanitized;
}
