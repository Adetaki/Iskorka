import { create } from 'zustand';

export type PresetThemeId =
  | 'iskorka'
  | 'crimson'
  | 'cyber'
  | 'moss'
  | 'gold'
  | 'frost'
  | 'custom';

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
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'iskorka',
    name: 'Искра',
    tagline: 'Фирменный неон и глубокий фиолет',
    palette: {
      bg: '#0b0a0f',
      surface: '#12101a',
      accent: '#a855f7',
      accentSecondary: '#e879f9',
      playerBg: '#100e18',
      lyricsAccent: '#e879f9',
    },
  },
  {
    id: 'crimson',
    name: 'Кровавый закат',
    tagline: 'Тёмный уголь и рубиновый акцент',
    palette: {
      bg: '#0f090b',
      surface: '#180e12',
      accent: '#f43f5e',
      accentSecondary: '#fb7185',
      playerBg: '#160c10',
      lyricsAccent: '#fb7185',
    },
  },
  {
    id: 'cyber',
    name: 'Кибер-неон',
    tagline: 'Ночной циан и холодный бирюзовый свет',
    palette: {
      bg: '#070d12',
      surface: '#0d1720',
      accent: '#06b6d4',
      accentSecondary: '#38bdf8',
      playerBg: '#0b141c',
      lyricsAccent: '#38bdf8',
    },
  },
  {
    id: 'moss',
    name: 'Ядовитый мох',
    tagline: 'Тёмный лес и кислотно-изумрудный вайб',
    palette: {
      bg: '#090e0b',
      surface: '#101914',
      accent: '#22c55e',
      accentSecondary: '#4ade80',
      playerBg: '#0d1511',
      lyricsAccent: '#4ade80',
    },
  },
  {
    id: 'gold',
    name: 'Золотой вайб',
    tagline: 'Тёплый графит и янтарное свечение',
    palette: {
      bg: '#0f0d09',
      surface: '#19150e',
      accent: '#f59e0b',
      accentSecondary: '#fbbf24',
      playerBg: '#16120c',
      lyricsAccent: '#fbbf24',
    },
  },
  {
    id: 'frost',
    name: 'Холодный лёд',
    tagline: 'Глубокий сланец и ледяной индиго',
    palette: {
      bg: '#090c14',
      surface: '#101524',
      accent: '#6366f1',
      accentSecondary: '#818cf8',
      playerBg: '#0d121f',
      lyricsAccent: '#818cf8',
    },
  },
];

const STORAGE_KEY = 'iskorka_theme_v1';
const GLASS_STORAGE_KEY = 'iskorka_liquid_glass_v1';

interface SavedThemeState {
  activeTheme: PresetThemeId;
  customPalette: ThemePalette;
}

function hexToRgbTuple(hex: string): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return '168, 85, 247';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return '168, 85, 247';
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
  root.style.setProperty('--iskorka-surface', palette.surface);
  root.style.setProperty('--iskorka-accent', palette.accent);
  root.style.setProperty('--iskorka-accent-2', palette.accentSecondary);
  root.style.setProperty('--iskorka-player-bg', palette.playerBg);
  root.style.setProperty('--iskorka-player-bg-rgb', hexToRgbTuple(palette.playerBg));
  root.style.setProperty('--iskorka-lyrics-accent', palette.lyricsAccent);
  root.style.setProperty('--iskorka-lyrics-accent-rgb', hexToRgbTuple(palette.lyricsAccent));
  root.style.setProperty('--iskorka-accent-rgb', hexToRgbTuple(palette.accent));
  root.style.setProperty('--iskorka-accent-2-rgb', hexToRgbTuple(palette.accentSecondary));
}

function applyGlassToDom(enabled: boolean) {
  document.documentElement.setAttribute('data-liquid-glass', String(enabled));
}

function loadLiquidGlass(): boolean {
  try {
    const raw = localStorage.getItem(GLASS_STORAGE_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

function persistLiquidGlass(enabled: boolean) {
  try {
    localStorage.setItem(GLASS_STORAGE_KEY, String(enabled));
  } catch {
    // игнорируем ошибки квоты хранилища
  }
}

function loadSavedState(): SavedThemeState {
  const fallback: SavedThemeState = {
    activeTheme: 'iskorka',
    customPalette: {
      bg: '#0b0a0f',
      surface: '#13101d',
      accent: '#c084fc',
      accentSecondary: '#f472b6',
      playerBg: '#100e18',
      lyricsAccent: '#f472b6',
    },
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SavedThemeState>;
    return {
      activeTheme: parsed.activeTheme ?? fallback.activeTheme,
      customPalette: {
        ...fallback.customPalette,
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
  liquidGlass: boolean;
  selectPreset: (id: Exclude<PresetThemeId, 'custom'>) => void;
  enableCustomTheme: () => void;
  updateCustomColor: (key: keyof ThemePalette, value: string) => void;
  setLiquidGlass: (enabled: boolean) => void;
  resetThemes: () => void;
  syncDom: () => void;
}

const initial = loadSavedState();
const initialGlass = loadLiquidGlass();

applyPaletteToDom(resolveActivePalette(initial.activeTheme, initial.customPalette));
applyGlassToDom(initialGlass);

export const useThemeStore = create<ThemeStore>((set, get) => ({
  activeTheme: initial.activeTheme,
  customPalette: initial.customPalette,
  liquidGlass: initialGlass,

  selectPreset: (id) => {
    const nextState: SavedThemeState = {
      activeTheme: id,
      customPalette: get().customPalette,
    };
    persistState(nextState);
    applyPaletteToDom(resolveActivePalette(nextState.activeTheme, nextState.customPalette));
    set({ activeTheme: id });
  },

  enableCustomTheme: () => {
    const nextState: SavedThemeState = {
      activeTheme: 'custom',
      customPalette: get().customPalette,
    };
    persistState(nextState);
    applyPaletteToDom(get().customPalette);
    set({ activeTheme: 'custom' });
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
    persistState(nextState);
    applyPaletteToDom(nextCustom);
    set({ activeTheme: 'custom', customPalette: nextCustom });
  },

  setLiquidGlass: (enabled) => {
    persistLiquidGlass(enabled);
    applyGlassToDom(enabled);
    set({ liquidGlass: enabled });
  },

  resetThemes: () => {
    const defaultCustom: ThemePalette = {
      bg: '#0b0a0f',
      surface: '#13101d',
      accent: '#c084fc',
      accentSecondary: '#f472b6',
      playerBg: '#100e18',
      lyricsAccent: '#f472b6',
    };
    const nextState: SavedThemeState = {
      activeTheme: 'iskorka',
      customPalette: defaultCustom,
    };
    persistState(nextState);
    applyPaletteToDom(THEME_PRESETS[0].palette);
    set(nextState);
  },

  syncDom: () => {
    const { activeTheme, customPalette, liquidGlass } = get();
    applyPaletteToDom(resolveActivePalette(activeTheme, customPalette));
    applyGlassToDom(liquidGlass);
  },
}));