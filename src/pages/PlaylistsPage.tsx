import { useMemo, useState } from 'react';
import { open } from '@tauri-apps/plugin-dialog';
import { pickImageAsDataUrl } from '../lib/tauri';
import {
  Plus,
  Play,
  Shuffle,
  HardDriveDownload,
  FolderPlus,
  Disc3,
  Check,
  ImagePlus,
  Trash2,
  X,
  RotateCcw,
} from '../components/ui/onyx-icons';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { THEME_PRESETS, useThemeStore } from '../store/useThemeStore';
import { TrackRow } from '../components/tracks/TrackRow';
import { Track } from '../types/track';
import { useT } from '../i18n';

export function PlaylistsPage() {
  const t = useT();
  const {
    offlineTracks,
    localTracks,
    playlists,
    savedTracksMeta,
    playlistCovers,
    deletedPlaylistIds,
    removedTrackIdsByPlaylist,
    createPlaylist,
    addToPlaylist,
    setPlaylistCover,
    deletePlaylist,
    removeTrackFromPlaylist,
    searchQuery,
  } = useLibraryStore();

  const playTrack = usePlayerStore((s) => s.playTrack);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const { activeTheme, customPalette } = useThemeStore();

  const palette =
    activeTheme === 'custom'
      ? customPalette
      : THEME_PRESETS.find((th) => th.id === activeTheme)?.palette ?? THEME_PRESETS[0].palette;

  const [selectedId, setSelectedId] = useState<string>('offline-cache');
  const [isCreatingOpen, setIsCreatingOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [showAddPicker, setShowAddPicker] = useState(false);

  const visiblePlaylists = useMemo(
    () => playlists.filter((p) => !deletedPlaylistIds.includes(p.id)),
    [playlists, deletedPlaylistIds]
  );

  const trackMap = useMemo(() => {
    const map = new Map<string, Track>();
    Object.values(savedTracksMeta).forEach((tr) => map.set(tr.id, tr));
    localTracks.forEach((tr) => map.set(tr.id, tr));
    offlineTracks.forEach((tr) => map.set(tr.id, tr));
    return map;
  }, [offlineTracks, localTracks, savedTracksMeta]);

  const getPlaylistCover = (playlistId: string, tracks: Track[]) => {
    if (playlistCovers[playlistId]) return playlistCovers[playlistId];
    return tracks.find((tr) => tr.artwork_url)?.artwork_url ?? null;
  };

  const activePlaylist = useMemo(() => {
    if (selectedId === 'offline-cache') {
      return {
        id: 'offline-cache',
        name: t('playlists.offlineTitle'),
        subtitle: t('playlists.offlineSubtitle'),
        isSystem: true,
        tracks: offlineTracks,
        coverUrl: getPlaylistCover('offline-cache', offlineTracks),
        hasCustomCover: Boolean(playlistCovers['offline-cache']),
      };
    }

    const found = visiblePlaylists.find((p) => p.id === selectedId) ?? visiblePlaylists[0];
    if (!found) {
      return {
        id: 'offline-cache',
        name: t('playlists.offlineTitle'),
        subtitle: t('playlists.offlineSubtitle'),
        isSystem: true,
        tracks: offlineTracks,
        coverUrl: getPlaylistCover('offline-cache', offlineTracks),
        hasCustomCover: Boolean(playlistCovers['offline-cache']),
      };
    }

    const hiddenIds = new Set(removedTrackIdsByPlaylist[found.id] ?? []);
    const resolvedTracks = found.track_ids
      .filter((id) => !hiddenIds.has(id))
      .map((id) => trackMap.get(id))
      .filter((tr): tr is Track => Boolean(tr));

    return {
      id: found.id,
      name: found.name,
      subtitle: t('playlists.userPlaylist'),
      isSystem: false,
      tracks: resolvedTracks,
      coverUrl: getPlaylistCover(found.id, resolvedTracks),
      hasCustomCover: Boolean(playlistCovers[found.id]),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedId,
    visiblePlaylists,
    offlineTracks,
    trackMap,
    playlistCovers,
    removedTrackIdsByPlaylist,
    t,
  ]);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activePlaylist.tracks;
    return activePlaylist.tracks.filter(
      (tr) =>
        tr.title.toLowerCase().includes(q) ||
        tr.artist.toLowerCase().includes(q) ||
        tr.album.toLowerCase().includes(q)
    );
  }, [activePlaylist.tracks, searchQuery]);

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || creating) return;
    setCreating(true);
    try {
      await createPlaylist(trimmed);
      setNewName('');
      setIsCreatingOpen(false);
      const updated = useLibraryStore.getState().playlists;
      const last = updated[updated.length - 1];
      if (last) setSelectedId(last.id);
    } finally {
      setCreating(false);
    }
  };

  const handlePickCover = async (playlistId: string) => {
    const selected = await open({
      multiple: false,
      title: t('playlists.pickCoverTitle'),
      filters: [
        { name: t('playlists.pickCoverFilter'), extensions: ['png', 'jpg', 'jpeg', 'webp'] },
      ],
    });
    if (!selected || typeof selected !== 'string') return;
    try {
      setPlaylistCover(playlistId, await pickImageAsDataUrl(selected));
    } catch (e) {
      console.error('Не удалось установить обложку плейлиста:', e);
    }
  };

  const handleDeletePlaylist = (playlistId: string) => {
    deletePlaylist(playlistId);
    if (selectedId === playlistId) {
      setSelectedId('offline-cache');
      setShowAddPicker(false);
    }
  };

  const handleShufflePlaylist = () => {
    if (filteredTracks.length === 0) return;
    const shuffled = [...filteredTracks].sort(() => Math.random() - 0.5);
    void playTrack(shuffled[0], shuffled);
  };

  const libraryPool = useMemo(() => {
    const list = [...offlineTracks, ...localTracks];
    if (currentTrack && !list.some((tr) => tr.id === currentTrack.id)) {
      list.unshift(currentTrack);
    }
    return list;
  }, [offlineTracks, localTracks, currentTrack]);

  const tracksCountLabel =
    filteredTracks.length === 1
      ? t('playlists.tracksOne')
      : filteredTracks.length >= 2 && filteredTracks.length <= 4
        ? t('playlists.tracksFew')
        : t('playlists.tracksMany');

  return (
    <div className="space-y-4 min-w-0">
      {/* Компактная полоса переключения плейлистов + создание */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => {
            setSelectedId('offline-cache');
            setShowAddPicker(false);
          }}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-full border text-xs font-semibold transition ${
            activePlaylist.id === 'offline-cache'
              ? 'bg-purple-500/20 border-purple-400/50 text-white'
              : 'bg-[#12101a]/90 border-white/10 text-zinc-300 hover:bg-white/[0.06] hover:text-white'
          }`}
        >
          <HardDriveDownload className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{t('playlists.offlineTitle')}</span>
          <span className="text-[10px] text-zinc-400">{offlineTracks.length}</span>
        </button>

        {visiblePlaylists.map((pl) => {
          const isSelected = activePlaylist.id === pl.id;
          const hiddenIds = new Set(removedTrackIdsByPlaylist[pl.id] ?? []);
          const count = pl.track_ids.filter((id) => !hiddenIds.has(id)).length;

          return (
            <button
              key={pl.id}
              type="button"
              onClick={() => {
                setSelectedId(pl.id);
                setShowAddPicker(false);
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-full border text-xs font-semibold transition max-w-[200px] ${
                isSelected
                  ? 'bg-purple-500/20 border-purple-400/50 text-white'
                  : 'bg-[#12101a]/90 border-white/10 text-zinc-300 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <Disc3 className="w-3.5 h-3.5 text-purple-400 shrink-0" />
              <span className="truncate">{pl.name}</span>
              <span className="text-[10px] text-zinc-400 shrink-0">{count}</span>
            </button>
          );
        })}

        {isCreatingOpen ? (
          <form onSubmit={handleCreatePlaylist} className="flex items-center gap-1.5">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t('playlists.namePlaceholder')}
              autoFocus
              className="w-40 px-3 py-1.5 rounded-full bg-[#12101a] border border-purple-400/50 text-xs text-white placeholder:text-zinc-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!newName.trim() || creating}
              className="p-1.5 rounded-full bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white transition"
              title={t('playlists.create')}
            >
              <Check className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setIsCreatingOpen(false);
                setNewName('');
              }}
              className="p-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white transition"
              title={t('common.cancel')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setIsCreatingOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-dashed border-white/20 text-xs font-semibold text-zinc-300 hover:text-white transition"
          >
            <Plus className="w-3.5 h-3.5 text-purple-400" />
            <span>{t('playlists.newPlaylist')}</span>
          </button>
        )}
      </div>

      {/* Компактная шапка активного плейлиста в одну строку */}
      <div className="relative rounded-3xl overflow-hidden border border-white/10 bg-[#12101a] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div
          style={{
            background: `radial-gradient(circle at 12% 50%, ${palette.accent}28, transparent 58%)`,
          }}
          className="absolute inset-0 pointer-events-none"
        />

        <div className="relative z-10 flex items-center gap-4 min-w-0">
          {/* Обложка с кликом для смены */}
          <button
            type="button"
            onClick={() => void handlePickCover(activePlaylist.id)}
            title={t('playlists.changeCover')}
            className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border border-white/15 bg-white/[0.04] shrink-0 group"
          >
            {activePlaylist.coverUrl ? (
              <img
                src={activePlaylist.coverUrl}
                alt={activePlaylist.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-purple-400">
                {activePlaylist.isSystem ? (
                  <HardDriveDownload className="w-7 h-7 text-emerald-400" />
                ) : (
                  <Disc3 className="w-7 h-7" />
                )}
              </div>
            )}
            <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition">
              <ImagePlus className="w-5 h-5" />
            </div>
          </button>

          <div className="min-w-0">
            <div
              style={{ color: palette.accentSecondary }}
              className="text-[10px] font-bold uppercase tracking-widest"
            >
              {activePlaylist.subtitle}
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white truncate mt-0.5">
              {activePlaylist.name}
            </h2>
            <div className="text-xs text-zinc-400 mt-0.5">
              {filteredTracks.length} {tracksCountLabel}
            </div>
          </div>
        </div>

        {/* Кнопки управления плейлистом */}
        <div className="relative z-10 flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (filteredTracks.length > 0) {
                void playTrack(filteredTracks[0], filteredTracks);
              }
            }}
            disabled={filteredTracks.length === 0}
            className="px-4 py-2 rounded-full bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-xs font-bold text-white flex items-center gap-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.45)] transition"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{t('playlists.listen')}</span>
          </button>

          <button
            type="button"
            onClick={handleShufflePlaylist}
            disabled={filteredTracks.length === 0}
            title={t('playlists.shuffleTitle')}
            className="p-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 border border-white/10 text-zinc-200 transition"
          >
            <Shuffle className="w-3.5 h-3.5" />
          </button>

          {!activePlaylist.isSystem && (
            <button
              type="button"
              onClick={() => setShowAddPicker((v) => !v)}
              className={`px-3.5 py-2 rounded-full border text-xs font-semibold flex items-center gap-1.5 transition ${
                showAddPicker
                  ? 'bg-purple-500/20 border-purple-400/50 text-white'
                  : 'bg-white/[0.05] hover:bg-white/[0.09] border-white/10 text-zinc-200'
              }`}
            >
              <FolderPlus className="w-3.5 h-3.5 text-purple-300" />
              <span>{showAddPicker ? t('playlists.done') : t('playlists.addTracks')}</span>
            </button>
          )}

          {activePlaylist.hasCustomCover && (
            <button
              type="button"
              onClick={() => setPlaylistCover(activePlaylist.id, null)}
              title={t('playlists.resetCover')}
              className="p-2 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-zinc-400 hover:text-white transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}

          {!activePlaylist.isSystem && (
            <button
              type="button"
              onClick={() => handleDeletePlaylist(activePlaylist.id)}
              title={t('playlists.delete')}
              className="p-2 rounded-full bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Панель быстрого добавления треков */}
      {showAddPicker && !activePlaylist.isSystem && (
        <div className="rounded-3xl bg-[#12101a] border border-purple-500/30 p-4 space-y-2.5 min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white">{t('playlists.addFromLibrary')}</span>
            <button
              type="button"
              onClick={() => setShowAddPicker(false)}
              className="text-zinc-400 hover:text-white p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {libraryPool.length === 0 ? (
            <p className="text-xs text-zinc-500">{t('playlists.noLocalTracks')}</p>
          ) : (
            <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
              {libraryPool.map((tr) => {
                const alreadyIn = activePlaylist.tracks.some((pt) => pt.id === tr.id);
                return (
                  <div
                    key={tr.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[#0b0a10] border border-white/5 min-w-0"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-100 truncate">{tr.title}</div>
                      <div className="text-[11px] text-zinc-500 truncate">{tr.artist}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void addToPlaylist(activePlaylist.id, tr.id, tr)}
                      disabled={alreadyIn}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 transition shrink-0 ${
                        alreadyIn
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                          : 'bg-purple-600 hover:bg-purple-500 text-white'
                      }`}
                    >
                      {alreadyIn ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>{t('playlists.inPlaylist')}</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3" />
                          <span>{t('playlists.add')}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Список треков */}
      {filteredTracks.length === 0 ? (
        <div className="rounded-3xl bg-[#12101a]/50 border border-dashed border-white/10 py-8 px-4 text-center space-y-1.5">
          <p className="text-sm font-semibold text-zinc-300">{t('playlists.empty')}</p>
          <p className="text-xs text-zinc-500">
            {activePlaylist.isSystem
              ? t('playlists.emptySystemHint')
              : t('playlists.emptyUserHint')}
          </p>
        </div>
      ) : (
        <div className="space-y-2 min-w-0">
          {filteredTracks.map((track) => (
            <div key={track.id} className="flex items-center gap-2 min-w-0">
              <div className="flex-1 min-w-0">
                <TrackRow track={track} queue={filteredTracks} />
              </div>
              {!activePlaylist.isSystem && (
                <button
                  type="button"
                  onClick={() => removeTrackFromPlaylist(activePlaylist.id, track.id)}
                  className="p-2.5 rounded-xl bg-white/[0.03] hover:bg-rose-500/15 border border-white/10 hover:border-rose-500/30 text-zinc-400 hover:text-rose-300 transition shrink-0"
                  title={t('playlists.removeTrack')}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
