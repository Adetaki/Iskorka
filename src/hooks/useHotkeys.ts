import { useEffect } from 'react';
import { usePlayerStore } from '../store/usePlayerStore';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    target.isContentEditable
  );
}

export function useHotkeys() {
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const nextTrack = usePlayerStore((s) => s.nextTrack);
  const prevTrack = usePlayerStore((s) => s.prevTrack);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Системные/наушниковые медиа-клавиши обрабатываем всегда
      if (e.key === 'MediaTrackNext') {
        e.preventDefault();
        void nextTrack();
        return;
      }
      if (e.key === 'MediaTrackPrevious') {
        e.preventDefault();
        prevTrack();
        return;
      }
      if (e.key === 'MediaPlayPause') {
        e.preventDefault();
        togglePlay();
        return;
      }

      // Обычные шорткаты не перехватываем при наборе текста
      if (isTypingTarget(e.target)) return;

      if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        void nextTrack();
      } else if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        prevTrack();
      } else if (e.code === 'Space' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        togglePlay();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePlay, nextTrack, prevTrack]);
}