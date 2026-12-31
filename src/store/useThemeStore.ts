import { create } from 'zustand';

export type PresetThemeId =
  | 'iskorka'
  | 'newyear'
  | 'newyear-night'
  | 'crimson'
  | 'cyber'
  | 'moss'
  | 'gold'
  | 'frost'
  | 'aurora'
  | 'sakura'
  | 'ember'
  | 'nebula'
  | 'velvet'
  | 'quartz'
  | 'custom';

export type MaterialStyle = 'liquid-glass' | 'metallic' | 'solid';
export type MetalFinish = 'violet' | 'silver' | 'obsidian' | 'champagne' | 'rose';
export type BackdropStyle = 'cosmos' | 'aurora' | 'plain';
export type UiDensity = 'comfortable' | 'compact';

export interface ThemePalette {
  bg: string;
  surface: string;
  accent: string;
  accentSecondary: string;
  playerBg: string;
  lyricsAccent: string;
}

export interface ThemePreset {
  id: Exclude<PresetThemeId, 'custom'>;
  name: string;
  tagline: string;
  palette: ThemePalette;
  /** Эксклюзивные палитры Iskorka Premium. */
  premium?: boolean;
  /** Временная сезонная тема (новогодняя): доступна только в праздничном окне. */
  seasonal?: boolean;
}

/**
 * Новогодние темы живут до 5 января включительно.
 * Окно сезона: с 15 декабря по 5 января. После 5 января пресеты
 * скрываются из студии, а активная новогодняя тема при загрузке
 * мягко откатывается на тему по умолчанию.
 */
export function isHolidaySeasonActive(now: Date = new Date()): boolean {
  const month = now.getMonth(); // 0 = январь, 11 = декабрь
  const day = now.getDate();
  return (month === 11 && day >= 15) || (month === 0 && day <= 5);
}

/** Дата окончания новогоднего сезона (5 января, 23:59). */
export function holidaySeasonEndsAt(now: Date = new Date()): Date {
  const year = now.getFullYear();
  if (now.getMonth() === 0 && now.getDate() <= 5) {
    return new Date(year, 0, 5, 23, 59, 59);
  }
  return new Date(year + 1, 0, 5, 23, 59, 59);
}

export const SEASONAL_THEME_IDS: ReadonlyArray<PresetThemeId> = ['newyear', 'newyear-night'];

/** Пресеты, видимые в студии прямо сейчас (сезонные — только в праздничном окне). */
export function getVisibleThemePresets(now: Date = new Date()): ThemePreset[] {
  const holiday = isHolidaySeasonActive(now);
  return THEME_PRESETS.filter((preset) => !preset.seasonal || holiday);
}

export interface MetalFinishOption {
  id: MetalFinish;
  nameKey: string;
  swatch: [string, string, string];
  premium?: boolean;
}

export interface MaterialStyleOption {
  id: MaterialStyle;
  nameKey: string;
  hintKey: string;
  icon: 'glass' | 'metal' | 'matte';
}

export interface BackdropStyleOption {
  id: BackdropStyle;
  nameKey: string;
  hintKey: string;
}

export interface UiPreferences {
  compactSidebar: boolean;
  showWaveButton: boolean;
  showLyricsButton: boolean;
  showQueueButton: boolean;
  reduceMotion: boolean;
  playerGlow: boolean;
  pageTransitions: boolean;
  showTrackNumbers: boolean;
  showTrackAlbum: boolean;
  showSpectrum: boolean;
  cornerRadius: number;
  fontScale: number;
  /** Материал поверхности: жидкое стекло, металл или матовый. */
  material: MaterialStyle;
  /** Оттенок металла при material = metallic. */
  metalFinish: MetalFinish;
  /** Сила размытия «жидкого стекла», px. */
  glassBlur: number;
  /** Плотность стеклянных поверхностей, 20..92 (%). */
  glassOpacity: number;
  /** Сила бликов и светового канта, 0..100. */
  specular: number;
  /** Выразительность металлического градиента, 0..100. */
  metalIntensity: number;
  /** Фоновая сцена: космос, сияние или спокойный градиент. */
  backdrop: BackdropStyle;
  /** Плотность интерфейса. */
  density: UiDensity;
  /** Красить акцент под обложку текущего трека. */
  dynamicAccent: boolean;
  /** Праздничные новогодние украшения интерфейса. */
  holidayDecor: boolean;
  /** Показывать обложку трека размытым фоном приложения. */
  artworkBackground: boolean;
  /** Насыщенность фонового сияния, 0..100. */
  ambientIntensity: number;
}

