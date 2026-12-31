import { useEffect } from 'react';
import { extractCoverAccent } from '../lib/coverAccent';
import { usePlayerStore } from '../store/usePlayerStore';
import { useThemeStore } from '../store/useThemeStore';

function rgbTuple(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return '201, 184, 255';
  return `${r}, ${g}, ${b}`;
}

/**
 * Красит акцент интерфейса под текущую обложку, если пользователь
 * не отключил это в настройках. При выключении возвращает палитру темы.
 */
export function useCoverAccent() {
  const artwork = usePlayerStore((s) => s.currentTrack?.artwork_url ?? null);
  const enabled = useThemeStore((s) => s.ui.dynamicAccent);
  const activeTheme = useThemeStore((s) => s.activeTheme);

  useEffect(() => {
    const root = document.documentElement;

    if (!enabled || !artwork) {
      useThemeStore.getState().syncDom();
      return;
    }

    let cancelled = false;
    void extractCoverAccent(artwork).then((accent) => {
      if (cancelled || !accent) return;
      const accent2Rgb = rgbTuple(accent.accent2);

      root.style.setProperty('--iskorka-accent', accent.accent);
      root.style.setProperty('--iskorka-accent-rgb', accent.rgb);
      root.style.setProperty('--iskorka-accent-2', accent.accent2);
      root.style.setProperty('--iskorka-accent-2-rgb', accent2Rgb);
      root.style.setProperty('--iskorka-lyrics-accent', accent.accent2);
      root.style.setProperty('--iskorka-lyrics-accent-rgb', accent2Rgb);
      root.style.setProperty(
        '--iskorka-accent-deep',
        `color-mix(in srgb, ${accent.accent} 72%, #140a2e)`
      );
    });

    return () => {
      cancelled = true;
    };
  }, [artwork, enabled, activeTheme]);
}
