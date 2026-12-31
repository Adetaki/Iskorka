import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, X, AlignLeft, Minus, Plus } from './ui/onyx-icons';
import { usePlayerStore } from '../store/usePlayerStore';
import { THEME_PRESETS, useThemeStore } from '../store/useThemeStore';
import { fetchTrackLyrics } from '../lib/tauri';
import { useT } from '../i18n';

interface LyricsTypewriterProps {
  onClose?: () => void;
}

interface SyncedLine {
  time: number;
  text: string;
}

function parseLrc(raw: string): SyncedLine[] | null {
  const lines = raw.split('\n');
  const parsed: SyncedLine[] = [];
  const re = /^\[(\d{2}):(\d{2})(?:\.(\d{2,3}))?\]\s*(.*)$/;

  for (const line of lines) {
    const m = line.trim().match(re);
    if (m) {
      const min = parseInt(m[1], 10);
      const sec = parseInt(m[2], 10);
      const msPart = m[3] ? m[3].padEnd(3, '0') : '0';
      const ms = parseInt(msPart, 10);
      parsed.push({
        time: min * 60 + sec + ms / 1000,
        text: m[4],
      });
    }
  }

  return parsed.length >= 3 ? parsed : null;
}

function isSectionHeader(line: string): boolean {
  const t = line.trim();
  return t.startsWith('[') && t.endsWith(']') && t.length <= 48;
}