export const DEFAULT_CUSTOM_PALETTE: ThemePalette = {
  bg: '#0b0718',
  surface: '#141026',
  accent: '#9d82f7',
  accentSecondary: '#c9b8ff',
  playerBg: '#0d0a1c',
  lyricsAccent: '#c9b8ff',
};

export const DEFAULT_UI_PREFERENCES: UiPreferences = {
  compactSidebar: false,
  showWaveButton: true,
  showLyricsButton: true,
  showQueueButton: true,
  reduceMotion: false,
  playerGlow: true,
  pageTransitions: true,
  showTrackNumbers: true,
  showTrackAlbum: true,
  showSpectrum: true,
  cornerRadius: 16,
  fontScale: 1,
  material: 'liquid-glass',
  metalFinish: 'violet',
  glassBlur: 22,
  glassOpacity: 58,
  specular: 70,
  metalIntensity: 65,
  backdrop: 'cosmos',
  density: 'comfortable',
  dynamicAccent: true,
  holidayDecor: true,
  artworkBackground: true,
  ambientIntensity: 45,
};

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'newyear',
    name: 'Новогодняя',
    tagline: 'Тёплая карамель, праздничный красный и золото',
    seasonal: true,
    palette: {
      bg: '#f6e7d0',
      surface: '#fffaf0',
      accent: '#d41f3c',
      accentSecondary: '#ef9f3a',
      playerBg: '#fff5e6',
      lyricsAccent: '#c81e3a',
    },
  },
  {
    id: 'newyear-night',
    name: 'Новогодняя ночь',
    tagline: 'Тёмное небо, гирлянды, рубиновый и золотой свет',
    seasonal: true,
    palette: {
      bg: '#0a1122',
      surface: '#141d33',
      accent: '#f0445c',
      accentSecondary: '#f6c453',
      playerBg: '#0d1628',
      lyricsAccent: '#f6c453',
    },
  },
  {
    id: 'iskorka',
    name: 'Искра',
    tagline: 'Глубокий космос и мягкое лавандовое сияние',
    palette: {
      bg: '#0b0718',
      surface: '#141026',
      accent: '#9d82f7',
      accentSecondary: '#c9b8ff',
      playerBg: '#0d0a1c',
      lyricsAccent: '#c9b8ff',
    },
  },
  {
    id: 'crimson',
    name: 'Гранатовый вечер',
    tagline: 'Тёмный уголь и приглушённый рубиновый акцент',
    palette: {
      bg: '#100a0d',
      surface: '#1a1117',
      accent: '#d9647a',
      accentSecondary: '#f0a3b3',
      playerBg: '#150d12',
      lyricsAccent: '#f0a3b3',
    },
  },
  {
    id: 'cyber',
    name: 'Тихий океан',
    tagline: 'Ночная глубина и спокойный морской бирюзовый',
    palette: {
      bg: '#081014',
      surface: '#0f1c24',
      accent: '#5eb3c9',
      accentSecondary: '#a5dbe6',
      playerBg: '#0b161c',
      lyricsAccent: '#a5dbe6',
    },
  },
  {
    id: 'moss',
    name: 'Хвойный лес',
    tagline: 'Тёмный лес и мягкий шалфейный свет',
    palette: {
      bg: '#0a100d',
      surface: '#111b16',
      accent: '#62a985',
      accentSecondary: '#a3d6b8',
      playerBg: '#0d1611',
      lyricsAccent: '#a3d6b8',
    },
  },
  {
    id: 'gold',
    name: 'Янтарный вечер',
    tagline: 'Тёплый графит и нежное янтарное свечение',
    palette: {
      bg: '#110e09',
      surface: '#1b160f',
      accent: '#d9a04a',
      accentSecondary: '#f0c987',
      playerBg: '#16110b',
      lyricsAccent: '#f0c987',
    },
  },
  {
    id: 'frost',
    name: 'Северный лёд',
    tagline: 'Глубокий сланец и прохладный индиго',
    palette: {
      bg: '#0a0e17',
      surface: '#111827',
      accent: '#7b93df',
      accentSecondary: '#b4c4f5',
      playerBg: '#0d121e',
      lyricsAccent: '#b4c4f5',
    },
  },
  {
    id: 'aurora',
    name: 'Полярное сияние',
    tagline: 'Мягкий циан и лавандовая дымка',
    palette: {
      bg: '#071014',
      surface: '#0e1a21',
      accent: '#78b8c9',
      accentSecondary: '#b7a4e8',
      playerBg: '#0a141b',
      lyricsAccent: '#b7a4e8',
    },
  },
  {
    id: 'sakura',
    name: 'Сакура',
    tagline: 'Тёплая роза, сливки и ночной сад',
    palette: {
      bg: '#130b10',
      surface: '#1f121a',
      accent: '#d9859e',
      accentSecondary: '#efb9cd',
      playerBg: '#180e14',
      lyricsAccent: '#efb9cd',
    },
  },
  {
    id: 'ember',
    name: 'Угли',
    tagline: 'Мягкий янтарь на тёмном графите',
    palette: {
      bg: '#110b07',
      surface: '#1c130d',
      accent: '#d98a54',
      accentSecondary: '#efb68f',
      playerBg: '#160f0a',
      lyricsAccent: '#efb68f',
    },
  },
  {
    id: 'nebula',
    name: 'Туманность',
    tagline: 'Звёздная пыль, индиго и кристальный свет',
    premium: true,
    palette: {
      bg: '#090b1a',
      surface: '#121527',
      accent: '#8b8ff0',
      accentSecondary: '#c3c7ff',
      playerBg: '#0c0f20',
      lyricsAccent: '#c3c7ff',
    },
  },
  {
    id: 'velvet',
    name: 'Бархатная ночь',
    tagline: 'Сливовый бархат и аметистовое свечение',
    premium: true,
    palette: {
      bg: '#100a16',
      surface: '#1a1024',
      accent: '#b07bd9',
      accentSecondary: '#e0bdf0',
      playerBg: '#140d1d',
      lyricsAccent: '#e0bdf0',
    },
  },
  {
    id: 'quartz',
    name: 'Лунный кварц',
    tagline: 'Холодный камень и серебристое сияние',
    premium: true,
    palette: {
      bg: '#0d0f14',
      surface: '#171a22',
      accent: '#a9b6cc',
      accentSecondary: '#e3e9f5',
      playerBg: '#11141b',
      lyricsAccent: '#e3e9f5',
    },
  },
];

