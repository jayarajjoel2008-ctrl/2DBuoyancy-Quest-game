import { CSSProperties, useEffect, useState } from 'react';
import {
  applyHudThemePreset,
  DEFAULT_HUD_CONFIG,
  getHudThemePalette,
  HUD_THEME_LIST,
  HudCustomizationConfig,
  HudThemeId,
} from '../game/hudTheme';
import {
  applyParticlePreset,
  BubbleRenderStyle,
  DEFAULT_PARTICLE_CONFIG,
  PARTICLE_PRESET_LIST,
  ParticleEmitterConfig,
  ParticlePresetId,
  SparkRenderStyle,
  VentRenderStyle,
} from '../game/particleConfig';
import {
  applyAudioPreset,
  AUDIO_PRESET_LIST,
  AudioMixerConfig,
  AudioPresetId,
  computeDynamicAudioTargets,
  DEFAULT_AMBIENT_TELEMETRY,
  DEFAULT_AUDIO_MIXER_CONFIG,
  DynamicAudioTargets,
} from '../game/ambientMixer';
import { soundEngine } from '../game/audio';
import { FxPreviewChannel } from '../game/particles';

export type SettingsPanelTab = 'hud' | 'audio' | 'fx';

interface ParticleFxPanelProps {
  isOpen: boolean;
  initialTab?: SettingsPanelTab;
  hudConfig: HudCustomizationConfig;
  onChangeHudConfig: (next: HudCustomizationConfig) => void;
  audioConfig: AudioMixerConfig;
  onChangeAudioConfig: (next: AudioMixerConfig) => void;
  onAuditionAudio: () => void;
  isMuted?: boolean;
  config: ParticleEmitterConfig;
  onChange: (next: ParticleEmitterConfig, previewChannel?: FxPreviewChannel) => void;
  onPreview: (channel: FxPreviewChannel) => void;
  onClose: () => void;
}

const BUBBLE_STYLES: { id: BubbleRenderStyle; label: string }[] = [
  { id: 'glass', label: 'Glass' },
  { id: 'iridescent', label: 'Iridescent' },
  { id: 'foam', label: 'Foam' },
];

const VENT_STYLES: { id: VentRenderStyle; label: string }[] = [
  { id: 'jet', label: 'Jet' },
  { id: 'mist', label: 'Mist' },
  { id: 'vortex', label: 'Vortex' },
];

const SPARK_STYLES: { id: SparkRenderStyle; label: string }[] = [
  { id: 'welding', label: 'Welding' },
  { id: 'plasma', label: 'Plasma' },
  { id: 'ember', label: 'Ember' },
];

function formatPercent(val: number): string {
  return `${Math.round(val * 100)}%`;
}

