import { useMemo } from 'react';
import { Heart, Play } from '../components/ui/onyx-icons';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { TrackRow } from '../components/tracks/TrackRow';
import { Track } from '../types/track';
import { useT } from '../i18n';

export function FavoritesPage() {
  const t = useT();
  const { favorites, offlineTracks, localTracks, savedTracksMeta } = useLibraryStore();
  const playTrack = usePlayerStore((s) => s.playTrack);

  const favTracks = useMemo(() => {
    const byId = new Map<string, Track>();
    for (const tr of Object.values(savedTracksMeta)) {
      byId.set(tr.id, tr);
    }
    for (const tr of localTracks) {
      byId.set(tr.id, tr);
    }
    for (const tr of offlineTracks) {
      byId.set(tr.id, tr);
    }

    return favorites
      .map((id) => byId.get(id))
      .filter((tr): tr is Track => Boolean(tr));
  }, [favorites, offlineTracks, localTracks, savedTracksMeta]);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#12101a] border border-white/10 p-6 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white">{t('favorites.title')}</h2>
          <p className="text-xs text-zinc-400 mt-1">
            {t('favorites.total', { count: favTracks.length })}
          </p>
        </div>
        {favTracks.length > 0 && (
          <button
            type="button"
            onClick={() => void playTrack(favTracks[0], favTracks)}
            className="px-4 py-2 rounded-full bg-purple-600 hover:bg-purple-500 text-xs font-bold text-white flex items-center gap-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.45)] transition shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{t('favorites.playAll')}</span>
          </button>
        )}
      </div>

      {favTracks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 p-12 text-center space-y-2">
          <Heart className="w-8 h-8 text-zinc-600 mx-auto" />
          <div className="text-sm font-medium text-zinc-300">{t('favorites.empty')}</div>
          <div className="text-xs text-zinc-500">{t('favorites.emptyText')}</div>
        </div>
      ) : (
        <div className="space-y-2">
          {favTracks.map((track) => (
            <TrackRow key={track.id} track={track} queue={favTracks} />
          ))}
        </div>
      )}
    </div>
  );
}