export const MATERIAL_STYLES: MaterialStyleOption[] = [
  {
    id: 'liquid-glass',
    nameKey: 'studio.material.glass',
    hintKey: 'studio.material.glassHint',
    icon: 'glass',
  },
  {
    id: 'metallic',
    nameKey: 'studio.material.metal',
    hintKey: 'studio.material.metalHint',
    icon: 'metal',
  },
  {
    id: 'solid',
    nameKey: 'studio.material.solid',
    hintKey: 'studio.material.solidHint',
    icon: 'matte',
  },
];

export const METAL_FINISHES: MetalFinishOption[] = [
  {
    id: 'violet',
    nameKey: 'studio.finish.violet',
    swatch: ['#2a2348', '#8d7bef', '#e6deff'],
  },
  {
    id: 'silver',
    nameKey: 'studio.finish.silver',
    swatch: ['#1a1d25', '#9aa6ba', '#f1f4fb'],
  },
  {
    id: 'obsidian',
    nameKey: 'studio.finish.obsidian',
    swatch: ['#0d0e13', '#3f4452', '#b8c0d2'],
  },
  {
    id: 'champagne',
    nameKey: 'studio.finish.champagne',
    swatch: ['#221a10', '#c7a15b', '#f7e8c4'],
    premium: true,
  },
  {
    id: 'rose',
    nameKey: 'studio.finish.rose',
    swatch: ['#23141a', '#c98a9e', '#f8dfe7'],
    premium: true,
  },
];

