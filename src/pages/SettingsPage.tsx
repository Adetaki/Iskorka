import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import twilightImg from '../assets/twilight-peek.jpg';
import { useLibraryStore } from '../store/useLibraryStore';
import { HistoryRetention, usePlayerStore } from '../store/usePlayerStore';
import { THEME_PRESETS, useThemeStore } from '../store/useThemeStore';
import { useUpdaterStore } from '../store/useUpdaterStore';
import {
  Sparkles,
  Globe,
  Check,
  AlertCircle,
  Loader2,
  Palette,
  RotateCcw,
  History,
  Trash2,
  HardDrive,
  Shield,
  RefreshCw,
  Download,
  Send,
  ExternalLink,
} from 'lucide-react';
import { CacheSettingsSection } from '../components/settings/CacheSettingsSection';
import { ZapretWizardSection } from '../components/settings/ZapretWizardSection';
import { CollapsibleSection } from '../components/settings/CollapsibleSection';

const TELEGRAM_CHANNEL_URL = 'https://t.me/iskorkaPl';

const PRESETS = [
  { label: 'Без прокси', value: '' },
  { label: 'SOCKS5 :1080', value: 'socks5h://127.0.0.1:1080' },
  { label: 'HTTP :2080', value: 'http://127.0.0.1:2080' },
  { label: 'HTTP :7890', value: 'http://127.0.0.1:7890' },
];

const HISTORY_RETENTION_OPTIONS: Array<{ value: HistoryRetention; label: string }> = [
  { value: '1d', label: '1 день' },
  { value: '7d', label: '7 дней' },
  { value: '30d', label: '30 дней' },
  { value: 'forever', label: 'Не удалять' },
];

