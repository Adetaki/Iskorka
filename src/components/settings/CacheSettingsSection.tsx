import { useCallback, useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import {
  HardDrive,
  Trash2,
  Check,
  AlertCircle,
  Loader2,
  Waves,
  FileText,
  Download,
  RefreshCw,
  Boxes,
} from '../ui/onyx-icons';
import { getCacheBreakdown, clearStreamCache, clearLyricsCache } from '../../lib/tauri';
import type { CacheBreakdown } from '../../lib/tauri';
import { useT } from '../../i18n';
import type { TranslateFn } from '../../i18n';

const CACHE_LIMIT_OPTIONS: { mb: number; labelKey?: string }[] = [
  { mb: 100 },
  { mb: 250 },
  { mb: 500 },
  { mb: 1024 },
  { mb: 2048 },
  { mb: 5120 },
  { labelKey: 'cache.unlimited', mb: 0 },
];

const CACHE_LIMIT_STORAGE_KEY = 'iskorka_cache_limit_mb_v1';

function formatMb(mb: number, t?: TranslateFn): string {
  const mbUnit = t ? t('cache.mb') : 'MB';
  const gbUnit = t ? t('cache.gb') : 'GB';
  if (!Number.isFinite(mb) || mb <= 0) return `0 ${mbUnit}`;
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} ${gbUnit}`;
  if (mb >= 10) return `${mb.toFixed(0)} ${mbUnit}`;
  return `${mb.toFixed(2)} ${mbUnit}`;
}

export function CacheSettingsSection() {
  const t = useT();
  const [cacheLimitMb, setCacheLimitMb] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(CACHE_LIMIT_STORAGE_KEY);
      if (saved === null) return 1024;
      const parsed = Number(saved);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 1024;
    } catch {
      return 1024;
    }
  });
  const [cacheSizeMb, setCacheSizeMb] = useState<number | null>(null);
  const [breakdown, setBreakdown] = useState<CacheBreakdown | null>(null);
  const [clearing, setClearing] = useState(false);
  const [clearingPart, setClearingPart] = useState<'stream' | 'lyrics' | null>(null);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const refreshStats = useCallback(async () => {
    const [sizeRes, breakdownRes] = await Promise.allSettled([
      invoke<number>('get_cache_size_mb'),
      getCacheBreakdown(),
    ]);
    if (sizeRes.status === 'fulfilled' && typeof sizeRes.value === 'number') {
      setCacheSizeMb(sizeRes.value);
    }
    if (breakdownRes.status === 'fulfilled') {
      setBreakdown(breakdownRes.value);
    }
  }, []);

  useEffect(() => {
    void refreshStats()
      .catch(() => setCacheSizeMb(null));

    invoke<number>('get_cache_limit_mb')
      .then((savedMb) => {
        if (typeof savedMb === 'number' && Number.isFinite(savedMb) && savedMb >= 0) {
          setCacheLimitMb(savedMb);
          try {
            localStorage.setItem(CACHE_LIMIT_STORAGE_KEY, String(savedMb));
          } catch {
            // игнорируем ошибки хранилища
          }
        }
      })
      .catch(() => {});
  }, [refreshStats]);

  const handleSelectLimit = async (mb: number) => {
    setCacheLimitMb(mb);
    setStatus(null);
    try {
      localStorage.setItem(CACHE_LIMIT_STORAGE_KEY, String(mb));
    } catch {
      // игнорируем ошибки хранилища
    }

    try {
      const updatedSize = await invoke<number>('set_cache_limit_mb', { limitMb: mb });
      setCacheSizeMb(updatedSize);
      await refreshStats().catch(() => {});
    } catch {
      // даже если команда бэкенда ещё не добавлена, лимит сохранён локально
    }

    setStatus({
      type: 'ok',
      text:
        mb === 0
          ? t('cache.unlimitedSet')
          : t('cache.limitSet', { mb }),
    });
  };

  const handleResetCache = async () => {
    setClearing(true);
    setStatus(null);
    try {
      await invoke('clear_app_cache');
      setCacheSizeMb(0);
      await refreshStats().catch(() => {});
      setStatus({ type: 'ok', text: t('cache.resetDone') });
    } catch (e: any) {
      setStatus({
        type: 'err',
        text: t('cache.resetError', { error: String(e) }),
      });
    } finally {
      setClearing(false);
    }
  };

  const handleClearPart = async (part: 'stream' | 'lyrics') => {
    setClearingPart(part);
    setStatus(null);
    try {
      if (part === 'stream') {
        await clearStreamCache();
        setStatus({ type: 'ok', text: t('cache.streamCleared') });
      } else {
        await clearLyricsCache();
        setStatus({ type: 'ok', text: t('cache.lyricsCleared') });
      }
      await refreshStats().catch(() => {});
    } catch (e: any) {
      setStatus({
        type: 'err',
        text: t('cache.clearError', { error: String(e) }),
      });
    } finally {
      setClearingPart(null);
    }
  };

  const limitLabel = cacheLimitMb === 0 ? t('cache.unlimited') : formatMb(cacheLimitMb, t);
  const usedLabel = cacheSizeMb !== null ? formatMb(cacheSizeMb, t) : '—';

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-violet-500/15 border border-violet-400/30 flex items-center justify-center text-violet-300 shrink-0">
            <HardDrive className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white truncate">{t('cache.title')}</div>
            <div className="text-xs text-zinc-500 truncate">
              {t('cache.subtitle', { used: usedLabel, limit: limitLabel })}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void refreshStats()}
            title={t('common.check')}
            className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-zinc-300 hover:text-white transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetCache}
            disabled={clearing}
            className="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-xs font-semibold text-rose-200 flex items-center gap-1.5 transition shrink-0 disabled:opacity-50"
          >
            {clearing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            <span>{t('cache.reset')}</span>
          </button>
        </div>
      </div>

      {/* Разбивка кэша по категориям */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="rounded-xl bg-[#0b0912] border border-white/[0.08] p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-400">
              <Waves className="w-3.5 h-3.5 text-violet-300" />
              {t('cache.stream')}
            </span>
            <button
              type="button"
              onClick={() => void handleClearPart('stream')}
              disabled={clearingPart !== null || !breakdown?.stream_cache_files}
              title={t('cache.clearStream')}
              className="p-1 rounded-lg text-zinc-500 hover:text-rose-300 hover:bg-rose-500/10 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-zinc-500 transition"
            >
              {clearingPart === 'stream' ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Trash2 className="w-3 h-3" />
              )}
            </button>
          </div>
          <div className="text-base font-extrabold text-white">
            {breakdown ? formatMb(breakdown.stream_cache_mb, t) : '—'}
          </div>
          <div className="text-[10px] text-zinc-500">
            {breakdown ? `${breakdown.stream_cache_files} ${t('cache.streamFiles')}` : ''}
          </div>
        </div>

        <div className="rounded-xl bg-[#0b0912] border border-white/[0.08] p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-400">
              <FileText className="w-3.5 h-3.5 text-fuchsia-300" />
              {t('cache.lyrics')}
            </span>
            <button
              type="button"
              onClick={() => void handleClearPart('lyrics')}
              disabled={clearingPart !== null || !breakdown || breakdown.lyrics_cache_mb <= 0}
              title={t('cache.clearLyrics')}
              className="p-1 rounded-lg text-zinc-500 hover:text-rose-300 hover:bg-rose-500/10 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-zinc-500 transition"
            >
              {clearingPart === 'lyrics' ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Trash2 className="w-3 h-3" />
              )}
            </button>
          </div>
          <div className="text-base font-extrabold text-white">
            {breakdown ? formatMb(breakdown.lyrics_cache_mb, t) : '—'}
          </div>
          <div className="text-[10px] text-zinc-500">lyrics_cache</div>
        </div>

        <div className="rounded-xl bg-[#0b0912] border border-white/[0.08] p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-400">
              <Boxes className="w-3.5 h-3.5 text-sky-300" />
              {t('cache.other')}
            </span>
          </div>
          <div className="text-base font-extrabold text-white">
            {breakdown ? formatMb(breakdown.other_cache_mb, t) : '—'}
          </div>
          <div className="text-[10px] text-zinc-500">cache</div>
        </div>

        <div className="rounded-xl bg-[#0b0912] border border-white/[0.08] p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-400">
              <Download className="w-3.5 h-3.5 text-emerald-300" />
              {t('cache.downloads')}
            </span>
          </div>
          <div className="text-base font-extrabold text-white">
            {breakdown ? formatMb(breakdown.downloads_mb, t) : '—'}
          </div>
          <div className="text-[10px] text-zinc-500">downloads</div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {CACHE_LIMIT_OPTIONS.map((opt) => {
          const active = cacheLimitMb === opt.mb;
          const label = opt.labelKey ? t(opt.labelKey) : formatMb(opt.mb, t);
          return (
            <button
              key={opt.mb}
              onClick={() => handleSelectLimit(opt.mb)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition ${
                active
                  ? 'bg-violet-500/20 border-violet-400/45 text-violet-200'
                  : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {status && (
        <div
          className={`flex items-center gap-2 text-xs px-3 py-2 rounded-xl border ${
            status.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/25 text-rose-300'
          }`}
        >
          {status.type === 'ok' ? (
            <Check className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{status.text}</span>
        </div>
      )}
    </div>
  );
}
