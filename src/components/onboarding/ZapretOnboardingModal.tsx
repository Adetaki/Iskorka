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
  X,
} from 'lucide-react';
import type { ZapretSetupResult } from '../settings/ZapretWizardSection';

export const ONBOARDING_STATE_KEY = 'iskorka_onboarding_state_v1';
const LEGACY_DISMISSED_KEY = 'iskorka_zapret_onboarding_dismissed_v1';
const ONBOARDING_RESET_EVENT = 'iskorka:onboarding-reset';

export type OnboardingChoice = 'has_zapret' | 'download_zapret' | 'later';

export interface SavedOnboardingState {
  completed: boolean;
  choice: OnboardingChoice | null;
  zapretDir: string | null;
  modifiedList: boolean | null;
  activeStrategy: string | null;
}

const EMPTY_ONBOARDING_STATE: SavedOnboardingState = {
  completed: false,
  choice: null,
  zapretDir: null,
  modifiedList: null,
  activeStrategy: null,
};

export function loadOnboardingState(): SavedOnboardingState {
  try {
    const raw = localStorage.getItem(ONBOARDING_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedOnboardingState>;
      return {
        completed: Boolean(parsed.completed),
        choice: parsed.choice ?? null,
        zapretDir: parsed.zapretDir ?? null,
        modifiedList: parsed.modifiedList ?? null,
        activeStrategy: parsed.activeStrategy ?? null,
      };
    }

    if (localStorage.getItem(LEGACY_DISMISSED_KEY) === '1') {
      return {
        completed: true,
        choice: 'later',
        zapretDir: null,
        modifiedList: null,
        activeStrategy: null,
      };
    }
  } catch {
    // игнорируем ошибки чтения хранилища
  }

  return { ...EMPTY_ONBOARDING_STATE };
}

export function saveOnboardingState(state: SavedOnboardingState) {
  try {
    localStorage.setItem(ONBOARDING_STATE_KEY, JSON.stringify(state));
    if (state.completed) {
      localStorage.setItem(LEGACY_DISMISSED_KEY, '1');
    }
  } catch {
    // игнорируем ошибки записи хранилища
  }
}

export function resetOnboardingState() {
  try {
    localStorage.removeItem(ONBOARDING_STATE_KEY);
    localStorage.removeItem(LEGACY_DISMISSED_KEY);
  } catch {
    // игнорируем ошибки очистки хранилища
  }
  window.dispatchEvent(new Event(ONBOARDING_RESET_EVENT));
}