export function SettingsPage() {
  const { twilightUnlocked, twilightVisible, setTwilightVisible } = useLibraryStore();
  const { history, historyRetention, setHistoryRetention, clearHistory } = usePlayerStore();
  const {
    activeTheme,
    customPalette,
    liquidGlass,
    selectPreset,
    enableCustomTheme,
    updateCustomColor,
    setLiquidGlass,
    resetThemes,
  } = useThemeStore();

  const {
    currentVersion,
    autoCheck,
    status: updateStatus,
    availableUpdate,
    progress: updateProgress,
    errorText: updateError,
    initVersion,
    setAutoCheck,
    checkForUpdates,
    installUpdate,
  } = useUpdaterStore();

  const [proxyUrl, setProxyUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    initVersion();
    invoke<string>('get_proxy_config')
      .then((val) => setProxyUrl(val || ''))
      .catch(() => { });
  }, []);

  const handleOpenTelegram = async () => {
    try {
      await invoke('open_external_url', { url: TELEGRAM_CHANNEL_URL });
    } catch {
      window.open(TELEGRAM_CHANNEL_URL, '_blank', 'noopener,noreferrer');
    }
  };

  const handleSaveProxy = async (overrideVal?: string) => {
    const target = overrideVal !== undefined ? overrideVal : proxyUrl;
    setSaving(true);
    setStatus(null);
    try {
      const saved = await invoke<string>('set_proxy_config', { proxyUrl: target });
      setProxyUrl(saved);
      setStatus({
        type: 'ok',
        text: saved ? `Прокси применён: ${saved}` : 'Прямое подключение (без прокси)',
      });
    } catch (e: any) {
      setStatus({
        type: 'err',
        text: String(e),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 w-full min-w-0">
      <div className="rounded-2xl bg-[#110e1b] border border-white/[0.08] p-5 sm:p-6 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-white">Настройки</h2>
            <p className="text-xs text-zinc-400 mt-1">
              Разделы можно сворачивать, чтобы не листать всё подряд
            </p>
          </div>
          <span className="px-3 py-1 rounded-full text-[11px] font-medium bg-violet-500/15 text-violet-200 border border-violet-400/25">
            iskorka v{currentVersion}
          </span>
        </div>

        {/* Обновления и сообщество */}
        <CollapsibleSection
          title="Обновления и сообщество"
          subtitle={`Текущая версия v${currentVersion} • GitHub Releases и Telegram-канал`}
          icon={<RefreshCw className="w-4 h-4" />}
          defaultOpen={true}
          rightSlot={
            <button
              type="button"
              onClick={handleOpenTelegram}
              className="px-3 py-1.5 rounded-full bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-[11px] font-semibold text-sky-200 flex items-center gap-1.5 transition"
              title="Открыть Telegram-канал Искорки"
            >
              <Send className="w-3 h-3" />
              <span>ТГК Искорки</span>
              <ExternalLink className="w-2.5 h-2.5 opacity-75" />
            </button>
          }
        >
          {/* Тоггл автопроверки */}
          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0b0912] border border-white/[0.08]">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white">Автоматически проверять обновления</div>
              <div className="text-[11px] text-zinc-500">
                Проверять наличие новых версий на GitHub при запуске плеера
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAutoCheck(!autoCheck)}
              className={`px-3.5 py-1.5 rounded-full text-[11px] font-semibold border transition shrink-0 ${autoCheck
                ? 'bg-violet-600 border-violet-400/50 text-white'
                : 'bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white'
                }`}
            >
              {autoCheck ? 'Включено' : 'Выключено'}
            </button>
          </div>

          {/* Ручная проверка и установка */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#0b0912] border border-white/[0.08]">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-white">Версия приложения</span>
                <span className="px-2 py-0.5 rounded-md bg-white/[0.05] text-[11px] text-zinc-300 font-mono">
                  v{currentVersion}
                </span>
              </div>

              {updateStatus === 'idle' && (
                <p className="text-[11px] text-zinc-500">
                  Нажми «Проверить обновления», чтобы свериться с GitHub Releases
                </p>
              )}

              {updateStatus === 'checking' && (
                <p className="text-[11px] text-violet-300 flex items-center gap-1.5">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Проверяем наличие обновлений...</span>
                </p>
              )}

              {updateStatus === 'latest' && (
                <p className="text-[11px] text-emerald-400 font-medium flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5" />
                  <span>Последняя версия</span>
                </p>
              )}

              {updateStatus === 'available' && availableUpdate && (
                <p className="text-[11px] text-violet-300 font-medium">
                  Доступна новая версия:{' '}
                  <span className="text-white font-bold">v{availableUpdate.version}</span>
                </p>
              )}

              {updateStatus === 'downloading' && (
                <div className="space-y-1.5 pt-0.5">
                  <p className="text-[11px] text-violet-300 flex items-center gap-1.5">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Скачиваем обновление... {updateProgress}%</span>
                  </p>
                  <div className="w-48 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-violet-500 transition-all duration-200"
                      style={{ width: `${updateProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {updateStatus === 'error' && updateError && (
                <p className="text-[11px] text-rose-400 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span className="break-all">{updateError}</span>
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {updateStatus === 'available' && availableUpdate && (
                <button
                  type="button"
                  onClick={installUpdate}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition flex items-center gap-1.5 shadow-lg shadow-emerald-600/20"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Скачать v{availableUpdate.version}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => checkForUpdates(false)}
                disabled={updateStatus === 'checking' || updateStatus === 'downloading'}
                className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-xs font-semibold text-white transition flex items-center gap-1.5"
              >
                {updateStatus === 'checking' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>Проверить обновления</span>
              </button>
            </div>
          </div>
        </CollapsibleSection>

        {/* Темы и жидкое стекло */}
        <CollapsibleSection
          title="Темы оформления и стиль"
          subtitle="Пресеты, своя палитра и режим жидкого стекла"
          icon={<Palette className="w-4 h-4" />}
          defaultOpen={true}
          rightSlot={
            <button
              type="button"
              onClick={resetThemes}
              className="px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[11px] font-medium text-zinc-300 flex items-center gap-1.5 transition"
              title="Сбросить тему на стандартную"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Сброс</span>
            </button>
          }
        >
          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#110e1b] border border-white/[0.08]">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white">Жидкое стекло</div>
              <div className="text-[11px] text-zinc-500">
                Полупрозрачные панели и размытие фона (можно выключить для максимальной резкости)
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLiquidGlass(!liquidGlass)}
              className={`px-3.5 py-1.5 rounded-full text-[11px] font-semibold border transition shrink-0 ${liquidGlass
                ? 'bg-violet-600 border-violet-400/50 text-white'
                : 'bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white'
                }`}
            >
              {liquidGlass ? 'Включено' : 'Выключено'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {THEME_PRESETS.map((preset) => {
              const selected = activeTheme === preset.id;
              return (
                <button
                  type="button"
                  key={preset.id}
                  onClick={() => selectPreset(preset.id)}
                  className={`text-left p-3.5 rounded-2xl border transition flex flex-col justify-between gap-2.5 min-w-0 ${selected
                    ? 'bg-violet-500/15 border-violet-400/50 shadow-[0_0_24px_rgba(var(--iskorka-accent-rgb),0.18)]'
                    : 'bg-[#0b0912] border-white/[0.08] hover:bg-white/[0.04]'
                    }`}
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span className="text-xs font-bold text-white truncate">{preset.name}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/20"
                        style={{ backgroundColor: preset.palette.bg }}
                      />
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/20"
                        style={{ backgroundColor: preset.palette.accent }}
                      />
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/20"
                        style={{ backgroundColor: preset.palette.accentSecondary }}
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-snug line-clamp-2">
                    {preset.tagline}
                  </p>
                </button>
              );
            })}
          </div>

          <div
            className={`p-4 rounded-2xl border transition space-y-3.5 ${activeTheme === 'custom'
              ? 'bg-violet-500/10 border-violet-400/50'
              : 'bg-[#0b0912] border-white/[0.08]'
              }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">Своя тема</div>
                <div className="text-[11px] text-zinc-500">
                  Настрой цвета под себя — изменения применяются сразу и сохраняются локально
                </div>
              </div>
              <button
                type="button"
                onClick={enableCustomTheme}
                className={`px-3.5 py-1.5 rounded-full text-[11px] font-semibold border transition shrink-0 ${activeTheme === 'custom'
                  ? 'bg-violet-600 border-violet-400/50 text-white'
                  : 'bg-white/[0.04] border-white/10 text-zinc-300 hover:text-white'
                  }`}
              >
                {activeTheme === 'custom' ? 'Активна' : 'Включить свою'}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-1">
              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#110e1b] border border-white/[0.08] text-xs text-zinc-300 cursor-pointer min-w-0">
                <span className="truncate">Фон</span>
                <input
                  type="color"
                  value={customPalette.bg}
                  onChange={(e) => updateCustomColor('bg', e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer bg-transparent border-0 shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#110e1b] border border-white/[0.08] text-xs text-zinc-300 cursor-pointer min-w-0">
                <span className="truncate">Карточки</span>
                <input
                  type="color"
                  value={customPalette.surface}
                  onChange={(e) => updateCustomColor('surface', e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer bg-transparent border-0 shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#110e1b] border border-white/[0.08] text-xs text-zinc-300 cursor-pointer min-w-0">
                <span className="truncate">Плеер</span>
                <input
                  type="color"
                  value={customPalette.playerBg}
                  onChange={(e) => updateCustomColor('playerBg', e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer bg-transparent border-0 shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#110e1b] border border-white/[0.08] text-xs text-zinc-300 cursor-pointer min-w-0">
                <span className="truncate">Акцент</span>
                <input
                  type="color"
                  value={customPalette.accent}
                  onChange={(e) => updateCustomColor('accent', e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer bg-transparent border-0 shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#110e1b] border border-white/[0.08] text-xs text-zinc-300 cursor-pointer min-w-0">
                <span className="truncate">Свет</span>
                <input
                  type="color"
                  value={customPalette.accentSecondary}
                  onChange={(e) => updateCustomColor('accentSecondary', e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer bg-transparent border-0 shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#110e1b] border border-white/[0.08] text-xs text-zinc-300 cursor-pointer min-w-0">
                <span className="truncate">Текст трека</span>
                <input
                  type="color"
                  value={customPalette.lyricsAccent}
                  onChange={(e) => updateCustomColor('lyricsAccent', e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer bg-transparent border-0 shrink-0"
                />
              </label>
            </div>
          </div>
        </CollapsibleSection>

        {/* Кэш и хранилище */}
        <CollapsibleSection
          title="Кэш и хранилище"
          subtitle="Лимит кэша и очистка сохранённых данных"
          icon={<HardDrive className="w-4 h-4" />}
          defaultOpen={false}
        >
          <CacheSettingsSection />
        </CollapsibleSection>

        {/* История */}
        <CollapsibleSection
          title="История прослушивания"
          subtitle={`Записей в истории: ${history.length} • автоочистка`}
          icon={<History className="w-4 h-4" />}
          defaultOpen={false}
          rightSlot={
            history.length > 0 ? (
              <button
                type="button"
                onClick={clearHistory}
                className="px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-rose-500/15 border border-white/10 hover:border-rose-500/40 text-[11px] font-medium text-zinc-300 hover:text-rose-300 flex items-center gap-1.5 transition"
              >
                <Trash2 className="w-3 h-3" />
                <span>Очистить</span>
              </button>
            ) : undefined
          }
        >
          <div className="flex flex-wrap gap-2">
            {HISTORY_RETENTION_OPTIONS.map((opt) => {
              const selected = historyRetention === opt.value;
              return (
                <button
                  type="button"
                  key={opt.value}
                  onClick={() => setHistoryRetention(opt.value)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition ${selected
                    ? 'bg-violet-500/20 border-violet-400/45 text-violet-200'
                    : 'bg-[#0b0912] border-white/[0.08] text-zinc-400 hover:text-white'
                    }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </CollapsibleSection>

        {/* Zapret и автоподбор стратегии */}
        <CollapsibleSection
          title="Обход блокировок (Zapret)"
          subtitle="Настройка и автоподбор стратегии для SoundCloud"
          icon={<Shield className="w-4 h-4" />}
          defaultOpen={false}
        >
          <ZapretWizardSection />
        </CollapsibleSection>

        {/* Локальный прокси */}
        <CollapsibleSection
          title="Локальный прокси-сервер"
          subtitle="Маршрутизация трафика через SOCKS5 или HTTP"
          icon={<Globe className="w-4 h-4" />}
          defaultOpen={false}
        >
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={proxyUrl}
              onChange={(e) => setProxyUrl(e.target.value)}
              placeholder="socks5h://127.0.0.1:1080 или http://127.0.0.1:2080"
              className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-[#0b0912] border border-white/10 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-violet-400/50"
            />
            <button
              type="button"
              onClick={() => handleSaveProxy()}
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-xs font-semibold text-white transition flex items-center justify-center gap-1.5 shrink-0"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Применить'}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                type="button"
                key={p.label}
                onClick={() => {
                  setProxyUrl(p.value);
                  handleSaveProxy(p.value);
                }}
                className={`px-3 py-1 rounded-full text-[11px] border transition ${proxyUrl === p.value
                  ? 'bg-violet-500/20 border-violet-400/40 text-violet-200'
                  : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white'
                  }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {status && (
            <div
              className={`flex items-center gap-2 text-xs px-3 py-2 rounded-xl border ${status.type === 'ok'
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
        </CollapsibleSection>

        {twilightUnlocked ? (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 px-1">
            <div className="flex items-center gap-3.5 min-w-0">
              <img
                src={twilightImg}
                alt="Искорка"
                className="w-10 h-10 rounded-xl object-cover border border-violet-400/30 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white truncate">Режим Искорки ✨</div>
                <div className="text-xs text-zinc-500 truncate">
                  Секретный компаньон справа снизу (кликай по ней!)
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setTwilightVisible(!twilightVisible)}
              className={`px-4 py-2 rounded-full text-xs font-bold transition shrink-0 ${twilightVisible
                ? 'bg-violet-600 text-white shadow-lg shadow-violet-600/30'
                : 'bg-white/[0.05] text-zinc-400 hover:text-white'
                }`}
            >
              {twilightVisible ? 'Включено' : 'Выключено'}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 text-xs text-zinc-500 pt-2 px-1">
            <Sparkles className="w-4 h-4 text-violet-400/70 shrink-0" />
            <span>В приложении спрятана пасхалка. Попробуй поискать её в интерфейсе...</span>
          </div>
        )}
      </div>
    </div>
  );
}