export const BACKDROP_STYLES: BackdropStyleOption[] = [
  { id: 'cosmos', nameKey: 'studio.backdrop.cosmos', hintKey: 'studio.backdrop.cosmosHint' },
  { id: 'aurora', nameKey: 'studio.backdrop.aurora', hintKey: 'studio.backdrop.auroraHint' },
  { id: 'plain', nameKey: 'studio.backdrop.plain', hintKey: 'studio.backdrop.plainHint' },
];

const STORAGE_KEY = 'iskorka_theme_v1';
const LEGACY_GLASS_STORAGE_KEY = 'iskorka_liquid_glass_v1';
const UI_PREFS_STORAGE_KEY = 'iskorka_ui_prefs_v1';

interface SavedThemeState {
  activeTheme: PresetThemeId;
  customPalette: ThemePalette;
}

function hexToRgbTuple(hex: string): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return '157, 130, 247';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return '157, 130, 247';
  return `${r}, ${g}, ${b}`;
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return false;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.56;
}

function applyPaletteToDom(palette: ThemePalette) {
  const root = document.documentElement;
  const lightMode = isLightHex(palette.bg) || isLightHex(palette.surface);

  root.setAttribute('data-theme-mode', lightMode ? 'light' : 'dark');
  root.style.setProperty('--iskorka-bg', palette.bg);
  root.style.setProperty('--iskorka-bg-rgb', hexToRgbTuple(palette.bg));
  root.style.setProperty('--iskorka-surface', palette.surface);
  root.style.setProperty('--iskorka-surface-rgb', hexToRgbTuple(palette.surface));
  root.style.setProperty('--iskorka-accent', palette.accent);
  root.style.setProperty('--iskorka-accent-2', palette.accentSecondary);
  root.style.setProperty('--iskorka-player-bg', palette.playerBg);
  root.style.setProperty('--iskorka-player-bg-rgb', hexToRgbTuple(palette.playerBg));
  root.style.setProperty('--iskorka-lyrics-accent', palette.lyricsAccent);
  root.style.setProperty('--iskorka-lyrics-accent-rgb', hexToRgbTuple(palette.lyricsAccent));
  root.style.setProperty('--iskorka-accent-rgb', hexToRgbTuple(palette.accent));
  root.style.setProperty('--iskorka-accent-2-rgb', hexToRgbTuple(palette.accentSecondary));
}

