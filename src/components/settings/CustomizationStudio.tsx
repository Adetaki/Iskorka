import {
  Check,
  Droplets,
  Hexagon,
  Layers,
  Palette,
  RotateCcw,
  Snowflake,
  Sparkles,
} from '../ui/onyx-icons';
import {
  BACKDROP_STYLES,
  getVisibleThemePresets,
  isHolidaySeasonActive,
  MATERIAL_STYLES,
  METAL_FINISHES,
  THEME_PRESETS,
  useThemeStore,
  type BackdropStyle,
  type ThemePalette,
} from '../../store/useThemeStore';
import { pushToast } from '../../store/useToastStore';
import { useT } from '../../i18n';
import { CollapsibleSection } from './CollapsibleSection';

const MATERIAL_ICONS: Record<'glass' | 'metal' | 'matte', React.ComponentType<{ className?: string }>> = {
  glass: Droplets,
  metal: Hexagon,
  matte: Layers,
};

const BACKDROP_PREVIEWS: Record<BackdropStyle, string> = {
  cosmos:
    'radial-gradient(circle at 22% 26%, rgba(255,255,255,0.85) 0 1px, transparent 2px), radial-gradient(circle at 68% 40%, rgba(255,255,255,0.65) 0 1px, transparent 2px), radial-gradient(circle at 42% 72%, rgba(201,184,255,0.8) 0 1.4px, transparent 2.5px), linear-gradient(140deg, #171233, #0c0919)',
  aurora:
    'radial-gradient(60% 80% at 20% 20%, rgba(var(--iskorka-accent-rgb), 0.75), transparent 70%), radial-gradient(60% 80% at 82% 64%, rgba(var(--iskorka-accent-2-rgb), 0.5), transparent 70%), linear-gradient(140deg, #101026, #0b0918)',
  plain: 'linear-gradient(140deg, var(--iskorka-surface), var(--iskorka-bg))',
};

function SwatchPreview({ palette }: { palette: ThemePalette }) {
  return (
    <span
      className="studio-preset-preview"
      style={{
        background: `linear-gradient(135deg, ${palette.bg} 0%, ${palette.surface} 46%, ${palette.accent} 100%)`,
      }}
      aria-hidden
    >
      <i style={{ background: palette.bg }} />
      <i style={{ background: palette.surface }} />
      <i style={{ background: palette.accent }} />
      <i style={{ background: palette.accentSecondary }} />
    </span>
  );
}

