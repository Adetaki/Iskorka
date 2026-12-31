import { useMemo } from 'react';
import { Clock, Trash2 } from '../components/ui/onyx-icons';
import { usePlayerStore } from '../store/usePlayerStore';
import { useI18n, useT } from '../i18n';
import { TrackRow } from '../components/tracks/TrackRow';
import { Track } from '../types/track';

const LOCALES = {
  ru: 'ru-RU',
  en: 'en-US',
  uk: 'uk-UA',
  es: 'es-ES',
} as const;

function formatPlayedAt(
  ts: number,
  t: (k: string, v?: Record<string, string | number>) => string,
  locale: string
): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return t('history.justNow');
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return t('history.minAgo', { n: diffMin });
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return t('history.hourAgo', { n: diffHours });

  const d = new Date(ts);
  return d.toLocaleDateString(locale, {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function HistoryPage() {
  const t = useT();
  const language = useI18n((s) => s.language);
  const history = usePlayerStore((s) => s.history);
  const clearHistory = usePlayerStore((s) => s.clearHistory);

  const uniqueTracks = useMemo<Track[]>(
    () => Array.from(new Map(history.map((item) => [item.track.id, item.track])).values()),
    [history]
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-extrabold text-[var(--iskorka-text)] tracking-tight">
            {t('history.title')}
          </h1>
          <p className="text-xs text-[var(--iskorka-muted)] mt-1">
            {t('history.subtitle', { count: history.length })}
          </p>
        </div>

        {history.length > 0 && (
          <button
            type="button"
            onClick={clearHistory}
            className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-[var(--iskorka-inset-bg)] hover:bg-rose-500/15 border border-[var(--iskorka-hairline)] hover:border-rose-500/40 text-xs font-semibold text-[var(--iskorka-text-soft)] hover:text-rose-300 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t('history.clear')}</span>
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <div className="iskorka-glass rounded-[22px] p-10 flex flex-col items-center justify-center text-center">
          <span className="w-14 h-14 rounded-2xl bg-[var(--iskorka-inset-bg)] border border-[var(--iskorka-hairline)] flex items-center justify-center text-[var(--iskorka-accent-2)] mb-3">
            <Clock className="w-6 h-6" />
          </span>
          <div className="text-sm font-bold text-[var(--iskorka-text)]">{t('history.empty')}</div>
          <div className="text-xs text-[var(--iskorka-muted)] mt-1.5 max-w-sm">
            {t('history.emptyText')}
          </div>
        </div>
      ) : (
        <div className="iskorka-glass rounded-[22px] p-2.5 space-y-1">
          {history.map((entry, idx) => (
            <TrackRow
              key={`${entry.track.id}-${entry.playedAt}-${idx}`}
              track={entry.track}
              queue={uniqueTracks}
              rightLabel={formatPlayedAt(entry.playedAt, t, LOCALES[language])}
            />
          ))}
        </div>
      )}
    </div>
  );
}