function clamp(n: unknown, min: number, max: number, fallback: number): number {
  const v = Number(n);
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

function pickBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function loadUiPreferences(): UiPreferences {
  try {
    const raw = localStorage.getItem(UI_PREFS_STORAGE_KEY);
    const legacyGlass = localStorage.getItem(LEGACY_GLASS_STORAGE_KEY);
    if (!raw) {
      if (legacyGlass === 'false') {
        return { ...DEFAULT_UI_PREFERENCES, material: 'solid' };
      }
      return { ...DEFAULT_UI_PREFERENCES };
    }
    const parsed = JSON.parse(raw) as Partial<UiPreferences>;
    const d = DEFAULT_UI_PREFERENCES;

    const material: MaterialStyle =
      parsed.material === 'liquid-glass' || parsed.material === 'metallic' || parsed.material === 'solid'
        ? parsed.material
        : legacyGlass === 'false'
          ? 'solid'
          : d.material;
    const metalFinish: MetalFinish = METAL_FINISHES.some((f) => f.id === parsed.metalFinish)
      ? (parsed.metalFinish as MetalFinish)
      : d.metalFinish;
    const backdrop: BackdropStyle = BACKDROP_STYLES.some((b) => b.id === parsed.backdrop)
      ? (parsed.backdrop as BackdropStyle)
      : d.backdrop;
    const density: UiDensity =
      parsed.density === 'compact' || parsed.density === 'comfortable' ? parsed.density : d.density;

    let savedThemeId: string | null = null;
    try {
      const rawTheme = localStorage.getItem(STORAGE_KEY);
      if (rawTheme) {
        savedThemeId = (JSON.parse(rawTheme) as { activeTheme?: string }).activeTheme ?? null;
      }
    } catch {
      savedThemeId = null;
    }
    // Миграция: раньше «акцент из обложки» перекрывал выбранную пользователем тему.
    // Для старых сохранений с нестандартной темой выключаем его один раз.
    const legacyDynamicAccent = !('holidayDecor' in parsed) && savedThemeId !== null && savedThemeId !== 'iskorka';

    return {
      compactSidebar: pickBoolean(parsed.compactSidebar, d.compactSidebar),
      showWaveButton: pickBoolean(parsed.showWaveButton, d.showWaveButton),
      showLyricsButton: pickBoolean(parsed.showLyricsButton, d.showLyricsButton),
      showQueueButton: pickBoolean(parsed.showQueueButton, d.showQueueButton),
      reduceMotion: pickBoolean(parsed.reduceMotion, d.reduceMotion),
      playerGlow: pickBoolean(parsed.playerGlow, d.playerGlow),
      pageTransitions: pickBoolean(parsed.pageTransitions, d.pageTransitions),
      showTrackNumbers: pickBoolean(parsed.showTrackNumbers, d.showTrackNumbers),
      showTrackAlbum: pickBoolean(parsed.showTrackAlbum, d.showTrackAlbum),
      showSpectrum: pickBoolean(parsed.showSpectrum, d.showSpectrum),
      cornerRadius: clamp(parsed.cornerRadius, 4, 28, d.cornerRadius),
      fontScale: clamp(parsed.fontScale, 0.85, 1.2, d.fontScale),
      material,
      metalFinish,
      glassBlur: clamp(parsed.glassBlur, 0, 40, d.glassBlur),
      glassOpacity: clamp(parsed.glassOpacity, 20, 92, d.glassOpacity),
      specular: clamp(parsed.specular, 0, 100, d.specular),
      metalIntensity: clamp(parsed.metalIntensity, 0, 100, d.metalIntensity),
      backdrop,
      density,
      dynamicAccent: legacyDynamicAccent ? false : pickBoolean(parsed.dynamicAccent, d.dynamicAccent),
      holidayDecor: pickBoolean(parsed.holidayDecor, d.holidayDecor),
      artworkBackground: pickBoolean(parsed.artworkBackground, d.artworkBackground),
      ambientIntensity: clamp(parsed.ambientIntensity, 0, 100, d.ambientIntensity),
    };
  } catch {
    return { ...DEFAULT_UI_PREFERENCES };
  }
}

function persistUiPreferences(prefs: UiPreferences) {
  try {
    localStorage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // игнорируем ошибки квоты хранилища
  }
}

function applyUiPreferencesToDom(prefs: UiPreferences) {
  const root = document.documentElement;
  root.setAttribute('data-material', prefs.material);
  root.setAttribute('data-liquid-glass', String(prefs.material === 'liquid-glass'));
  root.setAttribute('data-metal-finish', prefs.metalFinish);
  root.setAttribute('data-backdrop', prefs.backdrop);
  root.setAttribute('data-density', prefs.density);
  root.setAttribute('data-reduce-motion', String(prefs.reduceMotion));
  root.setAttribute('data-player-glow', String(prefs.playerGlow));
  root.setAttribute('data-page-transitions', String(prefs.pageTransitions));
  root.setAttribute('data-compact-sidebar', String(prefs.compactSidebar));
  root.setAttribute('data-show-spectrum', String(prefs.showSpectrum));
  root.setAttribute('data-artwork-bg', String(prefs.artworkBackground));
  root.setAttribute('data-holiday', String(prefs.holidayDecor));
  root.style.setProperty('--iskorka-radius', `${Math.round(prefs.cornerRadius)}px`);
  root.style.setProperty('--iskorka-font-scale', String(prefs.fontScale));
  root.style.setProperty('--iskorka-glass-blur', `${Math.round(prefs.glassBlur)}px`);
  root.style.setProperty('--iskorka-glass-alpha', `${Math.round(prefs.glassOpacity)}%`);
  root.style.setProperty('--iskorka-specular', (prefs.specular / 100).toFixed(2));
  root.style.setProperty('--iskorka-metal-intensity', (prefs.metalIntensity / 100).toFixed(2));
  root.style.setProperty(
    '--iskorka-ambient-opacity',
    (0.04 + (prefs.ambientIntensity / 100) * 0.28).toFixed(3)
  );
  root.style.setProperty(
    '--iskorka-aurora-opacity',
    (0.25 + (prefs.ambientIntensity / 100) * 1.05).toFixed(3)
  );
}

function loadSavedState(): SavedThemeState {
  const fallback: SavedThemeState = {
    activeTheme: 'iskorka',
    customPalette: { ...DEFAULT_CUSTOM_PALETTE },
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SavedThemeState>;
    const validTheme = [...THEME_PRESETS.map((preset) => preset.id), 'custom' as const].includes(
      parsed.activeTheme as PresetThemeId
    );
    let activeTheme: PresetThemeId = validTheme
      ? (parsed.activeTheme as PresetThemeId)
      : fallback.activeTheme;
    // Сезонная тема живёт только до 5 января: после окончания сезона
    // мягко возвращаем пользователя на тему по умолчанию.
    if (
      activeTheme !== 'custom' &&
      SEASONAL_THEME_IDS.includes(activeTheme) &&
      !isHolidaySeasonActive()
    ) {
      activeTheme = fallback.activeTheme;
      try {
        persistState({ activeTheme, customPalette: { ...DEFAULT_CUSTOM_PALETTE, ...(parsed.customPalette ?? {}) } });
      } catch {
        // хранилище может быть недоступно — не критично
      }
    }
    return {
      activeTheme,
      customPalette: {
        ...DEFAULT_CUSTOM_PALETTE,
        ...(parsed.customPalette ?? {}),
      },
    };
  } catch {
    return fallback;
  }
}

function persistState(state: SavedThemeState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // игнорируем ошибки квоты хранилища
  }
}

