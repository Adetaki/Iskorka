import { Clock, Music, Play, Trash2 } from 'lucide-react';
import { usePlayerStore } from '../store/usePlayerStore';

function formatPlayedAt(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'только что';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} мин назад`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} ч назад`;

  const d = new Date(ts);
  return d.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDuration(sec?: number): string {
  if (!sec || isNaN(sec)) return '--:--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function HistoryPage() {
  const history = usePlayerStore((s) => s.history);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const clearHistory = usePlayerStore((s) => s.clearHistory);

  const uniqueTracks = history.map((item) => item.track);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-white tracking-tight">
            История прослушивания
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Последние {history.length} запущенных треков
          </p>
        </div>

        {history.length > 0 && (
          <button
            onClick={clearHistory}
            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-red-500/15 border border-white/10 hover:border-red-500/40 text-xs font-semibold text-zinc-300 hover:text-red-300 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Очистить</span>
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <div className="rounded-2xl bg-white/[0.02] border border-white/[0.06] p-10 flex flex-col items-center justify-center text-center">
          <Clock className="w-8 h-8 text-zinc-600 mb-2.5" />
          <div className="text-sm font-semibold text-zinc-300">История пока пуста</div>
          <div className="text-xs text-zinc-500 mt-1">
            Включи любой трек или «Искру» — он появится здесь
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          {history.map((entry, idx) => {
            const { track, playedAt } = entry;
            const active = currentTrack?.id === track.id;
            return (
              <button
                key={`${track.id}-${playedAt}-${idx}`}
                onClick={() => void playTrack(track, uniqueTracks)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl border text-left transition group ${
                  active
                    ? 'bg-purple-600/15 border-purple-500/40'
                    : 'bg-white/[0.02] hover:bg-white/[0.05] border-white/[0.05]'
                }`}
              >
                <div className="relative w-10 h-10 rounded-xl overflow-hidden bg-white/[0.04] border border-white/10 flex items-center justify-center shrink-0">
                  {track.artwork_url ? (
                    <img
                      src={track.artwork_url}
                      alt={track.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Music className="w-4 h-4 text-zinc-500" />
                  )}
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                    <Play className="w-4 h-4 text-white fill-current ml-0.5" />
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div
                    className={`text-xs sm:text-sm font-bold truncate ${
                      active ? 'text-purple-300' : 'text-white'
                    }`}
                  >
                    {track.title}
                  </div>
                  <div className="text-xs text-zinc-400 truncate">{track.artist}</div>
                </div>

                <span className="text-[11px] text-zinc-500 hidden sm:inline shrink-0">
                  {formatPlayedAt(playedAt)}
                </span>

                <span className="text-[11px] font-mono text-zinc-500 w-11 text-right shrink-0">
                  {formatDuration(track.duration)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}