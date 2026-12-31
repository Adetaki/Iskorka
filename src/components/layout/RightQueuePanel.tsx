import { useEffect, useState } from 'react';
import {
  ListMusic,
  Sparkles,
  X,
  Music,
  ListX,
  GripVertical,
  Play,
  Pause,
  Radio,
  MoreHorizontal,
  ArrowUp,
  ArrowDown,
  Trash2,
  Clock3,
} from '../ui/onyx-icons';
import { usePlayerStore } from '../../store/usePlayerStore';
import { LyricsTypewriter } from '../LyricsTypewriter';
import { Track } from '../../types/track';
import { useT } from '../../i18n';
import { ContextMenuItem, useContextMenu } from '../ui/ContextMenu';
import { pushToast } from '../../store/useToastStore';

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

function formatTotalMinutes(totalSec: number) {
  return Math.max(1, Math.round(totalSec / 60));
}

export function RightQueuePanel({ defaultTab = 'queue', onClose }: RightQueuePanelProps) {
  const t = useT();
  const { openMenu } = useContextMenu();
  const [tab, setTab] = useState<'queue' | 'lyrics'>(defaultTab);
  const [dragId, setDragId] = useState<string | null>(null);

  const queue = usePlayerStore((s) => s.queue);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const moveInQueue = usePlayerStore((s) => s.moveInQueue);
  const reorderQueue = usePlayerStore((s) => s.reorderQueue);
  const clearQueue = usePlayerStore((s) => s.clearQueue);

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  const handlePlayFromQueue = (track: Track) => {
    if (currentTrack?.id === track.id) {
      togglePlay();
      return;
    }
    void playTrack(track, queue.length > 0 ? queue : [track]);
  };

  const startDrag = (e: React.PointerEvent<HTMLButtonElement>, trackId: string) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // синтетическое событие без активного указателя
    }
    setDragId(trackId);
  };

  // Слушаем указатель на window: перетаскивание не сломается, если курсор
  // выйдет за пределы ручки или строка переедет при перестановке.
  useEffect(() => {
    if (!dragId) return;

    const onMove = (e: PointerEvent) => {
      const under = document.elementFromPoint(e.clientX, e.clientY);
      const row = under?.closest('[data-track-id]') as HTMLElement | null;
      const overId = row?.dataset.trackId;
      if (overId && overId !== dragId) {
        reorderQueue(dragId, overId);
      }
    };
    const onUp = () => setDragId(null);

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [dragId, reorderQueue]);

  const upNext = queue.filter((tr) => tr.id !== currentTrack?.id);
  const totalSeconds = upNext.reduce((sum, tr) => sum + (tr.duration || 0), 0);
  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  const handleRemove = (track: Track) => {
    removeFromQueue(track.id);
    pushToast(t('toast.removedFromQueue'), { description: track.title, icon: 'queue' });
  };

  const handleClear = () => {
    clearQueue();
    pushToast(t('toast.queueCleared'), { tone: 'info', icon: 'queue' });
  };

  const handleOpenRowMenu = (anchor: HTMLElement, track: Track, idx: number) => {
    const items: ContextMenuItem[] = [
      {
        label: t('queue.playNow'),
        icon: <Play className="w-4 h-4" />,
        onClick: () => handlePlayFromQueue(track),
      },
      {
        label: t('queue.moveUp'),
        icon: <ArrowUp className="w-4 h-4" />,
        disabled: idx === 0,
        onClick: () => {
          moveInQueue(track.id, -1);
          pushToast(t('toast.queueMoved'), { description: track.title, tone: 'default', icon: 'queue' });
        },
      },
      {
        label: t('queue.moveDown'),
        icon: <ArrowDown className="w-4 h-4" />,
        disabled: idx === upNext.length - 1,
        onClick: () => {
          moveInQueue(track.id, 1);
          pushToast(t('toast.queueMoved'), { description: track.title, tone: 'default', icon: 'queue' });
        },
      },
      {
        divider: true,
        label: t('queue.remove'),
        icon: <Trash2 className="w-4 h-4" />,
        danger: true,
        onClick: () => handleRemove(track),
      },
    ];
    openMenu({ items, anchor, heading: track.title, subheading: track.artist });
  };

  const tabBtn = (active: boolean) => `queue-tab ${active ? 'is-active' : ''}`;

  return (
    <aside className="queue-panel">
      {/* Вкладки панели */}
      <div className="queue-panel-head">
        <div className="queue-tabs">
          <button type="button" onClick={() => setTab('queue')} className={tabBtn(tab === 'queue')}>
            <ListMusic className="w-3.5 h-3.5" />
            <span>{t('queue.title')}</span>
            {upNext.length > 0 && <span className="queue-tab-count">{upNext.length}</span>}
          </button>
          <button type="button" onClick={() => setTab('lyrics')} className={tabBtn(tab === 'lyrics')}>
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t('queue.lyrics')}</span>
          </button>
        </div>

        <div className="flex items-center gap-0.5">
          {tab === 'queue' && upNext.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              title={t('queue.clearHint')}
              aria-label={t('queue.clear')}
              className="queue-icon-btn hover:text-rose-300"
            >
              <ListX className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title={t('queue.hide')}
            aria-label={t('queue.hide')}
            className="queue-icon-btn"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Контент выбранной вкладки */}
      {tab === 'lyrics' ? (
        <div className="flex-1 min-h-0 p-3 overflow-hidden">
          <LyricsTypewriter onClose={onClose} />
        </div>
      ) : (
        <div className="queue-scroll">
          {currentTrack && (
            <div className="queue-now">
              <div className="queue-section-label is-accent">
                <Radio className="w-3 h-3" />
                {t('home.nowPlaying')}
              </div>
              <div className="queue-now-card">
                {currentTrack.artwork_url ? (
                  <img
                    src={currentTrack.artwork_url}
                    alt={currentTrack.title}
                    className="queue-now-art"
                  />
                ) : (
                  <div className="queue-now-art queue-art-empty">
                    <Music className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="queue-now-title truncate">{currentTrack.title}</div>
                  <div className="queue-now-artist truncate">{currentTrack.artist}</div>
                  <div className="queue-now-progress">
                    <div style={{ width: `${progressPct}%` }} />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-[var(--iskorka-muted)] tabular-nums mt-1">
                    <span>{formatSec(currentTime)}</span>
                    <span>{formatSec(duration)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handlePlayFromQueue(currentTrack)}
                  title={isPlaying ? t('player.pause') : t('player.play')}
                  aria-label={isPlaying ? t('player.pause') : t('player.play')}
                  className="queue-now-play"
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )}
                </button>
              </div>
            </div>
          )}

          {upNext.length > 0 && (
            <div className="queue-upnext-head">
              <div className="queue-section-label">
                {t('queue.upNext')} · {upNext.length}
              </div>
              <span className="queue-total">
                <Clock3 className="w-3 h-3" />
                {formatTotalMinutes(totalSeconds)} {t('sleep.minutesShort')}
              </span>
            </div>
          )}

          {upNext.length === 0 ? (
            <div className="queue-empty">
              <span className="queue-empty-icon">
                <ListMusic className="w-6 h-6" />
              </span>
              <div className="queue-empty-title">
                {currentTrack ? t('queue.endOfQueue') : t('queue.empty')}
              </div>
              <div className="queue-empty-hint">
                {currentTrack ? t('queue.endOfQueueHint') : t('queue.emptyHint')}
              </div>
            </div>
          ) : (
            <div className="queue-list">
              {upNext.map((track, idx) => (
                <div
                  key={`${track.id}_${idx}`}
                  data-track-id={track.id}
                  className={`queue-row group ${dragId === track.id ? 'is-dragging' : ''}`}
                >
                  <button
                    type="button"
                    title={t('queue.drag')}
                    aria-label={`${t('queue.drag')}: ${track.title}`}
                    onPointerDown={(e) => startDrag(e, track.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        moveInQueue(track.id, -1);
                      } else if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        moveInQueue(track.id, 1);
                      }
                    }}
                    className="queue-drag"
                  >
                    <GripVertical className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePlayFromQueue(track)}
                    className="queue-row-main"
                    title={t('home.listenTo', { title: track.title })}
                  >
                    <span className="queue-row-index tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    {track.artwork_url ? (
                      <img
                        src={track.artwork_url}
                        alt={track.title}
                        loading="lazy"
                        className="queue-row-art"
                      />
                    ) : (
                      <div className="queue-row-art queue-art-empty">
                        <Music className="w-3.5 h-3.5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="queue-row-title truncate">{track.title}</div>
                      <div className="queue-row-artist truncate">{track.artist}</div>
                    </div>
                    <span className="queue-row-duration tabular-nums">
                      {formatSec(track.duration)}
                    </span>
                  </button>

                  <div className="queue-row-actions">
                    <button
                      type="button"
                      title={t('queue.remove')}
                      aria-label={`${t('queue.remove')}: ${track.title}`}
                      onClick={() => handleRemove(track)}
                      className="queue-icon-btn is-compact hover:text-rose-300"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title={t('playlists.more')}
                      aria-label={t('playlists.more')}
                      aria-haspopup="menu"
                      onClick={(e) => handleOpenRowMenu(e.currentTarget, track, idx)}
                      className="queue-icon-btn is-compact"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