function resolveActivePalette(activeTheme: PresetThemeId, customPalette: ThemePalette): ThemePalette {
  if (activeTheme === 'custom') return customPalette;
  return THEME_PRESETS.find((t) => t.id === activeTheme)?.palette ?? THEME_PRESETS[0].palette;
}

interface ThemeStore extends SavedThemeState {
  ui: UiPreferences;
  selectPreset: (id: Exclude<PresetThemeId, 'custom'>) => void;
  enableCustomTheme: () => void;
  updateCustomColor: (key: keyof ThemePalette, value: string) => void;
  setUiPref: <K extends keyof UiPreferences>(key: K, value: UiPreferences[K]) => void;
  resetUiPrefs: () => void;
  resetThemes: () => void;
  syncDom: () => void;
}

const initial = loadSavedState();
const initialUi = loadUiPreferences();

applyPaletteToDom(resolveActivePalette(initial.activeTheme, initial.customPalette));
applyUiPreferencesToDom(initialUi);

/** Ручной выбор темы важнее «акцента из обложки» — выключаем его, чтобы тема не сбрасывалась на каждом треке. */
function withoutCoverAccent(ui: UiPreferences): UiPreferences {
  return ui.dynamicAccent ? { ...ui, dynamicAccent: false } : ui;
}

