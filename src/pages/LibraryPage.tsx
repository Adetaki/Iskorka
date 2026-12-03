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
} from 'lucide-react';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { TrackRow } from '../components/tracks/TrackRow';
import { Track } from '../types/track';

export function LibraryPage() {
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
  } = useLibraryStore();

  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const playNextInQueue = usePlayerStore((s) => s.playNextInQueue);

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [targetPlaylistId, setTargetPlaylistId] = useState<string>('');
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const visiblePlaylists = useMemo(
    () => playlists.filter((p) => !deletedPlaylistIds.includes(p.id)),
    [playlists, deletedPlaylistIds]
  );

  const allTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const hiddenSet = new Set(hiddenLibraryTrackIds);
    return [...offlineTracks, ...localTracks].filter((t) => {
      if (hiddenSet.has(t.id)) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q)
      );
    });
  }, [offlineTracks, localTracks, searchQuery, hiddenLibraryTrackIds]);

  const selectedTracks = useMemo(
    () => allTracks.filter((t) => selectedIds.includes(t.id)),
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
      setSelectedIds(allTracks.map((t) => t.id));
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
      visiblePlaylists.find((p) => p.id === effectivePlaylistId)?.name || 'плейлист';
    setActionNotice(`Добавлено в «${plName}»: ${selectedTracks.length} трек(ов)`);
    clearSelection();
  };

  const handleBulkAddToQueue = (next: boolean) => {
    if (selectedTracks.length === 0) return;
    if (next) {
      [...selectedTracks].reverse().forEach((track) => playNextInQueue(track));
      setActionNotice(`Поставлено далее в очереди: ${selectedTracks.length}`);
    } else {
      selectedTracks.forEach((track) => addToQueue(track));
      setActionNotice(`Добавлено в очередь: ${selectedTracks.length}`);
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
    setActionNotice(`Добавлено в избранное: ${selectedTracks.length}`);
    clearSelection();
  };

  const handleBulkRemoveFromLibrary = () => {
    if (selectedTracks.length === 0) return;
    const ids = selectedTracks.map((t) => t.id);
    removeTracksFromLibrary(ids);
    setActionNotice(`Удалено из медиатеки: ${ids.length}`);
    clearSelection();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#12101a] border border-white/10 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white">Медиатека и оффлайн-треки</h2>
          <p className="text-xs text-zinc-400 mt-1">
            Скачано из Ether: {offlineTracks.length} • Локальных с диска: {localTracks.length}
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
              <span>{selectionMode ? 'Отменить выбор' : 'Выбрать'}</span>
            </button>
          )}

          <button
            onClick={addFolder}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-xs font-bold text-white shadow-lg shadow-purple-600/20 transition"
          >
            <FolderPlus className="w-4 h-4" />
            <span>ДОБАВИТЬ ПАПКУ С ДИСКА</span>
          </button>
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
                {selectedIds.length === allTracks.length ? 'Снять со всех' : 'Выбрать все'}
              </span>
            </button>
            <span className="text-xs font-semibold text-purple-200">
              Выбрано: {selectedIds.length}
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
                  <span>В плейлист</span>
                </button>
              </div>
            )}

            <button
              onClick={() => handleBulkAddToQueue(true)}
              disabled={selectedTracks.length === 0}
              className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 border border-white/10 text-xs font-semibold text-zinc-200 flex items-center gap-1.5 transition"
            >
              <ListPlus className="w-3.5 h-3.5 text-purple-300" />
              <span>Далее</span>
            </button>

            <button
              onClick={() => handleBulkAddToQueue(false)}
              disabled={selectedTracks.length === 0}
              className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 border border-white/10 text-xs font-semibold text-zinc-200 flex items-center gap-1.5 transition"
            >
              <ListPlus className="w-3.5 h-3.5 text-zinc-300" />
              <span>В очередь</span>
            </button>

            <button
              onClick={handleBulkFavorite}
              disabled={selectedTracks.length === 0}
              className="px-3 py-1.5 rounded-xl bg-pink-500/15 hover:bg-pink-500/25 disabled:opacity-40 border border-pink-500/30 text-xs font-semibold text-pink-200 flex items-center gap-1.5 transition"
            >
              <Heart className="w-3.5 h-3.5" />
              <span>В избранное</span>
            </button>

            <button
              onClick={handleBulkRemoveFromLibrary}
              disabled={selectedTracks.length === 0}
              className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-40 border border-rose-500/30 text-xs font-semibold text-rose-200 flex items-center gap-1.5 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Удалить</span>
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
          <div className="text-sm font-medium text-zinc-300">Пока пусто</div>
          <div className="text-xs text-zinc-500">
            Добавь папку с музыкой с компьютера или скачай треки во вкладке Ether.
          </div>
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
                    title={isChecked ? 'Снять выбор' : 'Выбрать трек'}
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