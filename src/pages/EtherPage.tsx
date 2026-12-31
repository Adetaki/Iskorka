import { useState } from 'react';
import { Search, Loader2, Sparkles } from '../components/ui/onyx-icons';
import { searchMusic } from '../lib/musicSearch';
import { MUSIC_SOURCES, MusicSource, useSourceStore } from '../store/useSourceStore';
import { Track } from '../types/track';
import { TrackRow } from '../components/tracks/TrackRow';
import { useT } from '../i18n';

const SOURCE_LABEL_KEYS: Record<MusicSource, string> = {
  mixed: 'source.mixed',
  soundcloud: 'source.soundcloud',
  youtube: 'source.youtube',
  yandex: 'source.yandex',
};

export function EtherPage() {
  const t = useT();
  const source = useSourceStore((s) => s.source);
  const setSource = useSourceStore((s) => s.setSource);
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [results, setResults] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const runSearch = async (term: string, sourceOverride?: MusicSource) => {
    const trimmed = term.trim();
    if (!trimmed) return;
    const activeSource = sourceOverride ?? source;
    setLoading(true);
    setError('');
    setSubmittedQuery(trimmed);
    try {
      const tracks = await searchMusic(trimmed, activeSource);
      setResults(tracks);
      if (tracks.length === 0) setError(t('ether.notFound'));
    } catch (err) {
      setError(String(err));
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSearch(query);
  };

  const handleSourceChange = (next: MusicSource) => {
    if (next === source) return;
    setSource(next);
    if (submittedQuery) void runSearch(submittedQuery, next);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#12101a] border border-white/10 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Sparkles className="w-5 h-5 text-purple-400" />
          <h2 className="text-lg font-bold text-white">{t('ether.title')}</h2>
        </div>
        <p className="text-xs text-zinc-400">{t('ether.subtitle')}</p>

        <div className="flex items-center gap-1.5" role="radiogroup" aria-label={t('source.label')}>
          {MUSIC_SOURCES.map((item) => {
            const active = source === item;
            return (
              <button
                key={item}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => handleSourceChange(item)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
                  active
                    ? 'bg-purple-600 border-purple-500 text-white'
                    : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white hover:border-white/20'
                }`}
              >
                {t(SOURCE_LABEL_KEYS[item])}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSearch} className="flex gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('ether.placeholder')}
              className="w-full bg-[#0b0a10] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-purple-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-xs font-bold text-white transition disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : t('ether.search')}
          </button>
        </form>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          {error}
        </div>
      )}

      <div className="space-y-2">
        {results.length > 0 && (
          <div className="text-xs text-zinc-500 px-1">
            {t('search.results', { query: submittedQuery, count: results.length })}
          </div>
        )}
        {results.map((track) => (
          <TrackRow key={track.id} track={track} queue={results} />
        ))}
      </div>
    </div>
  );
}
