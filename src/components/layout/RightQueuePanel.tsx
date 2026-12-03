import { useEffect, useState } from 'react';
import { ListMusic, Sparkles, X, Music } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { LyricsTypewriter } from '../LyricsTypewriter';
import { Track } from '../../types/track';

interface RightQueuePanelProps {
  defaultTab?: 'queue' | 'lyrics';
  onClose: () => void;
}

function formatSec(sec: number) {
  if (!sec || isNaN(sec)) return '--:--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function RightQueuePanel({ defaultTab = 'queue', onClose }: RightQueuePanelProps) {
  const [tab, setTab] = useState<'queue' | 'lyrics'>(defaultTab);
  const { queue, currentTrack, playTrack } = usePlayerStore();

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  const handlePlayFromQueue = (track: Track) => {
    playTrack(track, queue.length > 0 ? queue : [track]);
  };

  return (
    <aside className="w-80 lg:w-96 shrink-0 border-l border-white/[0.07] bg-[#08070d]/95 flex flex-col min-h-0 overflow-hidden">
      {/* Вкладки панели */}
      <div className="h-12 px-3 border-b border-white/[0.07] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 bg-white/[0.03] p-1 rounded-xl border border-white/[0.06]">
          <button
            onClick={() => setTab('queue')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition ${
              tab === 'queue'
                ? 'bg-purple-600/25 text-white border border-purple-400/35'
                : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
            }`}
          >
            <ListMusic className="w-3.5 h-3.5 text-purple-300" />
            <span>Очередь</span>
          </button>

          <button
            onClick={() => setTab('lyrics')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition ${
              tab === 'lyrics'
                ? 'bg-purple-600/25 text-white border border-purple-400/35'
                : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-purple-300" />
            <span>Текст трека</span>
          </button>
        </div>

        <button
          onClick={onClose}
          title="Скрыть панель"
          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Контент выбранной вкладки */}
      {tab === 'lyrics' ? (
        <div className="flex-1 min-h-0 p-3 overflow-hidden">
          <LyricsTypewriter onClose={onClose} />
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1">
          {queue.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 text-zinc-500">
              <ListMusic className="w-7 h-7 mb-2 opacity-50" />
              <div className="text-xs font-medium text-zinc-400">Очередь пока пуста</div>
              <div className="text-[11px] text-zinc-600 mt-1">
                Включи трек или запусти «Искру»
              </div>
            </div>
          ) : (
            queue.map((track, idx) => {
              const isActive = currentTrack?.id === track.id;
              return (
                <button
                  key={`${track.id}_${idx}`}
                  onClick={() => handlePlayFromQueue(track)}
                  className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-left transition ${
                    isActive
                      ? 'bg-purple-600/20 border border-purple-400/30 text-white'
                      : 'hover:bg-white/[0.04] border border-transparent text-zinc-200'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {track.artwork_url ? (
                      <img
                        src={track.artwork_url}
                        alt={track.title}
                        className="w-9 h-9 rounded-lg object-cover border border-white/10 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center shrink-0">
                        <Music className="w-3.5 h-3.5 text-zinc-500" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-xs font-semibold truncate ${
                          isActive ? 'text-purple-200' : 'text-zinc-100'
                        }`}
                      >
                        {track.title}
                      </div>
                      <div className="text-[11px] text-zinc-500 truncate">
                        {track.artist}
                      </div>
                    </div>
                  </div>

                  <span className="text-[11px] font-mono text-zinc-500 shrink-0">
                    {formatSec(track.duration)}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </aside>
  );
}