function applyUiPrefsChange(next: UiPreferences) {
  persistUiPreferences(next);
  applyUiPreferencesToDom(next);
}

export const useThemeStore = create<ThemeStore>((set, get) => ({
  activeTheme: initial.activeTheme,
  customPalette: initial.customPalette,
  ui: initialUi,

  selectPreset: (id) => {
    const nextState: SavedThemeState = {
      activeTheme: id,
      customPalette: get().customPalette,
    };
    const prevUi = get().ui;
    const nextUi = withoutCoverAccent(prevUi);
    persistState(nextState);
    if (nextUi !== prevUi) applyUiPrefsChange(nextUi);
    applyPaletteToDom(resolveActivePalette(nextState.activeTheme, nextState.customPalette));
    set({ activeTheme: id, ui: nextUi });
  },

  enableCustomTheme: () => {
    const nextState: SavedThemeState = {
      activeTheme: 'custom',
      customPalette: get().customPalette,
    };
    const prevUi = get().ui;
    const nextUi = withoutCoverAccent(prevUi);
    persistState(nextState);
    if (nextUi !== prevUi) applyUiPrefsChange(nextUi);
    applyPaletteToDom(get().customPalette);
    set({ activeTheme: 'custom', ui: nextUi });
  },

  updateCustomColor: (key, value) => {
    const nextCustom: ThemePalette = {
      ...get().customPalette,
      [key]: value,
    };
    const nextState: SavedThemeState = {
      activeTheme: 'custom',
      customPalette: nextCustom,
    };
    const prevUi = get().ui;
    const nextUi = withoutCoverAccent(prevUi);
    persistState(nextState);
    if (nextUi !== prevUi) applyUiPrefsChange(nextUi);
    applyPaletteToDom(nextCustom);
    set({ activeTheme: 'custom', customPalette: nextCustom, ui: nextUi });
  },

  setUiPref: (key, value) => {
    const next: UiPreferences = {
      ...get().ui,
      [key]: value,
    };
    applyUiPrefsChange(next);
    set({ ui: next });
  },

  resetUiPrefs: () => {
    const next: UiPreferences = {
      ...DEFAULT_UI_PREFERENCES,
      dynamicAccent: get().activeTheme === 'iskorka' ? DEFAULT_UI_PREFERENCES.dynamicAccent : false,
    };
    applyUiPrefsChange(next);
    set({ ui: next });
  },

  resetThemes: () => {
    const nextState: SavedThemeState = {
      activeTheme: 'iskorka',
      customPalette: { ...DEFAULT_CUSTOM_PALETTE },
    };
    // Возврат к теме по умолчанию возвращает и акцент из обложки.
    const prevUi = get().ui;
    const nextUi = prevUi.dynamicAccent
      ? prevUi
      : { ...prevUi, dynamicAccent: DEFAULT_UI_PREFERENCES.dynamicAccent };
    persistState(nextState);
    if (nextUi !== prevUi) applyUiPrefsChange(nextUi);
    applyPaletteToDom(THEME_PRESETS[0].palette);
    set({ ...nextState, ui: nextUi });
  },

  syncDom: () => {
    const { activeTheme, customPalette, ui } = get();
    applyPaletteToDom(resolveActivePalette(activeTheme, customPalette));
    applyUiPreferencesToDom(ui);
  },
}));

// Пробрасываем id активной темы в <html>, чтобы сезонные темы
// получали собственные CSS-настройки (новогодняя тёплая/ночная).
function syncThemeIdAttribute(themeId: PresetThemeId) {
  document.documentElement.setAttribute('data-theme-id', themeId);
}
syncThemeIdAttribute(useThemeStore.getState().activeTheme);
useThemeStore.subscribe((state) => {
  syncThemeIdAttribute(state.activeTheme);
});

export function resolvePalette(
  activeTheme: PresetThemeId,
  customPalette: ThemePalette
): ThemePalette {
  return resolveActivePalette(activeTheme, customPalette);
}
