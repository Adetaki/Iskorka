import { useMemo } from 'react';
import { Heart } from 'lucide-react';
import { useLibraryStore } from '../store/useLibraryStore';
import { TrackRow } from '../components/tracks/TrackRow';
import { Track } from '../types/track';

export function FavoritesPage() {
  const { favorites, offlineTracks, localTracks, savedTracksMeta } = useLibraryStore();

  const favTracks = useMemo(() => {
    const byId = new Map<string, Track>();
    for (const t of Object.values(savedTracksMeta)) {
      byId.set(t.id, t);
    }
    for (const t of localTracks) {
      byId.set(t.id, t);
    }
    for (const t of offlineTracks) {
      byId.set(t.id, t);
    }

    return favorites
      .map((id) => byId.get(id))
      .filter((t): t is Track => Boolean(t));
  }, [favorites, offlineTracks, localTracks, savedTracksMeta]);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#12101a] border border-white/10 p-6">
        <h2 className="text-lg font-bold text-white">Избранные треки</h2>
        <p className="text-xs text-zinc-400 mt-1">Всего в избранном: {favTracks.length}</p>
      </div>

      {favTracks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 p-12 text-center space-y-2">
          <Heart className="w-8 h-8 text-zinc-600 mx-auto" />
          <div className="text-sm font-medium text-zinc-300">Нет избранных треков</div>
          <div className="text-xs text-zinc-500">Нажми сердечко рядом с любым треком.</div>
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