export function CustomizationStudio() {
  const t = useT();
  const {
    activeTheme,
    customPalette,
    ui,
    selectPreset,
    enableCustomTheme,
    updateCustomColor,
    setUiPref,
    resetUiPrefs,
    resetThemes,
  } = useThemeStore();

  // Новогодние темы временные: видны только в праздничном окне (до 5 января).
  const holidaySeason = isHolidaySeasonActive();
  const visiblePresets = getVisibleThemePresets();

  const handleSelectPreset = (id: (typeof THEME_PRESETS)[number]['id']) => {
    selectPreset(id);
    pushToast(t(`theme.${id}.name`), { description: t('toast.themeApplied'), icon: 'sparkles' });
  };

  const handleSelectFinish = (finish: (typeof METAL_FINISHES)[number]) => {
    setUiPref('metalFinish', finish.id);
  };

  const isLiquid = ui.material === 'liquid-glass';
  const isMetal = ui.material === 'metallic';

  return (
    <>
      {/* === СТУДИЯ ОФОРМЛЕНИЯ === */}
      <CollapsibleSection
        title={t('settings.themes')}
        subtitle={t('settings.themesSubtitle')}
        icon={<Palette className="w-4 h-4" />}
        defaultOpen={true}
        rightSlot={
          <button
            type="button"
            onClick={() => {
              resetThemes();
              pushToast(t('toast.themeReset'), { icon: 'sparkles' });
            }}
            className="studio-ghost-btn"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{t('common.reset')}</span>
          </button>
        }
      >
        <div className="studio-stack">
          {/* Материал поверхности */}
          <div className="studio-block">
            <div className="studio-block-head">
              <span className="studio-block-icon">
                <Droplets className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="studio-block-title">{t('studio.material.title')}</div>
                <div className="studio-block-hint">{t('studio.material.hint')}</div>
              </div>
            </div>
            <div className="studio-material-grid">
              {MATERIAL_STYLES.map((style) => {
                const Icon = MATERIAL_ICONS[style.icon];
                const selected = ui.material === style.id;
                return (
                  <button
                    type="button"
                    key={style.id}
                    onClick={() => {
                      setUiPref('material', style.id);
                      pushToast(t(style.nameKey), { description: t('toast.materialApplied'), icon: 'sparkles' });
                    }}
                    className={`studio-material-card studio-material-card--${style.id} ${selected ? 'is-selected' : ''}`}
                    aria-pressed={selected}
                  >
                    <span className="studio-material-icon">
                      <Icon className="w-5 h-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="studio-material-name">{t(style.nameKey)}</span>
                      <span className="studio-material-hint">{t(style.hintKey)}</span>
                    </span>
                    {selected && <Check className="w-4 h-4 shrink-0 studio-check" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="studio-two-col">
            {/* Металлическая отделка */}
            <div className="studio-block">
              <div className="studio-block-head">
                <span className="studio-block-icon">
                  <Hexagon className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="studio-block-title">{t('studio.finish.title')}</div>
                  <div className="studio-block-hint">
                    {isMetal ? t('studio.finish.hint') : t('studio.finish.inactiveHint')}
                  </div>
                </div>
              </div>
              <div className={`studio-finish-grid ${isMetal ? '' : 'is-muted'}`}>
                {METAL_FINISHES.map((finish) => {
                  const selected = ui.metalFinish === finish.id;
  
                  return (
                    <button
                      type="button"
                      key={finish.id}
                      onClick={() => handleSelectFinish(finish)}
                      aria-pressed={selected}
                      title={t(finish.nameKey)}
                      className={`studio-finish ${selected ? 'is-selected' : ''}`}
                    >
                      <span
                        className="studio-finish-swatch"
                        style={{
                          background: `linear-gradient(140deg, ${finish.swatch[0]} 0%, ${finish.swatch[1]} 52%, ${finish.swatch[2]} 100%)`,
                        }}
                      >
                        {selected ? <Check className="w-3.5 h-3.5" /> : null}
                      </span>
                      <span className="studio-finish-name">{t(finish.nameKey)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Фон и плотность */}
            <div className="studio-block">
              <div className="studio-block-head">
                <span className="studio-block-icon">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="studio-block-title">{t('studio.backdrop.title')}</div>
                  <div className="studio-block-hint">{t('studio.backdrop.hint')}</div>
                </div>
              </div>
              <div className="studio-backdrop-grid">
                {BACKDROP_STYLES.map((item) => {
                  const selected = ui.backdrop === item.id;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => setUiPref('backdrop', item.id)}
                      aria-pressed={selected}
                      className={`studio-backdrop ${selected ? 'is-selected' : ''}`}
                      title={t(item.hintKey)}
                    >
                      <span
                        className="studio-backdrop-preview"
                        style={{ background: BACKDROP_PREVIEWS[item.id] }}
                      />
                      <span className="studio-backdrop-name">{t(item.nameKey)}</span>
                    </button>
                  );
                })}
              </div>

              <div className="studio-density-row">
                <span className="studio-inline-label">{t('studio.density.title')}</span>
                <div className="studio-segmented">
                  {(['comfortable', 'compact'] as const).map((density) => (
                    <button
                      type="button"
                      key={density}
                      onClick={() => setUiPref('density', density)}
                      className={ui.density === density ? 'is-active' : ''}
                    >
                      {t(`studio.density.${density}`)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Тонкая настройка поверхности */}
          <div className="studio-block">
            <div className="studio-block-head">
              <span className="studio-block-icon">
                <Palette className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="studio-block-title">{t('studio.sliders.title')}</div>
                <div className="studio-block-hint">{t('studio.sliders.hint')}</div>
              </div>
            </div>
            <div className="studio-sliders-grid">
              <label className="studio-slider">
                <span className="studio-slider-head">
                  <span>{t('settings.cornerRadius')}</span>
                  <span className="font-mono normal-case">{ui.cornerRadius}px</span>
                </span>
                <input
                  type="range"
                  min={4}
                  max={28}
                  step={1}
                  value={ui.cornerRadius}
                  onChange={(e) => setUiPref('cornerRadius', Number(e.target.value))}
                />
              </label>

              <label className="studio-slider">
                <span className="studio-slider-head">
                  <span>{t('settings.fontScale')}</span>
                  <span className="font-mono normal-case">{Math.round(ui.fontScale * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0.85}
                  max={1.2}
                  step={0.05}
                  value={ui.fontScale}
                  onChange={(e) => setUiPref('fontScale', Number(e.target.value))}
                />
              </label>

              <label className={`studio-slider ${isLiquid ? '' : 'is-disabled'}`}>
                <span className="studio-slider-head">
                  <span>{t('settings.glassBlur')}</span>
                  <span className="font-mono normal-case">{ui.glassBlur}px</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={1}
                  value={ui.glassBlur}
                  disabled={!isLiquid}
                  onChange={(e) => setUiPref('glassBlur', Number(e.target.value))}
                />
              </label>

              <label className={`studio-slider ${isLiquid ? '' : 'is-disabled'}`}>
                <span className="studio-slider-head">
                  <span>{t('studio.glassOpacity')}</span>
                  <span className="font-mono normal-case">{ui.glassOpacity}%</span>
                </span>
                <input
                  type="range"
                  min={20}
                  max={92}
                  step={2}
                  value={ui.glassOpacity}
                  disabled={!isLiquid}
                  onChange={(e) => setUiPref('glassOpacity', Number(e.target.value))}
                />
              </label>

              <label className={`studio-slider ${isMetal ? '' : 'is-disabled'}`}>
                <span className="studio-slider-head">
                  <span>{t('studio.metalIntensity')}</span>
                  <span className="font-mono normal-case">{ui.metalIntensity}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={ui.metalIntensity}
                  disabled={!isMetal}
                  onChange={(e) => setUiPref('metalIntensity', Number(e.target.value))}
                />
              </label>

              <label className="studio-slider">
                <span className="studio-slider-head">
                  <span>{t('studio.specular')}</span>
                  <span className="font-mono normal-case">{ui.specular}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={ui.specular}
                  onChange={(e) => setUiPref('specular', Number(e.target.value))}
                />
              </label>

              <label className="studio-slider">
                <span className="studio-slider-head">
                  <span>{t('settings.ambientIntensity')}</span>
                  <span className="font-mono normal-case">{ui.ambientIntensity}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={ui.ambientIntensity}
                  onChange={(e) => setUiPref('ambientIntensity', Number(e.target.value))}
                />
              </label>
            </div>
          </div>

          {/* Пресеты палитр */}
          <div className="studio-block">
            <div className="studio-block-head">
              <span className="studio-block-icon">
                <Sparkles className="w-4 h-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="studio-block-title">{t('studio.presets.title')}</div>
                <div className="studio-block-hint">{t('studio.presets.hint')}</div>
              </div>
            </div>
            {holidaySeason && (
              <div className="studio-season-banner" role="note">
                <span className="studio-season-banner-icon">
                  <Snowflake className="w-4 h-4" />
                </span>
                <span className="studio-season-banner-text">{t('studio.seasonalNotice')}</span>
                <span className="studio-season-banner-badge">NEW</span>
              </div>
            )}
            <div className="studio-preset-grid">
              {visiblePresets.map((preset) => {
                const selected = activeTheme === preset.id;

                return (
                  <button
                    type="button"
                    key={preset.id}
                    onClick={() => handleSelectPreset(preset.id)}
                    aria-pressed={selected}
                    className={`studio-preset ${selected ? 'is-selected' : ''} ${
                      preset.seasonal ? 'studio-preset--seasonal' : ''
                    }`}
                  >
                    <SwatchPreview palette={preset.palette} />
                    <div className="min-w-0 flex-1 text-left">
                      <div className="studio-preset-name">
                        <span className="truncate">{t(`theme.${preset.id}.name`)}</span>
                        {preset.seasonal && <span className="studio-preset-new">NEW</span>}
                      </div>
                      <div className="studio-preset-tagline">{t(`theme.${preset.id}.tagline`)}</div>
                      {preset.seasonal && (
                        <div className="studio-preset-limited">{t('studio.seasonalLimited')}</div>
                      )}
                    </div>
                    {selected && <Check className="w-4 h-4 studio-check shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Своя палитра */}
          <div className={`studio-block studio-custom ${activeTheme === 'custom' ? 'is-selected' : ''}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="studio-block-title">{t('settings.customTheme')}</div>
                <div className="studio-block-hint">{t('settings.customThemeHint')}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  enableCustomTheme();
                  pushToast(t('settings.customTheme'), { description: t('settings.customActive'), icon: 'sparkles' });
                }}
                className={activeTheme === 'custom' ? 'studio-primary-btn' : 'studio-ghost-btn'}
              >
                {activeTheme === 'custom' ? t('settings.customActive') : t('settings.customEnable')}
              </button>
            </div>

            <div className="studio-custom-grid">
              {(
                [
                  ['bg', 'settings.colorBg'],
                  ['surface', 'settings.colorSurface'],
                  ['playerBg', 'settings.colorPlayer'],
                  ['accent', 'settings.colorAccent'],
                  ['accentSecondary', 'settings.colorAccent2'],
                  ['lyricsAccent', 'settings.colorLyrics'],
                ] as const
              ).map(([key, labelKey]) => (
                <label key={key} className="studio-color-field">
                  <span className="truncate">{t(labelKey)}</span>
                  <input
                    type="color"
                    value={customPalette[key]}
                    onChange={(e) => updateCustomColor(key, e.target.value)}
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button type="button" onClick={resetUiPrefs} className="studio-ghost-btn">
              <RotateCcw className="w-3 h-3" />
              <span>{t('studio.resetUi')}</span>
            </button>
          </div>
        </div>
      </CollapsibleSection>
    </>
  );
}
