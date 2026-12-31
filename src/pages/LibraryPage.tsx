import { useMemo, useState } from 'react';
import {
  FolderPlus,
  HardDriveDownload,
  FolderOpen,
  CheckSquare,
  Square,
  ListPlus,
  ListMusic,
  Heart,
  Trash2,
  X,
  Search,
} from '../components/ui/onyx-icons';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { TrackRow } from '../components/tracks/TrackRow';
import { Track } from '../types/track';
import { useT } from '../i18n';

type SourceFilter = 'all' | 'offline' | 'local';

export function LibraryPage() {
  const t = useT();
  const {
    folders,
    localTracks,
    offlineTracks,
    playlists,
    deletedPlaylistIds,
    favorites,
    hiddenLibraryTrackIds,
    addFolder,
    addToPlaylist,
    toggleFavorite,
    removeTracksFromLibrary,
    searchQuery,
    setSearchQuery,
  } = useLibraryStore();

  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const playNextInQueue = usePlayerStore((s) => s.playNextInQueue);

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [targetPlaylistId, setTargetPlaylistId] = useState<string>('');
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');

  const visiblePlaylists = useMemo(
    () => playlists.filter((p) => !deletedPlaylistIds.includes(p.id)),
    [playlists, deletedPlaylistIds]
  );

  const allTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const hiddenSet = new Set(hiddenLibraryTrackIds);
    const pool =
      sourceFilter === 'offline'
        ? offlineTracks
        : sourceFilter === 'local'
          ? localTracks
          : [...offlineTracks, ...localTracks];
    return pool.filter((tr) => {
      if (hiddenSet.has(tr.id)) return false;
      if (!q) return true;
      return (
        tr.title.toLowerCase().includes(q) ||
        tr.artist.toLowerCase().includes(q) ||
        tr.album.toLowerCase().includes(q)
      );
    });
  }, [offlineTracks, localTracks, searchQuery, hiddenLibraryTrackIds, sourceFilter]);

  const selectedTracks = useMemo(
    () => allTracks.filter((tr) => selectedIds.includes(tr.id)),
    [allTracks, selectedIds]
  );

  const effectivePlaylistId =
    targetPlaylistId || (visiblePlaylists[0] ? visiblePlaylists[0].id : '');

  const toggleSelectTrack = (trackId: string) => {
    setSelectedIds((prev) =>
      prev.includes(trackId) ? prev.filter((id) => id !== trackId) : [...prev, trackId]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === allTracks.length && allTracks.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(allTracks.map((tr) => tr.id));
    }
  };

  const clearSelection = () => {
    setSelectedIds([]);
    setSelectionMode(false);
  };

  const handleBulkAddToPlaylist = async () => {
    if (!effectivePlaylistId || selectedTracks.length === 0) return;
    for (const track of selectedTracks) {
      await addToPlaylist(effectivePlaylistId, track.id, track);
    }
    const plName =
      visiblePlaylists.find((p) => p.id === effectivePlaylistId)?.name || 'playlist';
    setActionNotice(
      t('library.noticeAddedPlaylist', { name: plName, count: selectedTracks.length })
    );
    clearSelection();
  };

  const handleBulkAddToQueue = (next: boolean) => {
    if (selectedTracks.length === 0) return;
    if (next) {
      [...selectedTracks].reverse().forEach((track) => playNextInQueue(track));
      setActionNotice(t('library.noticeNext', { count: selectedTracks.length }));
    } else {
      selectedTracks.forEach((track) => addToQueue(track));
      setActionNotice(t('library.noticeQueue', { count: selectedTracks.length }));
    }
    clearSelection();
  };

  const handleBulkFavorite = async () => {
    if (selectedTracks.length === 0) return;
    for (const track of selectedTracks) {
      if (!favorites.includes(track.id)) {
        await toggleFavorite(track.id, track);
      }
    }
    setActionNotice(t('library.noticeFav', { count: selectedTracks.length }));
    clearSelection();
  };

  const handleBulkRemoveFromLibrary = () => {
    if (selectedTracks.length === 0) return;
    const ids = selectedTracks.map((tr) => tr.id);
    removeTracksFromLibrary(ids);
    setActionNotice(t('library.noticeDeleted', { count: ids.length }));
    clearSelection();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#12101a] border border-white/10 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white">{t('library.title')}</h2>
          <p className="text-xs text-zinc-400 mt-1">
            {t('library.subtitle', {
              offline: offlineTracks.length,
              local: localTracks.length,
            })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {allTracks.length > 0 && (
            <button
              onClick={() => {
                if (selectionMode) {
                  clearSelection();
                } else {
                  setSelectionMode(true);
                }
              }}
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-bold transition ${
                selectionMode
                  ? 'bg-purple-500/20 border-purple-400/50 text-purple-200'
                  : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-zinc-200'
              }`}
            >
              <CheckSquare className="w-4 h-4 text-purple-400" />
              <span>{selectionMode ? t('library.cancelSelection') : t('library.select')}</span>
            </button>
          )}

          <button
            onClick={addFolder}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-xs font-bold text-white shadow-lg shadow-purple-600/20 transition"
          >
            <FolderPlus className="w-4 h-4" />
            <span>{t('library.addFolder')}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('library.filterPlaceholder')}
            aria-label={t('library.filterPlaceholder')}
            className="w-full bg-[#0b0a10] border border-white/10 rounded-xl pl-10 pr-9 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-purple-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-500 hover:text-white hover:bg-white/[0.06] transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'all', label: t('library.sourceAll'), count: offlineTracks.length + localTracks.length },
              { id: 'offline', label: t('library.sourceOffline'), count: offlineTracks.length },
              { id: 'local', label: t('library.sourceLocal'), count: localTracks.length },
            ] as Array<{ id: SourceFilter; label: string; count: number }>
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSourceFilter(opt.id)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition ${
                sourceFilter === opt.id
                  ? 'bg-purple-500/20 border-purple-400/45 text-purple-200'
                  : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white'
              }`}
            >
              {opt.label}
              <span className="ml-1.5 text-[10px] opacity-70">{opt.count}</span>
            </button>
          ))}
        </div>
      </div>

      {actionNotice && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300">
          <span>{actionNotice}</span>
          <button
            onClick={() => setActionNotice(null)}
            className="text-emerald-200/70 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {selectionMode && allTracks.length > 0 && (
        <div className="rounded-2xl bg-[#181426] border border-purple-500/35 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={toggleSelectAll}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-xs font-semibold text-zinc-200 transition"
            >
              {selectedIds.length === allTracks.length ? (
                <CheckSquare className="w-4 h-4 text-purple-400" />
              ) : (
                <Square className="w-4 h-4 text-zinc-400" />
              )}
              <span>
                {selectedIds.length === allTracks.length
                  ? t('library.deselectAll')
                  : t('library.selectAll')}
              </span>
            </button>
            <span className="text-xs font-semibold text-purple-200">
              {t('library.selected', { count: selectedIds.length })}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {visiblePlaylists.length > 0 && (
              <div className="flex items-center gap-1.5">
                <select
                  value={effectivePlaylistId}
                  onChange={(e) => setTargetPlaylistId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl bg-[#0b0912] border border-white/10 text-xs text-zinc-200 focus:outline-none focus:border-purple-400/50"
                >
                  {visiblePlaylists.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.name}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleBulkAddToPlaylist}
                  disabled={selectedTracks.length === 0}
                  className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-xs font-bold text-white flex items-center gap-1.5 transition"
                >
                  <ListMusic className="w-3.5 h-3.5" />
                  <span>{t('library.toPlaylist')}</span>
                </button>
              </div>
            )}

            <button
              onClick={() => handleBulkAddToQueue(true)}
              disabled={selectedTracks.length === 0}
              className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 border border-white/10 text-xs font-semibold text-zinc-200 flex items-center gap-1.5 transition"
            >
              <ListPlus className="w-3.5 h-3.5 text-purple-300" />
              <span>{t('library.next')}</span>
            </button>

            <button
              onClick={() => handleBulkAddToQueue(false)}
              disabled={selectedTracks.length === 0}
              className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 border border-white/10 text-xs font-semibold text-zinc-200 flex items-center gap-1.5 transition"
            >
              <ListPlus className="w-3.5 h-3.5 text-zinc-300" />
              <span>{t('library.toQueue')}</span>
            </button>

            <button
              onClick={handleBulkFavorite}
              disabled={selectedTracks.length === 0}
              className="px-3 py-1.5 rounded-xl bg-pink-500/15 hover:bg-pink-500/25 disabled:opacity-40 border border-pink-500/30 text-xs font-semibold text-pink-200 flex items-center gap-1.5 transition"
            >
              <Heart className="w-3.5 h-3.5" />
              <span>{t('library.toFavorites')}</span>
            </button>

            <button
              onClick={handleBulkRemoveFromLibrary}
              disabled={selectedTracks.length === 0}
              className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-40 border border-rose-500/30 text-xs font-semibold text-rose-200 flex items-center gap-1.5 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t('library.delete')}</span>
            </button>
          </div>
        </div>
      )}

      {folders.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {folders.map((f) => (
            <div
              key={f}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/[0.03] border border-white/5 text-xs text-zinc-400"
            >
              <FolderOpen className="w-3.5 h-3.5 text-purple-400" />
              <span>{f}</span>
            </div>
          ))}
        </div>
      )}

      {allTracks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 p-12 text-center space-y-2">
          <HardDriveDownload className="w-8 h-8 text-zinc-600 mx-auto" />
          <div className="text-sm font-medium text-zinc-300">{t('library.empty')}</div>
          <div className="text-xs text-zinc-500">{t('library.emptyText')}</div>
        </div>
      ) : (
        <div className="space-y-2">
          {allTracks.map((track: Track) => {
            const isChecked = selectedIds.includes(track.id);
            return (
              <div key={track.id} className="flex items-center gap-2.5">
                {selectionMode && (
                  <button
                    onClick={() => toggleSelectTrack(track.id)}
                    className={`p-2 rounded-xl border transition shrink-0 ${
                      isChecked
                        ? 'bg-purple-600/25 border-purple-400/60 text-purple-200'
                        : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white'
                    }`}
                    title={isChecked ? t('library.deselectTrack') : t('library.selectTrack')}
                  >
                    {isChecked ? (
                      <CheckSquare className="w-4 h-4" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                )}
                <div className="flex-1 min-w-0">
                  <TrackRow track={track} queue={allTracks} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
