import { useState } from 'react';
import { Search, Loader2, Sparkles } from 'lucide-react';
import { searchSoundCloud } from '../lib/tauri';
import { Track } from '../types/track';
import { TrackRow } from '../components/tracks/TrackRow';

export function EtherPage() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setError('');
    try {
      const tracks = await searchSoundCloud(query.trim());
      setResults(tracks);
      if (tracks.length === 0) setError('Ничего не найдено по этому запросу.');
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#12101a] border border-white/10 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Sparkles className="w-5 h-5 text-purple-400" />
          <h2 className="text-lg font-bold text-white">Поиск треков</h2>
        </div>
        <p className="text-xs text-zinc-400">
          Ищи любые треки, слушай онлайн или жми на иконку загрузки, чтобы сохранить в
          оффлайн-библиотеку.
        </p>

        <form onSubmit={handleSearch} className="flex gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Название трека или исполнитель..."
              className="w-full bg-[#0b0a10] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-purple-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-xs font-bold text-white transition disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'НАЙТИ'}
          </button>
        </form>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          {error}
        </div>
      )}

      <div className="space-y-2">
        {results.map((track) => (
          <TrackRow key={track.id} track={track} queue={results} />
        ))}
      </div>
    </div>
  );
}