export function ZapretOnboardingModal() {
  const [savedState, setSavedState] = useState<SavedOnboardingState>(() => loadOnboardingState());
  const [step, setStep] = useState<'prompt' | 'confirm_list' | 'tuning'>('prompt');
  const [selectedChoice, setSelectedChoice] = useState<'has_zapret' | 'download_zapret' | null>(
    null
  );
  const [zapretDir, setZapretDir] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const handleReset = () => {
      setSavedState({ ...EMPTY_ONBOARDING_STATE });
      setStep('prompt');
      setSelectedChoice(null);
      setZapretDir('');
      setBusy(false);
      setStatus(null);
    };
    window.addEventListener(ONBOARDING_RESET_EVENT, handleReset);
    return () => window.removeEventListener(ONBOARDING_RESET_EVENT, handleReset);
  }, []);

  if (savedState.completed) return null;

  const finishWithState = (next: SavedOnboardingState) => {
    saveOnboardingState(next);
    setSavedState(next);
  };

  const handleSkipLater = () => {
    finishWithState({
      completed: true,
      choice: 'later',
      zapretDir: zapretDir || null,
      modifiedList: null,
      activeStrategy: null,
    });
  };

  const handleHasZapret = async () => {
    setBusy(true);
    setStatus(null);
    setSelectedChoice('has_zapret');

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

      setZapretDir(check.resolved_dir);
      try {
        localStorage.setItem('iskorka_zapret_dir_v1', check.resolved_dir);
        localStorage.setItem('iskorka_zapret_setup_done_v1', '1');
      } catch {
        // игнорируем ошибки хранилища
      }

      setStep('confirm_list');
      setStatus({
        type: 'ok',
        text: `${check.message}. Модифицировать list-general.txt под SoundCloud?`,
      });
    } catch (e: any) {
      setStatus({ type: 'err', text: String(e) });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadZapret = async () => {
    setBusy(true);
    setStatus(null);
    setSelectedChoice('download_zapret');

    try {
      const downloadedDir = await invoke<string>('download_and_extract_zapret');
      setZapretDir(downloadedDir);
      try {
        localStorage.setItem('iskorka_zapret_dir_v1', downloadedDir);
        localStorage.setItem('iskorka_zapret_setup_done_v1', '1');
      } catch {
        // игнорируем ошибки хранилища
      }

      setStep('confirm_list');
      setStatus({
        type: 'ok',
        text: `Zapret скачан и распакован в ${downloadedDir}. Модифицировать list-general.txt?`,
      });
    } catch (e: any) {
      setStatus({ type: 'err', text: `Ошибка загрузки Zapret: ${String(e)}` });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmListAndTune = async (modifyList: boolean) => {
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
        forceCycle: true,
      });

      finishWithState({
        completed: true,
        choice: selectedChoice ?? 'has_zapret',
        zapretDir,
        modifiedList: modifyList,
        activeStrategy: res.active_strategy,
      });
    } catch (e: any) {
      setStatus({ type: 'err', text: String(e) });
      setStep('confirm_list');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-[#110e1b] border border-white/15 p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-violet-500/20 border border-violet-400/35 flex items-center justify-center text-violet-300 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Добро пожаловать в iskorka</h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Выбор сохранится — при следующих запусках спрашивать не будем
              </p>
            </div>
          </div>

          <button
            onClick={handleSkipLater}
            className="p-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] text-zinc-400 hover:text-white transition"
            title="Настроить позже"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 'prompt' && (
          <div className="p-4 rounded-2xl bg-[#0b0912] border border-white/[0.08] space-y-3">
            <div className="text-xs font-bold text-white">Есть ли у вас Zapret?</div>
            <p className="text-[11px] text-zinc-400">
              «Нет» — скачаем и распакуем Zapret; «Да» — выберешь папку. После этого спросим про{' '}
              <span className="font-mono text-zinc-200">list-general.txt</span> и переберём
              стратегии под домены из списка.
            </p>

            <div className="flex flex-wrap gap-2.5">
              <button
                onClick={handleHasZapret}
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-xs font-bold text-white flex items-center gap-1.5 transition"
              >
                {busy && selectedChoice === 'has_zapret' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FolderOpen className="w-3.5 h-3.5" />
                )}
                <span>Да</span>
              </button>

              <button
                onClick={handleDownloadZapret}
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-50 border border-white/10 text-xs font-bold text-zinc-100 flex items-center gap-1.5 transition"
              >
                {busy && selectedChoice === 'download_zapret' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5 text-violet-300" />
                )}
                <span>Нет</span>
              </button>
            </div>
          </div>
        )}

        {step === 'confirm_list' && (
          <div className="p-4 rounded-2xl bg-[#0b0912] border border-violet-400/35 space-y-3">
            <div className="text-xs font-bold text-white">
              Модифицировать <span className="font-mono">list-general.txt</span>?
            </div>
            <p className="text-[11px] text-zinc-400">
              Добавим домены SoundCloud (<span className="font-mono">soundcloud.cloud</span>,{' '}
              <span className="font-mono">sndcdn.com</span> и др.) в{' '}
              <span className="font-mono">list-general.txt</span> и запустим автоподбор
              стратегии до доступности доменов из списка.
            </p>

            <div className="flex flex-wrap gap-2.5">
              <button
                onClick={() => handleConfirmListAndTune(true)}
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-xs font-bold text-white flex items-center gap-1.5 transition"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Да, изменить и подобрать</span>
              </button>

              <button
                onClick={() => handleConfirmListAndTune(false)}
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-50 border border-white/10 text-xs font-semibold text-zinc-200 transition"
              >
                Не менять список
              </button>
            </div>
          </div>
        )}

        {step === 'tuning' && (
          <div className="p-4 rounded-2xl bg-[#0b0912] border border-violet-400/35 flex items-center gap-3 text-xs text-violet-200">
            <Loader2 className="w-4 h-4 animate-spin text-violet-400 shrink-0" />
            <span>Перебираем .bat стратегии Zapret, пока не откроются домены из списка...</span>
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

        <div className="flex justify-end">
          <button
            onClick={handleSkipLater}
            className="px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-medium text-zinc-300 transition"
          >
            Настрою позже
          </button>
        </div>
      </div>
    </div>
  );
}