export function ParticleFxPanel({
  isOpen,
  initialTab = 'hud',
  hudConfig,
  onChangeHudConfig,
  audioConfig,
  onChangeAudioConfig,
  onAuditionAudio,
  isMuted = false,
  config,
  onChange,
  onPreview,
  onClose,
}: ParticleFxPanelProps) {
  const [activeTab, setActiveTab] = useState<SettingsPanelTab>(initialTab);
  const [liveAudioTargets, setLiveAudioTargets] = useState<DynamicAudioTargets>(() =>
    soundEngine.getLiveTargets()
  );

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'audio') return;
    const refresh = () => {
      setLiveAudioTargets(soundEngine.getLiveTargets());
    };
    refresh();
    const id = window.setInterval(refresh, 240);
    return () => window.clearInterval(id);
  }, [isOpen, activeTab, audioConfig]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const palette = getHudThemePalette(hudConfig.theme);
  const scanlineClass = hudConfig.scanlines ? 'hud-scanlines' : '';
  const drawerSurfaceStyle = {
    backgroundColor: `rgba(${palette.panelRgb}, 0.96)`,
    borderColor: palette.panelBorder,
    boxShadow: `-16px 0 44px rgba(2, 8, 14, 0.85)`,
    '--hud-scanline-tint': palette.scanlineTint,
  } as CSSProperties;

  const updateField = <K extends keyof ParticleEmitterConfig>(
    key: K,
    value: ParticleEmitterConfig[K],
    channel?: FxPreviewChannel
  ) => {
    onChange(
      {
        ...config,
        preset: 'custom',
        [key]: value,
      },
      channel
    );
  };

  const updateAudioField = <K extends keyof AudioMixerConfig>(
    key: K,
    value: AudioMixerConfig[K],
    markCustom = true
  ) => {
    onChangeAudioConfig({
      ...audioConfig,
      preset: markCustom ? 'custom' : audioConfig.preset,
      [key]: value,
    });
  };

  const handleSelectAudioPreset = (presetId: Exclude<AudioPresetId, 'custom'>) => {
    onChangeAudioConfig(applyAudioPreset(audioConfig, presetId));
  };

  const handleSelectPreset = (presetId: ParticlePresetId) => {
    onChange(applyParticlePreset(presetId), 'all');
  };

  const handleSelectTheme = (themeId: HudThemeId) => {
    onChangeHudConfig(applyHudThemePreset(hudConfig, themeId));
  };

  const handleReset = () => {
    if (activeTab === 'hud') {
      onChangeHudConfig({ ...DEFAULT_HUD_CONFIG });
    } else if (activeTab === 'audio') {
      onChangeAudioConfig({ ...DEFAULT_AUDIO_MIXER_CONFIG });
    } else {
      onChange({ ...DEFAULT_PARTICLE_CONFIG }, 'all');
    }
  };

  const previewTargets =
    liveAudioTargets ?? computeDynamicAudioTargets(audioConfig, DEFAULT_AMBIENT_TELEMETRY);
  const cutoffPercent = Math.max(
    6,
    Math.min(100, Math.round(((previewTargets.oceanFilterHz - 140) / 920) * 100))
  );
  const tensionPercent = Math.max(0, Math.min(100, Math.round(previewTargets.tensionLevel * 100)));

  return (
    <div
      className={`fixed inset-y-0 right-0 z-40 w-[332px] sm:w-[368px] max-w-[92vw] flex flex-col border-l pointer-events-auto ${scanlineClass}`}
      style={drawerSurfaceStyle}
      role="dialog"
      aria-label="Settings"
      data-testid="particle-fx-panel"
      data-hud-theme={hudConfig.theme}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between gap-2 px-4 py-3.5 border-b"
        style={{ borderColor: palette.divider }}
      >
        <div>
          <h2
            className="font-display font-extrabold text-base leading-tight"
            style={{ color: palette.textPrimary, textShadow: palette.textGlow }}
          >
            Settings
          </h2>
          <p className="text-[11px] mt-0.5" style={{ color: palette.textMuted }}>
            HUD theme, deep-sea audio synth &amp; particle FX
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close settings"
          className="w-8 h-8 rounded-sm border transition-colors cursor-pointer flex items-center justify-center text-sm font-bold shrink-0"
          style={{
            background: palette.btnBg,
            borderColor: palette.btnBorder,
            color: palette.btnText,
          }}
        >
          ✕
        </button>
      </div>

      {/* Segmented Section Tabs: HUD Theme | Audio Mixer | Particle FX */}
      <div
        className="px-4 py-2.5 border-b"
        style={{ borderColor: palette.divider }}
      >
        <div
          className="grid grid-cols-3 gap-1 p-1 rounded-sm border"
          role="tablist"
          aria-label="Settings sections"
          style={{
            background: palette.barTrackBg,
            borderColor: palette.barTrackBorder,
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'hud'}
            data-testid="settings-tab-hud"
            onClick={() => setActiveTab('hud')}
            className="py-1.5 px-1.5 rounded-xs font-display font-bold text-[11px] cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: activeTab === 'hud' ? palette.podActiveBg : 'transparent',
              color: activeTab === 'hud' ? palette.podActiveText : palette.textMuted,
            }}
          >
            HUD Theme
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'audio'}
            data-testid="settings-tab-audio"
            onClick={() => setActiveTab('audio')}
            className="py-1.5 px-1.5 rounded-xs font-display font-bold text-[11px] cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: activeTab === 'audio' ? palette.podActiveBg : 'transparent',
              color: activeTab === 'audio' ? palette.podActiveText : palette.textMuted,
            }}
          >
            Audio Mixer
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'fx'}
            data-testid="settings-tab-fx"
            onClick={() => {
              setActiveTab('fx');
              onPreview('all');
            }}
            className="py-1.5 px-1.5 rounded-xs font-display font-bold text-[11px] cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: activeTab === 'fx' ? palette.podActiveBg : 'transparent',
              color: activeTab === 'fx' ? palette.podActiveText : palette.textMuted,
            }}
          >
            Particle FX
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
        {activeTab === 'hud' ? (
          <div className="space-y-4" data-testid="hud-customization-panel">
            {/* Color Theme Picker */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span
                  className="font-mono-num text-[11px] font-bold tracking-wider"
                  style={{ color: palette.textMuted }}
                >
                  DISPLAY THEME
                </span>
                <span
                  className="font-mono-num text-[11px] font-bold"
                  style={{ color: palette.textAccent }}
                >
                  {palette.shortName}
                </span>
              </div>

              <div
                className="space-y-2"
                role="radiogroup"
                aria-label="HUD color theme"
              >
                {HUD_THEME_LIST.map((themeItem) => {
                  const selected = hudConfig.theme === themeItem.id;
                  return (
                    <button
                      key={themeItem.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      data-testid={`hud-theme-${themeItem.id}`}
                      onClick={() => handleSelectTheme(themeItem.id)}
                      className="w-full text-left p-3 rounded-sm border transition-colors cursor-pointer"
                      style={{
                        background: `rgba(${themeItem.panelRgb}, 0.94)`,
                        borderColor: selected
                          ? themeItem.textAccent
                          : themeItem.divider,
                        boxShadow: selected ? themeItem.panelShadow : 'none',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="font-display font-bold text-sm leading-tight"
                          style={{
                            color: themeItem.textPrimary,
                            textShadow: themeItem.textGlow,
                          }}
                        >
                          {themeItem.name}
                        </span>
                        <span
                          className="font-mono-num text-[10px] font-bold whitespace-nowrap"
                          style={{
                            color: selected
                              ? themeItem.textAccent
                              : themeItem.textMuted,
                          }}
                        >
                          {selected ? 'Active' : 'Select'}
                        </span>
                      </div>

                      <p
                        className="text-[11px] mt-1 leading-snug"
                        style={{ color: themeItem.textMuted }}
                      >
                        {themeItem.description}
                      </p>

                      {/* Mini Live Palette Swatches & Telemetry Preview Strip */}
                      <div className="flex items-center justify-between gap-3 mt-2.5 pt-2 border-t" style={{ borderColor: themeItem.divider }}>
                        <div className="flex items-center gap-1" aria-hidden="true">
                          {themeItem.swatches.map((hex) => (
                            <span
                              key={hex}
                              className="w-4 h-2.5 rounded-xs border"
                              style={{
                                backgroundColor: hex,
                                borderColor: themeItem.divider,
                              }}
                            />
                          ))}
                        </div>
                        <span
                          className="font-mono-num text-[10px] font-bold tracking-wide whitespace-nowrap"
                          style={{
                            color: themeItem.textScore,
                            textShadow: themeItem.textGlow,
                          }}
                        >
                          HULL 3/3 · AIR 180 · 042s
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Display Tweaks */}
            <div
              className="pt-3.5 border-t space-y-3"
              style={{ borderColor: palette.divider }}
            >
              <span
                className="block font-mono-num text-[11px] font-bold tracking-wider"
                style={{ color: palette.textMuted }}
              >
                INSTRUMENT DISPLAY
              </span>

              {/* CRT Scanlines Toggle */}
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div
                    className="text-xs font-semibold"
                    style={{ color: palette.textPrimary }}
                  >
                    CRT Scanline Texture
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: palette.textMuted }}
                  >
                    Subtle phosphor lines across HUD clusters
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="hud-toggle-scanlines"
                  aria-pressed={hudConfig.scanlines}
                  onClick={() =>
                    onChangeHudConfig({
                      ...hudConfig,
                      scanlines: !hudConfig.scanlines,
                    })
                  }
                  className="px-3 py-1.5 rounded-xs border font-mono-num text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  style={
                    hudConfig.scanlines
                      ? {
                          background: palette.podActiveBg,
                          borderColor: palette.podActiveBorder,
                          color: palette.podActiveText,
                        }
                      : {
                          background: palette.podInactiveBg,
                          borderColor: palette.podInactiveBorder,
                          color: palette.podInactiveText,
                        }
                  }
                >
                  {hudConfig.scanlines ? 'On' : 'Off'}
                </button>
              </div>

              {/* Panel Opacity Slider */}
              <div>
                <div className="flex justify-between font-mono-num text-[11px] mb-1">
                  <label
                    htmlFor="hud-panel-opacity"
                    style={{ color: palette.textPrimary }}
                  >
                    Panel Opacity
                  </label>
                  <span
                    className="font-bold"
                    style={{ color: palette.textAccent }}
                  >
                    {formatPercent(hudConfig.panelOpacity)}
                  </span>
                </div>
                <input
                  id="hud-panel-opacity"
                  data-testid="hud-opacity-slider"
                  type="range"
                  min={0.75}
                  max={0.98}
                  step={0.01}
                  value={hudConfig.panelOpacity}
                  onChange={(e) =>
                    onChangeHudConfig({
                      ...hudConfig,
                      panelOpacity: Number(e.target.value),
                    })
                  }
                  className="w-full cursor-pointer"
                  style={{ accentColor: palette.textAccent }}
                />
              </div>

              {/* Depth Screen Distortion & Chromatic Aberration Intensity */}
              <div>
                <div className="flex justify-between font-mono-num text-[11px] mb-1">
                  <label
                    htmlFor="hud-pressure-fx"
                    style={{ color: palette.textPrimary }}
                  >
                    Depth Distortion &amp; Chromatic FX
                  </label>
                  <span
                    className="font-bold"
                    style={{ color: palette.textAccent }}
                  >
                    {formatPercent(hudConfig.pressureFxIntensity)}
                  </span>
                </div>
                <input
                  id="hud-pressure-fx"
                  data-testid="hud-pressure-fx-slider"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={hudConfig.pressureFxIntensity}
                  onChange={(e) =>
                    onChangeHudConfig({
                      ...hudConfig,
                      pressureFxIntensity: Number(e.target.value),
                    })
                  }
                  className="w-full cursor-pointer"
                  style={{ accentColor: palette.textAccent }}
                />
              </div>

              {/* Objective Hint Strip Toggle */}
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div
                    className="text-xs font-semibold"
                    style={{ color: palette.textPrimary }}
                  >
                    Objective Hint Bar
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: palette.textMuted }}
                  >
                    Show stage briefing text at bottom-right
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="hud-toggle-objective-hint"
                  aria-pressed={hudConfig.showObjectiveHint}
                  onClick={() =>
                    onChangeHudConfig({
                      ...hudConfig,
                      showObjectiveHint: !hudConfig.showObjectiveHint,
                    })
                  }
                  className="px-3 py-1.5 rounded-xs border font-mono-num text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  style={
                    hudConfig.showObjectiveHint
                      ? {
                          background: palette.podActiveBg,
                          borderColor: palette.podActiveBorder,
                          color: palette.podActiveText,
                        }
                      : {
                          background: palette.podInactiveBg,
                          borderColor: palette.podInactiveBorder,
                          color: palette.podInactiveText,
                        }
                  }
                >
                  {hudConfig.showObjectiveHint ? 'Visible' : 'Hidden'}
                </button>
              </div>
            </div>
          </div>
        ) : activeTab === 'audio' ? (
          <div className="space-y-4" data-testid="audio-mixer-panel">
            {/* Synth Engine Power & Audition Controls */}
            <div
              className="rounded-sm border p-3 space-y-2.5"
              style={{
                background: palette.barTrackBg,
                borderColor: palette.divider,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div
                    className="font-mono-num text-[11px] font-bold tracking-wider"
                    style={{ color: palette.textPrimary }}
                  >
                    AMBIENT DEEP-SEA SYNTH
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: palette.textMuted }}>
                    Procedural currents, hull drone &amp; hydrophone chimes
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="audio-toggle-enabled"
                  aria-pressed={audioConfig.enabled}
                  onClick={() => updateAudioField('enabled', !audioConfig.enabled, false)}
                  className="px-3 py-1.5 rounded-xs border font-mono-num text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  style={
                    audioConfig.enabled
                      ? {
                          background: palette.podActiveBg,
                          borderColor: palette.podActiveBorder,
                          color: palette.podActiveText,
                        }
                      : {
                          background: palette.podInactiveBg,
                          borderColor: palette.podInactiveBorder,
                          color: palette.podInactiveText,
                        }
                  }
                >
                  {audioConfig.enabled ? 'Synth On' : 'Synth Off'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: palette.divider }}>
                <span className="text-[11px]" style={{ color: palette.textMuted }}>
                  {isMuted
                    ? 'HUD audio is muted — unmute to listen'
                    : 'Trigger a live chime & pressure pulse'}
                </span>
                <button
                  type="button"
                  data-testid="audio-audition-btn"
                  onClick={() => {
                    onAuditionAudio();
                    setLiveAudioTargets(soundEngine.getLiveTargets());
                  }}
                  className="px-2.5 py-1 rounded-xs border font-mono-num text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    background: palette.btnBg,
                    borderColor: palette.btnBorder,
                    color: palette.textAccent,
                  }}
                >
                  Audition Mix
                </button>
              </div>
            </div>

            {/* Soundscape Presets */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span
                  className="font-mono-num text-[11px] font-bold tracking-wider"
                  style={{ color: palette.textMuted }}
                >
                  SOUNDSCAPE PRESET
                </span>
                <span
                  className="font-mono-num text-[10px] font-bold uppercase"
                  style={{ color: palette.textAccent }}
                >
                  {audioConfig.preset === 'custom' ? 'Custom' : audioConfig.preset}
                </span>
              </div>
              <div
                className="grid grid-cols-2 gap-1.5"
                role="radiogroup"
                aria-label="Soundscape presets"
              >
                {AUDIO_PRESET_LIST.map((preset) => {
                  const active = audioConfig.preset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      data-testid={`audio-preset-${preset.id}`}
                      onClick={() => handleSelectAudioPreset(preset.id)}
                      className="px-2.5 py-2 rounded-sm border text-left transition-colors cursor-pointer"
                      style={
                        active
                          ? {
                              background: palette.btnBg,
                              borderColor: palette.textAccent,
                              color: palette.textPrimary,
                            }
                          : {
                              background: palette.barTrackBg,
                              borderColor: palette.divider,
                              color: palette.textPrimary,
                            }
                      }
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-display font-bold text-xs leading-tight">
                          {preset.name}
                        </span>
                        <span
                          className="font-mono-num text-[9px] uppercase font-bold shrink-0"
                          style={{ color: active ? palette.textAccent : palette.textMuted }}
                        >
                          {preset.scale === 'minor-pentatonic'
                            ? 'MINOR'
                            : preset.scale === 'phrygian'
                              ? 'PHRYG'
                              : preset.scale.toUpperCase()}
                        </span>
                      </div>
                      <div
                        className="text-[10px] mt-0.5 leading-snug line-clamp-2"
                        style={{ color: palette.textMuted }}
                      >
                        {preset.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Master & Bus Levels */}
            <div
              className="rounded-sm border p-3 space-y-2.5"
              style={{
                background: palette.barTrackBg,
                borderColor: palette.divider,
              }}
            >
              <span
                className="font-mono-num text-[11px] font-bold tracking-wider block"
                style={{ color: palette.textAccent }}
              >
                MASTER &amp; BUS MIX
              </span>

              <div>
                <div className="flex justify-between font-mono-num text-[11px] mb-1">
                  <label htmlFor="audio-master-vol" style={{ color: palette.textPrimary }}>
                    Master Output
                  </label>
                  <span className="font-bold" style={{ color: palette.textPrimary }}>
                    {formatPercent(audioConfig.masterVolume)}
                  </span>
                </div>
                <input
                  id="audio-master-vol"
                  data-testid="audio-slider-master"
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={audioConfig.masterVolume}
                  onChange={(e) => updateAudioField('masterVolume', Number(e.target.value), false)}
                  className="w-full cursor-pointer"
                  style={{ accentColor: palette.textAccent }}
                />
              </div>

              <div>
                <div className="flex justify-between font-mono-num text-[11px] mb-1">
                  <label htmlFor="audio-ambient-vol" style={{ color: palette.textPrimary }}>
                    Ambient Synth Bus
                  </label>
                  <span className="font-bold" style={{ color: palette.textPrimary }}>
                    {formatPercent(audioConfig.ambientVolume)}
                  </span>
                </div>
                <input
                  id="audio-ambient-vol"
                  data-testid="audio-slider-ambient"
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={audioConfig.ambientVolume}
                  onChange={(e) => updateAudioField('ambientVolume', Number(e.target.value), true)}
                  className="w-full cursor-pointer"
                  style={{ accentColor: palette.textAccent }}
                />
              </div>

              <div>
                <div className="flex justify-between font-mono-num text-[11px] mb-1">
                  <label htmlFor="audio-sfx-vol" style={{ color: palette.textPrimary }}>
                    Sound Effects Bus
                  </label>
                  <span className="font-bold" style={{ color: palette.textPrimary }}>
                    {formatPercent(audioConfig.sfxVolume)}
                  </span>
                </div>
                <input
                  id="audio-sfx-vol"
                  data-testid="audio-slider-sfx"
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={audioConfig.sfxVolume}
                  onChange={(e) => updateAudioField('sfxVolume', Number(e.target.value), false)}
                  className="w-full cursor-pointer"
                  style={{ accentColor: palette.textAccent }}
                />
              </div>
            </div>

            {/* 4 Procedural Synth Stems */}
            <div
              className="rounded-sm border p-3 space-y-2.5"
              style={{
                background: palette.barTrackBg,
                borderColor: palette.divider,
              }}
            >
              <span
                className="font-mono-num text-[11px] font-bold tracking-wider block"
                style={{ color: palette.textAccent }}
              >
                PROCEDURAL STEMS
              </span>

              <div>
                <div className="flex justify-between font-mono-num text-[11px] mb-1">
                  <label htmlFor="audio-stem-currents" style={{ color: palette.textPrimary }}>
                    Ocean Currents
                  </label>
                  <span className="font-bold" style={{ color: palette.textPrimary }}>
                    {formatPercent(audioConfig.oceanCurrents)}
                  </span>
                </div>
                <input
                  id="audio-stem-currents"
                  data-testid="audio-slider-currents"
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={audioConfig.oceanCurrents}
                  onChange={(e) => updateAudioField('oceanCurrents', Number(e.target.value), true)}
                  className="w-full cursor-pointer"
                  style={{ accentColor: palette.airFill }}
                />
              </div>

              <div>
                <div className="flex justify-between font-mono-num text-[11px] mb-1">
                  <label htmlFor="audio-stem-drone" style={{ color: palette.textPrimary }}>
                    Abyssal Hull Drone
                  </label>
                  <span className="font-bold" style={{ color: palette.textPrimary }}>
                    {formatPercent(audioConfig.abyssalDrone)}
                  </span>
                </div>
                <input
                  id="audio-stem-drone"
                  data-testid="audio-slider-drone"
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={audioConfig.abyssalDrone}
                  onChange={(e) => updateAudioField('abyssalDrone', Number(e.target.value), true)}
                  className="w-full cursor-pointer"
                  style={{ accentColor: palette.hullFill }}
                />
              </div>

              <div>
                <div className="flex justify-between font-mono-num text-[11px] mb-1">
                  <label htmlFor="audio-stem-chimes" style={{ color: palette.textPrimary }}>
                    Hydrophone Chimes
                  </label>
                  <span className="font-bold" style={{ color: palette.textPrimary }}>
                    {formatPercent(audioConfig.sonarChimes)}
                  </span>
                </div>
                <input
                  id="audio-stem-chimes"
                  data-testid="audio-slider-chimes"
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={audioConfig.sonarChimes}
                  onChange={(e) => updateAudioField('sonarChimes', Number(e.target.value), true)}
                  className="w-full cursor-pointer"
                  style={{ accentColor: palette.textAccent }}
                />
              </div>

              <div>
                <div className="flex justify-between font-mono-num text-[11px] mb-1">
                  <label htmlFor="audio-stem-tension" style={{ color: palette.textPrimary }}>
                    Pressure Tension Pulse
                  </label>
                  <span className="font-bold" style={{ color: palette.textPrimary }}>
                    {formatPercent(audioConfig.tensionPulse)}
                  </span>
                </div>
                <input
                  id="audio-stem-tension"
                  data-testid="audio-slider-tension"
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={audioConfig.tensionPulse}
                  onChange={(e) => updateAudioField('tensionPulse', Number(e.target.value), true)}
                  className="w-full cursor-pointer"
                  style={{ accentColor: palette.textDanger }}
                />
              </div>

              <div>
                <div className="flex justify-between font-mono-num text-[11px] mb-1">
                  <label htmlFor="audio-stem-creaks" style={{ color: palette.textPrimary }}>
                    Hull Creak Filters
                  </label>
                  <span className="font-bold" style={{ color: palette.textPrimary }}>
                    {formatPercent(audioConfig.hullCreaks)}
                  </span>
                </div>
                <input
                  id="audio-stem-creaks"
                  data-testid="audio-slider-creaks"
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={audioConfig.hullCreaks}
                  onChange={(e) => updateAudioField('hullCreaks', Number(e.target.value), true)}
                  className="w-full cursor-pointer"
                  style={{ accentColor: palette.textWarning }}
                />
              </div>
            </div>

            {/* Dynamic Gameplay Reactivity & Live Acoustic Telemetry */}
            <div
              className="rounded-sm border p-3 space-y-2.5"
              style={{
                background: palette.barTrackBg,
                borderColor: palette.divider,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div
                    className="text-xs font-semibold"
                    style={{ color: palette.textPrimary }}
                  >
                    Dynamic Depth Reactivity
                  </div>
                  <div className="text-[11px]" style={{ color: palette.textMuted }}>
                    Modulate hull creaks, filters &amp; pulse from depth
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="audio-toggle-reactivity"
                  aria-pressed={audioConfig.dynamicReactivity}
                  onClick={() =>
                    updateAudioField('dynamicReactivity', !audioConfig.dynamicReactivity, false)
                  }
                  className="px-2.5 py-1.5 rounded-xs border font-mono-num text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  style={
                    audioConfig.dynamicReactivity
                      ? {
                          background: palette.podActiveBg,
                          borderColor: palette.podActiveBorder,
                          color: palette.podActiveText,
                        }
                      : {
                          background: palette.podInactiveBg,
                          borderColor: palette.podInactiveBorder,
                          color: palette.podInactiveText,
                        }
                  }
                >
                  {audioConfig.dynamicReactivity ? 'Live' : 'Static'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t" style={{ borderColor: palette.divider }}>
                <div>
                  <div className="flex justify-between font-mono-num text-[10px] mb-1">
                    <span style={{ color: palette.textMuted }}>CUTOFF</span>
                    <span className="font-bold" style={{ color: palette.textPrimary }}>
                      {Math.round(previewTargets.oceanFilterHz)} Hz
                    </span>
                  </div>
                  <div
                    className="h-1.5 rounded-xs overflow-hidden"
                    style={{ background: palette.divider }}
                  >
                    <div
                      className="h-full transition-all duration-200"
                      style={{
                        width: `${cutoffPercent}%`,
                        background: palette.airFill,
                      }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between font-mono-num text-[10px] mb-1">
                    <span style={{ color: palette.textMuted }}>TENSION</span>
                    <span className="font-bold" style={{ color: palette.textPrimary }}>
                      {tensionPercent}% · {Math.round(previewTargets.tensionTempoBpm)} BPM
                    </span>
                  </div>
                  <div
                    className="h-1.5 rounded-xs overflow-hidden"
                    style={{ background: palette.divider }}
                  >
                    <div
                      className="h-full transition-all duration-200"
                      style={{
                        width: `${tensionPercent}%`,
                        background: tensionPercent > 55 ? palette.textDanger : palette.textAccent,
                      }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between font-mono-num text-[10px] mb-1">
                    <span style={{ color: palette.textMuted }}>PRESSURE</span>
                    <span className="font-bold" style={{ color: palette.textPrimary }}>
                      {previewTargets.pressureAtm.toFixed(1)} ATM
                    </span>
                  </div>
                  <div
                    className="h-1.5 rounded-xs overflow-hidden"
                    style={{ background: palette.divider }}
                  >
                    <div
                      className="h-full transition-all duration-200"
                      style={{
                        width: `${Math.max(4, Math.min(100, Math.round(previewTargets.pressureIntensity * 100)))}%`,
                        background:
                          previewTargets.pressureIntensity > 0.65
                            ? palette.textDanger
                            : palette.textWarning,
                      }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between font-mono-num text-[10px] mb-1">
                    <span style={{ color: palette.textMuted }}>CREAK BPF</span>
                    <span className="font-bold" style={{ color: palette.textPrimary }}>
                      {Math.round(previewTargets.creakFilterHz)} Hz · Q{previewTargets.creakFilterQ.toFixed(1)}
                    </span>
                  </div>
                  <div
                    className="h-1.5 rounded-xs overflow-hidden"
                    style={{ background: palette.divider }}
                  >
                    <div
                      className="h-full transition-all duration-200"
                      style={{
                        width: `${Math.max(8, Math.min(100, Math.round((previewTargets.creakFilterQ / 9.6) * 100)))}%`,
                        background: palette.textWarning,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Presets */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono-num text-[11px] font-bold tracking-wider text-[#9AC0D4]">
                  EMITTER PRESET
                </span>
                <span className="font-mono-num text-[10px] text-[#FFD166] uppercase">
                  {config.preset === 'custom' ? 'Custom' : config.preset}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Particle presets">
                {PARTICLE_PRESET_LIST.map((preset) => {
                  const active = config.preset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`fx-preset-${preset.id}`}
                      aria-pressed={active}
                      onClick={() => handleSelectPreset(preset.id)}
                      className={`px-2.5 py-2 rounded-sm border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#123044] border-[#FFD166] text-[#F4F9FC]'
                          : 'bg-[#091A26] border-[#223C4E] text-[#A8C8DA] hover:border-[#5D95B0]'
                      }`}
                    >
                      <div className="font-display font-bold text-xs whitespace-nowrap">
                        {preset.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Channel 1: Water Bubbles */}
            <div className="pt-3 border-t border-[#1B3345] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono-num text-[11px] font-bold tracking-wider text-[#8CEBFF]">
                  WATER BUBBLES
                </span>
                <button
                  type="button"
                  data-testid="fx-test-bubbles"
                  onClick={() => onPreview('bubbles')}
                  className="px-2 py-0.5 rounded-xs bg-[#0D2A3A] border border-[#56C6E8]/55 text-[10px] font-mono-num font-bold text-[#9BEFFF] hover:border-[#9BEFFF] cursor-pointer whitespace-nowrap"
                >
                  Test Bubbles
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1" role="group" aria-label="Water bubble style">
                {BUBBLE_STYLES.map((st) => {
                  const active = config.bubbleStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateField('bubbleStyle', st.id, 'bubbles')}
                      className={`py-1.5 rounded-xs border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#12384A] border-[#8CEBFF] text-[#F4F9FC]'
                          : 'bg-[#091A26] border-[#203848] text-[#8EB4C9] hover:text-[#E6F1F5]'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2">
                <div>
                  <div className="flex justify-between font-mono-num text-[11px] mb-1">
                    <label htmlFor="fx-bubble-density" className="text-[#A8C8DA]">
                      Bubble Density
                    </label>
                    <span className="text-[#F4F9FC] font-bold">
                      {formatPercent(config.bubbleDensity)}
                    </span>
                  </div>
                  <input
                    id="fx-bubble-density"
                    type="range"
                    min={0.3}
                    max={2.0}
                    step={0.05}
                    value={config.bubbleDensity}
                    onChange={(e) =>
                      updateField('bubbleDensity', Number(e.target.value), 'bubbles')
                    }
                    className="w-full accent-[#8CEBFF] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-mono-num text-[11px] mb-1">
                    <label htmlFor="fx-bubble-size" className="text-[#A8C8DA]">
                      Bubble Scale
                    </label>
                    <span className="text-[#F4F9FC] font-bold">
                      {formatPercent(config.bubbleSize)}
                    </span>
                  </div>
                  <input
                    id="fx-bubble-size"
                    type="range"
                    min={0.6}
                    max={1.7}
                    step={0.05}
                    value={config.bubbleSize}
                    onChange={(e) => updateField('bubbleSize', Number(e.target.value), 'bubbles')}
                    className="w-full accent-[#8CEBFF] cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Channel 2: Ballast Venting */}
            <div className="pt-3 border-t border-[#1B3345] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono-num text-[11px] font-bold tracking-wider text-[#FFD166]">
                  BALLAST VENTING
                </span>
                <button
                  type="button"
                  data-testid="fx-test-vent"
                  onClick={() => onPreview('vent')}
                  className="px-2 py-0.5 rounded-xs bg-[#2C2412] border border-[#FFD166]/55 text-[10px] font-mono-num font-bold text-[#FFD166] hover:border-[#FFD166] cursor-pointer whitespace-nowrap"
                >
                  Test Vent
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1" role="group" aria-label="Ballast vent style">
                {VENT_STYLES.map((st) => {
                  const active = config.ventStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateField('ventStyle', st.id, 'vent')}
                      className={`py-1.5 rounded-xs border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#2B2514] border-[#FFD166] text-[#F4F9FC]'
                          : 'bg-[#091A26] border-[#203848] text-[#8EB4C9] hover:text-[#E6F1F5]'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2">
                <div>
                  <div className="flex justify-between font-mono-num text-[11px] mb-1">
                    <label htmlFor="fx-vent-intensity" className="text-[#A8C8DA]">
                      Plume Pressure
                    </label>
                    <span className="text-[#F4F9FC] font-bold">
                      {formatPercent(config.ventIntensity)}
                    </span>
                  </div>
                  <input
                    id="fx-vent-intensity"
                    type="range"
                    min={0.3}
                    max={2.0}
                    step={0.05}
                    value={config.ventIntensity}
                    onChange={(e) => updateField('ventIntensity', Number(e.target.value), 'vent')}
                    className="w-full accent-[#FFD166] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-mono-num text-[11px] mb-1">
                    <label htmlFor="fx-trail-length" className="text-[#A8C8DA]">
                      Streak Length
                    </label>
                    <span className="text-[#F4F9FC] font-bold">
                      {formatPercent(config.trailLength)}
                    </span>
                  </div>
                  <input
                    id="fx-trail-length"
                    type="range"
                    min={0.4}
                    max={2.0}
                    step={0.05}
                    value={config.trailLength}
                    onChange={(e) => updateField('trailLength', Number(e.target.value), 'vent')}
                    className="w-full accent-[#FFD166] cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Channel 3: Hazard Sparks */}
            <div className="pt-3 border-t border-[#1B3345] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono-num text-[11px] font-bold tracking-wider text-[#FF8AA5]">
                  HAZARD SPARKS
                </span>
                <button
                  type="button"
                  data-testid="fx-test-sparks"
                  onClick={() => onPreview('sparks')}
                  className="px-2 py-0.5 rounded-xs bg-[#2C1520] border border-[#EF476F]/60 text-[10px] font-mono-num font-bold text-[#FF8AA5] hover:border-[#EF476F] cursor-pointer whitespace-nowrap"
                >
                  Test Sparks
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1" role="group" aria-label="Hazard spark style">
                {SPARK_STYLES.map((st) => {
                  const active = config.sparkStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateField('sparkStyle', st.id, 'sparks')}
                      className={`py-1.5 rounded-xs border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#2C1622] border-[#EF476F] text-[#F4F9FC]'
                          : 'bg-[#091A26] border-[#203848] text-[#8EB4C9] hover:text-[#E6F1F5]'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2">
                <div>
                  <div className="flex justify-between font-mono-num text-[11px] mb-1">
                    <label htmlFor="fx-spark-intensity" className="text-[#A8C8DA]">
                      Spark Burst
                    </label>
                    <span className="text-[#F4F9FC] font-bold">
                      {formatPercent(config.sparkIntensity)}
                    </span>
                  </div>
                  <input
                    id="fx-spark-intensity"
                    type="range"
                    min={0.3}
                    max={2.0}
                    step={0.05}
                    value={config.sparkIntensity}
                    onChange={(e) => updateField('sparkIntensity', Number(e.target.value), 'sparks')}
                    className="w-full accent-[#EF476F] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-mono-num text-[11px] mb-1">
                    <label htmlFor="fx-glow-strength" className="text-[#A8C8DA]">
                      Core Glow
                    </label>
                    <span className="text-[#F4F9FC] font-bold">
                      {formatPercent(config.glowStrength)}
                    </span>
                  </div>
                  <input
                    id="fx-glow-strength"
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.05}
                    value={config.glowStrength}
                    onChange={(e) => updateField('glowStrength', Number(e.target.value), 'sparks')}
                    className="w-full accent-[#2EE6A6] cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div
        className="px-4 py-3 border-t flex items-center justify-between gap-2"
        style={{ borderColor: palette.divider }}
      >
        <button
          type="button"
          data-testid="settings-reset-btn"
          onClick={handleReset}
          className="px-3 py-2 rounded-sm border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          style={{
            background: palette.podInactiveBg,
            borderColor: palette.podInactiveBorder,
            color: palette.podInactiveText,
          }}
        >
          Reset Defaults
        </button>
        <button
          type="button"
          onClick={onClose}
          className="px-5 py-2 rounded-sm font-display font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
          style={{
            background: palette.podActiveBg,
            color: palette.podActiveText,
          }}
        >
          Done
        </button>
      </div>
    </div>
  );
}