export const LyricsTypewriter: React.FC<LyricsTypewriterProps> = ({ onClose }) => {
  const t = useT();
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const storeTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const seek = usePlayerStore((s) => s.seek);

  const activeTheme = useThemeStore((s) => s.activeTheme);
  const customPalette = useThemeStore((s) => s.customPalette);

  const palette =
    activeTheme === 'custom'
      ? customPalette
      : THEME_PRESETS.find((t) => t.id === activeTheme)?.palette ?? THEME_PRESETS[0].palette;

  const lyricsColor = palette.lyricsAccent || palette.accentSecondary;

  const [rawLyrics, setRawLyrics] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isUserReading, setIsUserReading] = useState<boolean>(false);
  const [smoothTime, setSmoothTime] = useState<number>(0);
  const [timeOffset, setTimeOffset] = useState<number>(0);

  const cursorRef = useRef<HTMLSpanElement | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const syncRef = useRef<{ audioTime: number; perfNow: number }>({
    audioTime: 0,
    perfNow: performance.now(),
  });

  useEffect(() => {
    syncRef.current = {
      audioTime: 0,
      perfNow: performance.now(),
    };
    setSmoothTime(0);
  }, [currentTrack?.id]);

  useEffect(() => {
    syncRef.current = {
      audioTime: storeTime,
      perfNow: performance.now(),
    };
    setSmoothTime(storeTime);
  }, [storeTime]);

  useEffect(() => {
    if (!isPlaying || isUserReading || !rawLyrics) return;

    let rafId = 0;
    const tick = () => {
      const elapsed = (performance.now() - syncRef.current.perfNow) / 1000;
      const estimated = syncRef.current.audioTime + Math.min(elapsed, 0.35);
      setSmoothTime(estimated);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, isUserReading, rawLyrics]);

  useEffect(() => {
    if (!currentTrack) {
      setRawLyrics('');
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setRawLyrics('');
    setIsUserReading(false);
    setTimeOffset(0);

    const trackDur = duration > 0 ? duration : currentTrack.duration;

    fetchTrackLyrics(currentTrack.id, currentTrack.artist, currentTrack.title, trackDur)
      .then((text) => {
        if (!cancelled) {
          setRawLyrics(text);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(typeof err === 'string' ? err : t('lyrics.notFound'));
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id]);

  const syncedLines = useMemo(() => (rawLyrics ? parseLrc(rawLyrics) : null), [rawLyrics]);
  const plainFullText = useMemo(() => {
    if (!rawLyrics) return '';
    return syncedLines ? syncedLines.map((l) => l.text).join('\n') : rawLyrics;
  }, [rawLyrics, syncedLines]);

  const handleUserInteraction = () => {
    if (!rawLyrics) return;
    setIsUserReading(true);

    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
    }

    idleTimerRef.current = window.setTimeout(() => {
      setIsUserReading(false);
    }, 2500);
  };

  useEffect(() => {
    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
    };
  }, []);

  const { lines, lineTimes, activeLineIndex, progressRatio, isFinished } = useMemo(() => {
    if (!rawLyrics) {
      return {
        lines: [] as string[],
        lineTimes: [] as (number | null)[],
        activeLineIndex: -1,
        progressRatio: 0,
        isFinished: true,
      };
    }

    if (isUserReading) {
      const all = plainFullText.split('\n');
      const times = syncedLines ? syncedLines.map((l) => l.time) : all.map(() => null);
      return {
        lines: all,
        lineTimes: times,
        activeLineIndex: -1,
        progressRatio: 1,
        isFinished: true,
      };
    }

    const adjustedTime = Math.max(0, smoothTime + timeOffset);

    if (syncedLines) {
      let activeIdx = -1;
      for (let i = 0; i < syncedLines.length; i++) {
        if (adjustedTime >= syncedLines[i].time) {
          activeIdx = i;
        } else {
          break;
        }
      }

      if (activeIdx === -1) {
        return {
          lines: [],
          lineTimes: [],
          activeLineIndex: -1,
          progressRatio: 0,
          isFinished: false,
        };
      }

      const resultLines = syncedLines.slice(0, activeIdx).map((l) => l.text);
      const resultTimes = syncedLines.slice(0, activeIdx + 1).map((l) => l.time);

      const currentLine = syncedLines[activeIdx];
      const nextTime =
        activeIdx + 1 < syncedLines.length
          ? syncedLines[activeIdx + 1].time
          : currentLine.time + 3.5;

      const rawGap = Math.max(0.35, (nextTime - currentLine.time) * 0.85);
      const naturalMaxWindow = Math.max(1.0, currentLine.text.length * 0.065);
      const lineWindow = Math.min(rawGap, naturalMaxWindow);

      const lineProgress = Math.min(1, Math.max(0, (adjustedTime - currentLine.time) / lineWindow));
      const typedChars = Math.floor(currentLine.text.length * lineProgress);
      resultLines.push(currentLine.text.slice(0, typedChars));

      const isLastDone =
        activeIdx === syncedLines.length - 1 && typedChars >= currentLine.text.length;

      return {
        lines: resultLines,
        lineTimes: resultTimes,
        activeLineIndex: resultLines.length - 1,
        progressRatio: (activeIdx + lineProgress) / syncedLines.length,
        isFinished: isLastDone,
      };
    }

    if (!duration || duration <= 0) {
      const all = plainFullText.split('\n');
      return {
        lines: all,
        lineTimes: all.map(() => null),
        activeLineIndex: -1,
        progressRatio: 1,
        isFinished: true,
      };
    }

    const readableChars = plainFullText.replace(/\[[^\]]+\]/g, '').trim().length;
    const startOffset = Math.min(duration * 0.14, 10.0);
    const maxTrackWindow = Math.max(1, duration * 0.92 - startOffset);

    const naturalDuration = Math.max(20, readableChars / 6.0);
    const effectiveWindow = Math.min(maxTrackWindow, naturalDuration);

    const ratio = Math.min(1, Math.max(0, (adjustedTime - startOffset) / effectiveWindow));
    const charCount = Math.floor(plainFullText.length * ratio);
    const sliced = plainFullText.slice(0, charCount);
    const splitLines = sliced.split('\n');

    return {
      lines: splitLines,
      lineTimes: splitLines.map(() => null),
      activeLineIndex: splitLines.length - 1,
      progressRatio: ratio,
      isFinished: charCount >= plainFullText.length,
    };
  }, [rawLyrics, syncedLines, plainFullText, smoothTime, timeOffset, duration, isUserReading]);

  useEffect(() => {
    if (!isUserReading && isPlaying && cursorRef.current) {
      cursorRef.current.scrollIntoView({ behavior: 'auto', block: 'center' });
    }
  }, [lines.length, lines[lines.length - 1]?.length, isPlaying, isUserReading]);

  if (!currentTrack) return null;

  return (
    <div
      style={{ backgroundColor: palette.surface }}
      className="relative flex flex-col h-full rounded-2xl border border-white/[0.08] overflow-hidden shadow-2xl"
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 25%, ${lyricsColor}29 0%, transparent 72%)`,
        }}
      />

      <div className="relative z-10 flex items-center justify-between px-4 py-3 border-b border-white/[0.07] gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles style={{ color: lyricsColor }} className="w-3.5 h-3.5 shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider text-zinc-100 truncate">
            {t('lyrics.title')}
          </span>
          <span
            style={
              isUserReading
                ? undefined
                : {
                    backgroundColor: `${lyricsColor}28`,
                    color: lyricsColor,
                    borderColor: `${lyricsColor}55`,
                  }
            }
            className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border shrink-0 ${
              isUserReading ? 'bg-white/[0.06] text-zinc-200 border-white/15' : ''
            }`}
          >
            {isUserReading ? t('lyrics.overview') : syncedLines ? 'Live Sync' : t('lyrics.stream')}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {rawLyrics && !isUserReading && (
            <div className="flex items-center bg-white/[0.04] rounded-xl border border-white/[0.08] mr-1 px-0.5">
              <button
                onClick={() => setTimeOffset((o) => Number((o - 1).toFixed(1)))}
                className="p-1 text-zinc-400 hover:text-white transition"
                title={t('lyrics.speedHint')}
              >
                <Minus className="w-3 h-3" />
              </button>
              <button
                onClick={() => setTimeOffset(0)}
                style={{ color: timeOffset !== 0 ? lyricsColor : undefined }}
                className="px-1.5 text-[10px] font-mono text-zinc-200 hover:opacity-80 transition"
                title={t('lyrics.resetOffset')}
              >
                {timeOffset === 0 ? '0s' : `${timeOffset > 0 ? '+' : ''}${timeOffset}s`}
              </button>
              <button
                onClick={() => setTimeOffset((o) => Number((o + 1).toFixed(1)))}
                className="p-1 text-zinc-400 hover:text-white transition"
                title={t('lyrics.lagHint')}
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          )}

          {rawLyrics && (
            <button
              onClick={() => setIsUserReading((v) => !v)}
              className="p-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-zinc-400 hover:text-white transition"
              title={isUserReading ? t('lyrics.backToType') : t('lyrics.showAll')}
            >
              <AlignLeft className="w-3.5 h-3.5" />
            </button>
          )}
          {onClose && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-zinc-400 hover:text-white transition"
              title={t('common.close')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {rawLyrics && !isUserReading && (
        <div className="relative z-10 h-[2px] w-full bg-white/[0.06]">
          <div
            style={{
              width: `${Math.round(progressRatio * 100)}%`,
              background: `linear-gradient(90deg, ${palette.accent}, ${lyricsColor})`,
              boxShadow: `0 0 10px ${lyricsColor}bf`,
            }}
            className="h-full transition-[width] duration-75"
          />
        </div>
      )}

      <div
        onWheel={handleUserInteraction}
        onTouchMove={handleUserInteraction}
        onMouseDown={handleUserInteraction}
        className="relative z-10 flex-1 min-h-0 overflow-y-auto px-5 py-5 space-y-1.5 select-text"
      >
        {loading && (
          <div className="h-full flex flex-col items-center justify-center gap-2.5 text-zinc-400">
            <div
              style={{
                borderColor: `${lyricsColor}4d`,
                borderTopColor: lyricsColor,
              }}
              className="w-5 h-5 rounded-full border-2 animate-spin"
            />
            <span className="text-xs tracking-wide">{t('lyrics.searching')}</span>
          </div>
        )}

        {error && (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <p className="text-sm text-zinc-400 font-medium">{error}</p>
            <p className="text-xs text-zinc-600 mt-1">
              {currentTrack.artist} — {currentTrack.title}
            </p>
          </div>
        )}

        {!loading && !error && rawLyrics && (
          <div className="pb-16">
            {lines.map((line, idx) => {
              const isActive = !isUserReading && idx === activeLineIndex;
              const trimmed = line.trim();
              const targetTime = lineTimes[idx];

              if (!trimmed) {
                return <div key={idx} className="h-3" />;
              }

              if (isSectionHeader(trimmed)) {
                return (
                  <div key={idx} className="pt-3.5 pb-1">
                    <span
                      style={{
                        backgroundColor: `${lyricsColor}22`,
                        color: lyricsColor,
                        borderColor: `${lyricsColor}45`,
                        boxShadow: `0 0 12px ${lyricsColor}2e`,
                      }}
                      className="inline-block text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full border"
                    >
                      {trimmed.slice(1, -1)}
                    </span>
                  </div>
                );
              }

              const splitPoint = Math.max(0, line.length - 3);
              const settledPart = isActive ? line.slice(0, splitPoint) : line;
              const freshInkPart = isActive ? line.slice(splitPoint) : '';

              return (
                <p
                  key={idx}
                  onClick={() => {
                    if (typeof targetTime === 'number') {
                      seek(Math.max(0, targetTime - timeOffset));
                      setIsUserReading(false);
                    }
                  }}
                  style={
                    isActive
                      ? { filter: `drop-shadow(0 0 12px ${lyricsColor}88)` }
                      : undefined
                  }
                  className={`leading-relaxed transition-all duration-200 ${
                    typeof targetTime === 'number' ? 'cursor-pointer hover:text-white' : ''
                  } ${
                    isActive
                      ? 'text-[15px] font-semibold text-white'
                      : isUserReading
                      ? 'text-[13.5px] text-zinc-200'
                      : 'text-[13.5px] text-zinc-400/75'
                  }`}
                >
                  <span>{settledPart}</span>
                  {isActive && freshInkPart && (
                    <span
                      style={{
                        color: lyricsColor,
                        filter: `drop-shadow(0 0 8px ${lyricsColor}e6)`,
                      }}
                    >
                      {freshInkPart}
                    </span>
                  )}
                  {isActive && !isFinished && (
                    <span
                      ref={cursorRef}
                      style={{
                        background: `linear-gradient(to bottom, #ffffff, ${lyricsColor})`,
                        boxShadow: `0 0 10px ${lyricsColor}`,
                      }}
                      className="inline-block w-[3px] h-4 ml-1 align-middle rounded-full animate-pulse"
                    />
                  )}
                </p>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};