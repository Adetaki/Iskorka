import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Play, Pause, Shuffle, ListPlus, Waves, MicVocal } from '../components/ui/onyx-icons';
import { useArtistViewStore } from '../store/useArtistViewStore';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { TrackRow } from '../components/tracks/TrackRow';
import { searchMusic } from '../lib/musicSearch';
import { useSourceStore } from '../store/useSourceStore';
import { Track } from '../types/track';
import { useT } from '../i18n';

function formatDuration(sec: number): string {
  if (!sec || Number.isNaN(sec)) return '--:--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function tracksCountWord(count: number, t: (key: string) => string): string {
  if (count === 1) return t('playlists.tracksOne');
  if (count >= 2 && count <= 4) return t('playlists.tracksFew');
  return t('playlists.tracksMany');
}

/**
 * Страница исполнителя: все его треки из медиатеки, истории, очереди и
 * сохранённых метаданных. Открывается кликом по имени артиста.
 */
export function ArtistPage() {
  const t = useT();
  const artist = useArtistViewStore((s) => s.artist);
  const close = useArtistViewStore((s) => s.close);

  const allAvailableTracks = useLibraryStore((s) => s.allAvailableTracks);
  const savedTracksMeta = useLibraryStore((s) => s.savedTracksMeta);
  const favorites = useLibraryStore((s) => s.favorites);
  const playlists = useLibraryStore((s) => s.playlists);

  const history = usePlayerStore((s) => s.history);
  const queue = usePlayerStore((s) => s.queue);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const startMyWave = usePlayerStore((s) => s.startMyWave);

  const [onlineTracks, setOnlineTracks] = useState<Track[]>([]);
  const [catalogState, setCatalogState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');

  // Догружаем каталог исполнителя из выбранного источника (SoundCloud / YouTube Music / оба): локальных источников мало,
  // иначе на странице были бы только уже проигранные/сохранённые треки.
  useEffect(() => {
    if (!artist) return;
    let cancelled = false;
    setOnlineTracks([]);
    setCatalogState('loading');

    const timer = window.setTimeout(() => {
      searchMusic(artist, useSourceStore.getState().source)
        .then((found) => {
          if (cancelled) return;
          const key = artist.trim().toLowerCase();
          const matching = found.filter((track) => {
            if (!track.artist) return false;
            const artistName = track.artist.trim().toLowerCase();
            return artistName === key || artistName.includes(key) || key.includes(artistName);
          });
          setOnlineTracks(matching);
          setCatalogState('done');
        })
        .catch(() => {
          if (!cancelled) setCatalogState('error');
        });
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [artist]);

  const tracks = useMemo(() => {
    if (!artist) return [];
    const key = artist.trim().toLowerCase();
    const map = new Map<string, Track>();
    const seenKeys = new Set<string>();
    const duplicateKey = (track: Track) =>
      `${track.title.trim().toLowerCase()}|${track.artist.trim().toLowerCase()}|${Math.round(
        track.duration || 0
      )}`;

    const add = (track: Track | null | undefined) => {
      if (!track || !track.artist || track.artist.trim().toLowerCase() !== key) return;
      const dup = duplicateKey(track);
      if (seenKeys.has(dup)) return;
      seenKeys.add(dup);
      map.set(track.id, track);
    };

    const known = new Map<string, Track>();
    for (const track of allAvailableTracks()) known.set(track.id, track);
    for (const track of Object.values(savedTracksMeta)) known.set(track.id, track);
    for (const entry of history) known.set(entry.track.id, entry.track);
    for (const track of queue) known.set(track.id, track);

    for (const track of known.values()) add(track);
    for (const id of favorites) add(known.get(id));
    for (const playlist of playlists) {
      for (const id of playlist.track_ids) add(known.get(id));
    }
    for (const track of onlineTracks) add(track);

    return [...map.values()].sort(
      (a, b) => a.title.localeCompare(b.title) || a.album.localeCompare(b.album)
    );
  }, [
    artist,
    allAvailableTracks,
    savedTracksMeta,
    favorites,
    playlists,
    history,
    queue,
    onlineTracks,
  ]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  if (!artist) return null;

  const totalDuration = tracks.reduce((sum, track) => sum + (track.duration || 0), 0);
  const cover = tracks.find((track) => track.artwork_url)?.artwork_url ?? null;
  const isArtistPlaying = tracks.some((track) => track.id === currentTrack?.id) && isPlaying;

  const playAll = (shuffle = false) => {
    if (tracks.length === 0) return;
    const list = shuffle ? [...tracks].sort(() => Math.random() - 0.5) : tracks;
    void playTrack(list[0], list);
  };

  const playOrToggle = () => {
    if (isArtistPlaying) {
      togglePlay();
      return;
    }
    playAll(false);
  };

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={close}
        className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white transition"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        {t('common.back')}
      </button>

      <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#12101a] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 12% 50%, rgba(var(--iskorka-accent-rgb),0.16), transparent 58%)',
          }}
        />

        <div className="relative z-10 flex items-center gap-4 min-w-0">
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border border-white/15 bg-white/[0.04] shrink-0 flex items-center justify-center">
            {cover ? (
              <img src={cover} alt="" className="w-full h-full object-cover" />
            ) : (
              <MicVocal className="w-8 h-8 text-purple-300" />
            )}
          </div>

          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-widest text-purple-300/80">
              {t('artist.kicker')}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white truncate mt-0.5">
              {artist}
            </h1>
            <div className="text-xs text-zinc-400 mt-1 flex flex-wrap items-center gap-x-1.5">
              <span>
                {tracks.length} {tracksCountWord(tracks.length, t)}
              </span>
              {totalDuration > 0 && <span>· {formatDuration(totalDuration)}</span>}
              {catalogState === 'loading' && (
                <span className="text-zinc-500">· {t('artist.loadingCatalog')}</span>
              )}
              {catalogState === 'error' && (
                <span className="text-rose-400/80">· {t('artist.catalogError')}</span>
              )}
            </div>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={playOrToggle}
            disabled={tracks.length === 0}
            className="px-4 py-2 rounded-full bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-xs font-bold text-white flex items-center gap-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.45)] transition"
          >
            {isArtistPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>{t('artist.playAll')}</span>
          </button>

          <button
            type="button"
            onClick={() => playAll(true)}
            disabled={tracks.length === 0}
            title={t('home.shuffleTitle')}
            className="p-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 border border-white/10 text-zinc-200 transition"
          >
            <Shuffle className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              for (const track of tracks) addToQueue(track);
            }}
            disabled={tracks.length === 0 || !currentTrack}
            title={t('track.addQueue')}
            className="p-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 border border-white/10 text-zinc-200 transition"
          >
            <ListPlus className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void startMyWave(tracks[0])}
            disabled={tracks.length === 0}
            title={t('nav.wave')}
            className="p-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 border border-white/10 text-zinc-200 transition"
          >
            <Waves className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between gap-3 mb-2.5 px-1">
          <h2 className="text-sm font-bold text-white tracking-tight">{t('artist.tracks')}</h2>
          <span className="text-[11px] text-zinc-500 truncate">{artist}</span>
        </div>

        {tracks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 p-10 text-center space-y-2">
            <MicVocal className="w-8 h-8 text-zinc-600 mx-auto" />
            <div className="text-sm font-medium text-zinc-300">{t('artist.empty')}</div>
            <div className="text-xs text-zinc-500">{t('artist.emptyHint')}</div>
          </div>
        ) : (
          <div className="space-y-2">
            {tracks.map((track) => (
              <TrackRow key={track.id} track={track} queue={tracks} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
