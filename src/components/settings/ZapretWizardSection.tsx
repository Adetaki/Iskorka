import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import {
  ShieldCheck,
  FolderOpen,
  Download,
  Check,
  AlertCircle,
  Loader2,
  Play,
  RotateCcw,
  RefreshCw,
} from 'lucide-react';
import { resetOnboardingState } from '../onboarding/ZapretOnboardingModal';
import {
  getSavedZapretConfig,
  saveZapretConfig,
  startSavedZapretStrategyApi,
} from '../../lib/zapretStorage';

const ZAPRET_PATH_STORAGE_KEY = 'iskorka_zapret_dir_v1';
const ZAPRET_DONE_STORAGE_KEY = 'iskorka_zapret_setup_done_v1';

export interface ZapretSetupResult {
  zapret_dir: string;
  list_path: string | null;
  strategies: string[];
  active_strategy: string | null;
  soundcloud_reachable: boolean;
  message: string;
}

interface ZapretWizardSectionProps {
  compact?: boolean;
  onComplete?: () => void;
}

export function ZapretWizardSection({ compact = false, onComplete }: ZapretWizardSectionProps) {
  const [zapretDir, setZapretDir] = useState<string>(() => {
    const saved = getSavedZapretConfig().zapretDir;
    if (saved) return saved;
    try {
      return localStorage.getItem(ZAPRET_PATH_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [savedStrategy, setSavedStrategy] = useState<string>(
    () => getSavedZapretConfig().strategyName
  );
  const [step, setStep] = useState<'prompt' | 'confirm_list' | 'tuning'>('prompt');
  const [busy, setBusy] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [lastResult, setLastResult] = useState<ZapretSetupResult | null>(null);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (step !== 'tuning') {
      setElapsedSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step]);

  const saveDir = (dir: string) => {
    setZapretDir(dir);
    saveZapretConfig(dir);
    try {
      localStorage.setItem(ZAPRET_PATH_STORAGE_KEY, dir);
      localStorage.setItem(ZAPRET_DONE_STORAGE_KEY, '1');
    } catch {
      // игнорируем ошибки хранилища
    }
  };

  const handleYesExisting = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: 'Выбери папку с Zapret',
      });
      if (!selected || typeof selected !== 'string') {
        return;
      }

      const check = await invoke<{
        is_valid: boolean;
        resolved_dir: string;
        has_list_general: boolean;
        strategies_count: number;
        message: string;
      }>('validate_zapret_dir', { path: selected });

      if (!check.is_valid) {
        setStatus({ type: 'err', text: check.message });
        return;
      }

      saveDir(check.resolved_dir);
      setStep('confirm_list');
      setStatus({
        type: 'ok',
        text: `${check.message}. Модифицировать list-general.txt?`,
      });
    } catch (e: any) {
      setStatus({ type: 'err', text: String(e) });
    } finally {
      setBusy(false);
    }
  };

  const handleNoDownload = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const downloadedDir = await invoke<string>('download_and_extract_zapret');
      saveDir(downloadedDir);
      setStep('confirm_list');
      setStatus({
        type: 'ok',
        text: `Zapret скачан и распакован в ${downloadedDir}. Модифицировать list-general.txt?`,
      });
    } catch (e: any) {
      setStatus({
        type: 'err',
        text: `Не удалось скачать/распаковать Zapret: ${String(e)}`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleQuickStartStrategy = async () => {
    if (!zapretDir) return;
    setBusy(true);
    setStatus(null);
    try {
      const res = await startSavedZapretStrategyApi(zapretDir, savedStrategy);
      if (res.active_strategy) {
        saveZapretConfig(res.zapret_dir || zapretDir, res.active_strategy);
        setSavedStrategy(res.active_strategy);
      }
      setStatus({
        type: res.soundcloud_reachable ? 'ok' : 'err',
        text: res.message,
      });
    } catch (e: any) {
      setStatus({ type: 'err', text: String(e) });
    } finally {
      setBusy(false);
    }
  };

  const handleRunAutoTune = async (modifyList: boolean, forceCycle = false) => {
    if (!zapretDir) return;
    setBusy(true);
    setStep('tuning');
    setStatus({
      type: 'ok',
      text: modifyList
        ? 'Обновляем list-general.txt и перебираем .bat стратегии...'
        : 'Перебираем .bat стратегии Zapret...',
    });

    try {
      const res = await invoke<ZapretSetupResult>('setup_zapret_for_soundcloud', {
        zapretDir,
        modifyList,
        forceCycle,
      });
      setLastResult(res);
      if (res.active_strategy) {
        saveZapretConfig(res.zapret_dir || zapretDir, res.active_strategy);
        setSavedStrategy(res.active_strategy);
      }
      setStatus({
        type: res.soundcloud_reachable ? 'ok' : 'err',
        text: res.message,
      });
      setStep('prompt');
      if (res.soundcloud_reachable && onComplete) {
        onComplete();
      }
    } catch (e: any) {
      setStatus({ type: 'err', text: String(e) });
      setStep('confirm_list');
    } finally {
      setBusy(false);
    }
  };

  const handleResetOnboarding = () => {
    resetOnboardingState();
    setStatus({
      type: 'ok',
      text: 'Состояние онбординга сброшено — окно приветствия появится при следующем запуске.',
    });
  };

  const displayedStrategy = lastResult?.active_strategy || savedStrategy;

  return (
    <div className="space-y-3.5">
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-violet-500/15 border border-violet-400/30 flex items-center justify-center text-violet-300 shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white truncate">
                Zapret и автоподбор стратегии
              </div>
              <div className="text-xs text-zinc-500 truncate">
                {zapretDir
                  ? `Папка Zapret: ${zapretDir}`
                  : 'Проверка наличия Zapret, правка list-general.txt и подбор стратегии'}
              </div>
            </div>
          </div>

          <button
            onClick={handleResetOnboarding}
            disabled={busy}
            className="px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/[0.08] disabled:opacity-50 border border-white/10 text-[11px] font-medium text-zinc-300 flex items-center gap-1.5 transition shrink-0"
            title="Сбросить сохранённый выбор онбординга"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Сбросить онбординг</span>
          </button>
        </div>
      )}

      {step === 'prompt' && (
        <div className="p-4 rounded-2xl bg-[#0b0912] border border-white/[0.08] space-y-3">
          <div className="text-xs font-bold text-white">Есть ли у вас Zapret?</div>
          <p className="text-[11px] text-zinc-400">
            Если нажать «Нет», iskorka скачает и распакует Zapret, затем спросит о модификации{' '}
            <span className="font-mono text-zinc-200">list-general.txt</span> и автоматически
            переберёт стратегии, пока не откроются домены из списка.
          </p>

          {displayedStrategy && (
            <div className="text-[11px] text-violet-200 bg-violet-500/10 border border-violet-400/25 rounded-xl px-3 py-1.5">
              Сохранённая стратегия: <span className="font-semibold">{displayedStrategy}</span>
            </div>
          )}

          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={handleYesExisting}
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-xs font-bold text-white flex items-center gap-1.5 transition"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FolderOpen className="w-3.5 h-3.5" />
              )}
              <span>Да</span>
            </button>

            <button
              onClick={handleNoDownload}
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-50 border border-white/10 text-xs font-bold text-zinc-100 flex items-center gap-1.5 transition"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5 text-violet-300" />
              )}
              <span>Нет</span>
            </button>

            {zapretDir && (
              <>
                <button
                  onClick={handleQuickStartStrategy}
                  disabled={busy}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-50 border border-emerald-400/35 text-xs font-bold text-emerald-200 flex items-center gap-1.5 transition"
                >
                  {busy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  <span>Запустить стратегию</span>
                </button>

                <button
                  onClick={() => handleRunAutoTune(true, true)}
                  disabled={busy}
                  className="px-3.5 py-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] disabled:opacity-50 border border-white/10 text-xs font-semibold text-violet-200 flex items-center gap-1.5 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Подобрать стратегию</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {step === 'confirm_list' && (
        <div className="p-4 rounded-2xl bg-[#0b0912] border border-violet-400/35 space-y-3">
          <div className="text-xs font-bold text-white">
            Модифицировать <span className="font-mono">list-general.txt</span> под SoundCloud?
          </div>
          <p className="text-[11px] text-zinc-400">
            Добавим домены SoundCloud (<span className="font-mono">soundcloud.cloud</span>,{' '}
            <span className="font-mono">sndcdn.com</span> и др.) в{' '}
            <span className="font-mono">list-general.txt</span> с созданием бэкапа, затем запустим
            подбор стратегии до доступности доменов из списка.
          </p>

          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={() => handleRunAutoTune(true, true)}
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-xs font-bold text-white flex items-center gap-1.5 transition"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Да, изменить и подобрать</span>
            </button>

            <button
              onClick={() => handleRunAutoTune(false, true)}
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-50 border border-white/10 text-xs font-semibold text-zinc-200 transition"
            >
              Не менять список
            </button>

            <button
              onClick={() => setStep('prompt')}
              disabled={busy}
              className="px-3 py-2 rounded-xl text-xs text-zinc-400 hover:text-white transition"
            >
              Назад
            </button>
          </div>
        </div>
      )}

      {step === 'tuning' && (
        <div className="p-4 rounded-2xl bg-[#0b0912] border border-violet-400/35 flex items-center justify-between gap-3 text-xs text-violet-200">
          <div className="flex items-center gap-3">
            <Loader2 className="w-4 h-4 animate-spin text-violet-400 shrink-0" />
            <span>Перебираем .bat стратегии Zapret и проверяем домены из списка...</span>
          </div>
          <span className="font-mono text-[11px] text-violet-300/80 shrink-0">{elapsedSec}с</span>
        </div>
      )}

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
