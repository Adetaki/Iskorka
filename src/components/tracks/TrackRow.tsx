import { useState } from 'react';
import {
  Play,
  Pause,
  Heart,
  Download,
  Check,
  Loader2,
  Music,
  ListPlus,
  Waves,
  Copy,
  ListEnd,
  Lock,
} from 'lucide-react';
import { Track } from '../../types/track';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useLibraryStore } from '../../store/useLibraryStore';
import { ContextMenu, ContextMenuItem } from '../ui/ContextMenu';

interface TrackRowProps {
  track: Track;
  queue: Track[];
}

function formatDuration(sec: number) {
  if (!sec) return '--:--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function TrackRow({ track, queue }: TrackRowProps) {
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);

  const {
    currentTrack,
    isPlaying,
    playTrack,
    togglePlay,
    playNextInQueue,
    addToQueue,
    startMyWave,
    unavailableTracks,
  } = usePlayerStore();

  const {
    favorites,
    toggleFavorite,
    offlineTracks,
    downloadingIds,
    downloadTrack,
    playlists,
    addToPlaylist,
  } = useLibraryStore();

  const isCurrent = currentTrack?.id === track.id;
  const isFav = favorites.includes(track.id);
  const isOfflineSaved =
    track.source === 'offline' ||
    track.source === 'local' ||
    offlineTracks.some((t) => t.id === track.id);
  const isDownloading = downloadingIds.includes(track.id);
  const isUnavailable = unavailableTracks.includes(track.id);

  const handlePlay = () => {
    if (isUnavailable) return;
    if (isCurrent) {
      togglePlay();
    } else {
      playTrack(track, queue);
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setMenuPos({ x: e.clientX, y: e.clientY });
  };

  const contextItems: ContextMenuItem[] = [
    {
      label: isUnavailable
        ? 'Трек недоступен'
        : isCurrent && isPlaying
        ? 'Пауза'
        : 'Включить сейчас',
      icon: isUnavailable ? <Lock className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />,
      onClick: handlePlay,
    },
    {
      label: 'Играть следующим',
      icon: <ListEnd className="w-3.5 h-3.5" />,
      onClick: () => playNextInQueue(track),
    },
    {
      label: 'Добавить в очередь',
      icon: <ListPlus className="w-3.5 h-3.5" />,
      onClick: () => addToQueue(track),
    },
    {
      label: 'Искра по треку',
      icon: <Waves className="w-3.5 h-3.5" />,
      onClick: () => startMyWave(track),
      divider: true,
    },
    {
      label: isFav ? 'Убрать из избранного' : 'В избранное',
      icon: <Heart className="w-3.5 h-3.5" />,
      onClick: () => void toggleFavorite(track.id, track),
    },
    ...(track.source === 'soundcloud' && !isOfflineSaved
      ? [
          {
            label: 'Скачать в оффлайн',
            icon: <Download className="w-3.5 h-3.5" />,
            onClick: () => void downloadTrack(track),
          },
        ]
      : []),
    ...playlists.map((pl) => ({
      label: `В плейлист: ${pl.name}`,
      icon: <ListPlus className="w-3.5 h-3.5" />,
      onClick: () => void addToPlaylist(pl.id, track.id, track),
    })),
    {
      label: 'Скопировать название',
      icon: <Copy className="w-3.5 h-3.5" />,
      onClick: () => navigator.clipboard.writeText(`${track.artist} - ${track.title}`),
      divider: true,
    },
  ];

  return (
    <>
      <div
        onContextMenu={handleContextMenu}
        onDoubleClick={handlePlay}
        className={`group flex items-center justify-between px-4 py-2.5 rounded-2xl border transition ${
          isCurrent
            ? 'bg-gradient-to-r from-purple-600/20 via-purple-600/10 to-transparent border-purple-500/40 shadow-[0_0_20px_rgba(147,51,234,0.12)] cursor-pointer'
            : isUnavailable
            ? 'bg-white/[0.01] border-white/[0.03] opacity-60 cursor-not-allowed'
            : 'bg-white/[0.02] border-white/[0.03] hover:bg-white/[0.05] hover:border-white/10 cursor-pointer'
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <button
            onClick={handlePlay}
            disabled={isUnavailable}
            className="relative w-11 h-11 rounded-xl bg-[#171424] border border-white/10 flex items-center justify-center shrink-0 overflow-hidden disabled:cursor-not-allowed"
          >
            {track.artwork_url ? (
              <img
                src={track.artwork_url}
                alt=""
                className={`w-full h-full object-cover ${isUnavailable ? 'grayscale' : ''}`}
              />
            ) : (
              <Music className="w-4 h-4 text-zinc-500" />
            )}
            <div
              className={`absolute inset-0 bg-black/60 flex items-center justify-center transition ${
                isCurrent || isUnavailable ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
            >
              {isUnavailable ? (
                <Lock className="w-4 h-4 text-red-400" />
              ) : isCurrent && isPlaying ? (
                <Pause className="w-4 h-4 text-purple-300 fill-current" />
              ) : (
                <Play className="w-4 h-4 text-white fill-current ml-0.5" />
              )}
            </div>
          </button>

          <div className="min-w-0">
            <div
              className={`text-sm font-semibold truncate flex items-center gap-2 ${
                isCurrent ? 'text-purple-200' : isUnavailable ? 'text-zinc-400' : 'text-zinc-100'
              }`}
            >
              <span className="truncate">{track.title}</span>
              {isUnavailable && (
                <span className="text-[10px] bg-red-500/20 text-red-400 px-2 py-0.5 rounded border border-red-500/30 font-semibold whitespace-nowrap flex items-center gap-1 shrink-0">
                  <Lock className="w-2.5 h-2.5" />
                  Трек недоступен
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs text-zinc-500 truncate mt-0.5">
              <span>{track.artist}</span>
              <span className="px-1.5 py-0.5 rounded-md bg-white/[0.04] text-[10px] uppercase tracking-wider text-zinc-400">
                {track.source === 'offline'
                  ? 'Оффлайн'
                  : track.source === 'local'
                  ? 'Локально'
                  : 'Поток'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {track.source === 'soundcloud' && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                void downloadTrack(track);
              }}
              disabled={isOfflineSaved || isDownloading || isUnavailable}
              title={
                isUnavailable
                  ? 'Трек недоступен'
                  : isOfflineSaved
                  ? 'Сохранено для оффлайна'
                  : 'Скачать для оффлайна'
              }
              className={`p-2 rounded-xl border transition ${
                isOfflineSaved
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                  : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-purple-300 hover:border-purple-500/40 disabled:opacity-40 disabled:cursor-not-allowed'
              }`}
            >
              {isDownloading ? (
                <Loader2 className="w-4 h-4 animate-spin text-purple-400" />
              ) : isOfflineSaved ? (
                <Check className="w-4 h-4" />
              ) : (
                <Download className="w-4 h-4" />
              )}
            </button>
          )}

          <button
            onClick={(e) => {
              e.stopPropagation();
              void toggleFavorite(track.id, track);
            }}
            className={`p-2 rounded-xl transition ${
              isFav ? 'text-pink-500' : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
          </button>

          <span className="text-xs text-zinc-500 w-11 text-right font-mono">
            {formatDuration(track.duration)}
          </span>
        </div>
      </div>

      {menuPos && (
        <ContextMenu
          x={menuPos.x}
          y={menuPos.y}
          items={contextItems}
          onClose={() => setMenuPos(null)}
        />
      )}
    </>
  );
}