import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { HardDrive, Trash2, Check, AlertCircle, Loader2 } from 'lucide-react';

const CACHE_LIMIT_OPTIONS = [
  { label: '100 МБ', mb: 100 },
  { label: '250 МБ', mb: 250 },
  { label: '500 МБ', mb: 500 },
  { label: '1 ГБ', mb: 1024 },
  { label: '2 ГБ', mb: 2048 },
  { label: '5 ГБ', mb: 5120 },
  { label: 'Безлимит', mb: 0 },
];

const CACHE_LIMIT_STORAGE_KEY = 'iskorka_cache_limit_mb_v1';

export function CacheSettingsSection() {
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
  const [clearing, setClearing] = useState(false);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    invoke<number>('get_cache_size_mb')
      .then((mb) => setCacheSizeMb(mb))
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
  }, []);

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
    } catch {
      // даже если команда бэкенда ещё не добавлена, лимит сохранён локально
    }

    setStatus({
      type: 'ok',
      text:
        mb === 0
          ? 'Установлен безлимитный размер кэша'
          : `Лимит размера кэша: ${mb} МБ`,
    });
  };

  const handleResetCache = async () => {
    setClearing(true);
    setStatus(null);
    try {
      await invoke('clear_app_cache');
      const updatedSize = await invoke<number>('get_cache_size_mb').catch(() => 0);
      setCacheSizeMb(updatedSize);
      setStatus({ type: 'ok', text: 'Кеш сброшен' });
    } catch (e: any) {
      setStatus({
        type: 'err',
        text: `Не удалось сбросить кеш: ${String(e)}`,
      });
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-violet-500/15 border border-violet-400/30 flex items-center justify-center text-violet-300 shrink-0">
            <HardDrive className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white truncate">Кэш и хранилище</div>
            <div className="text-xs text-zinc-500 truncate">
              {cacheSizeMb !== null
                ? `Занято: ${cacheSizeMb.toFixed(1)} МБ • Лимит: ${
                    cacheLimitMb === 0 ? 'Безлимит' : `${cacheLimitMb} МБ`
                  }`
                : `Лимит размера кэша: ${
                    cacheLimitMb === 0 ? 'Безлимит' : `${cacheLimitMb} МБ`
                  }`}
            </div>
          </div>
        </div>

        <button
          onClick={handleResetCache}
          disabled={clearing}
          className="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-xs font-semibold text-rose-200 flex items-center gap-1.5 transition shrink-0 disabled:opacity-50"
        >
          {clearing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Trash2 className="w-3.5 h-3.5" />
          )}
          <span>Сбросить кеш</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {CACHE_LIMIT_OPTIONS.map((opt) => {
          const active = cacheLimitMb === opt.mb;
          return (
            <button
              key={opt.label}
              onClick={() => handleSelectLimit(opt.mb)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition ${
                active
                  ? 'bg-violet-500/20 border-violet-400/45 text-violet-200'
                  : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white'
              }`}
            >
              {opt.label}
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