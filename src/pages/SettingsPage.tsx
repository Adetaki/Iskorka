import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import twilightImg from '../assets/twilight-peek.jpg';
import { useLibraryStore } from '../store/useLibraryStore';
import { HistoryRetention, usePlayerStore } from '../store/usePlayerStore';
import { UiPreferences, useThemeStore } from '../store/useThemeStore';
import { useUpdaterStore } from '../store/useUpdaterStore';
import { MUSIC_SOURCES, MusicSource, useSourceStore } from '../store/useSourceStore';
import {
  Sparkles,
  Globe,
  Check,
  AlertCircle,
  Loader2,
  RotateCcw,
  History,
  Trash2,
  HardDrive,
  Shield,
  RefreshCw,
  Download,
  Send,
  ExternalLink,
  SlidersHorizontal,
  Languages,
  Music2,
  Wifi,
  Play,
  Square,
  Activity,
  Save,
} from '../components/ui/onyx-icons';
import { CacheSettingsSection } from '../components/settings/CacheSettingsSection';
import { CustomizationStudio } from '../components/settings/CustomizationStudio';
import { CollapsibleSection } from '../components/settings/CollapsibleSection';
import { LANGUAGES, useI18n, useT } from '../i18n';
import {
  CIADPI_PRESETS,
  CiadpiStatus,
  getCiadpiConfig,
  getCiadpiStatus,
  setCiadpiConfig,
  startCiadpi,
  stopCiadpi,
} from '../lib/ciadpi';
import {
  NetworkDiagnostics,
  refreshSoundCloudClientId,
  runNetworkDiagnostics,
} from '../lib/tauri';

const TELEGRAM_CHANNEL_URL = 'https://t.me/iskorkaPl';
/** Отображаемая версия сборки; semver-метаданные остаются 1.3.0. */
const VERSION_LABEL = '1.3 - Release';

const PRESET_VALUES: Array<{ labelKey?: string; label?: string; value: string }> = [
  { labelKey: 'settings.noProxy', value: '' },
  { label: 'SOCKS5 :1080', value: 'socks5h://127.0.0.1:1080' },
  { label: 'HTTP :2080', value: 'http://127.0.0.1:2080' },
  { label: 'HTTP :7890', value: 'http://127.0.0.1:7890' },
];

const HISTORY_RETENTION_OPTIONS: Array<{ value: HistoryRetention; labelKey: string }> = [
  { value: '1d', labelKey: 'settings.history' },
  { value: '7d', labelKey: 'settings.history' },
  { value: '30d', labelKey: 'settings.history' },
  { value: 'forever', labelKey: 'settings.history' },
];

const HISTORY_RETENTION_LABELS: Record<HistoryRetention, string> = {
  '1d': '1d',
  '7d': '7d',
  '30d': '30d',
  forever: '∞',
};

export function SettingsPage() {
  const t = useT();
  const { language, setLanguage } = useI18n();
  const musicSource = useSourceStore((s) => s.source);
  const setMusicSource = useSourceStore((s) => s.setSource);
  const ymToken = useSourceStore((s) => s.ymToken);
  const setYmToken = useSourceStore((s) => s.setYmToken);
  const { twilightUnlocked, twilightVisible, setTwilightVisible, autoDownloadFavorites, setAutoDownloadFavorites } =
    useLibraryStore();
  const { history, historyRetention, setHistoryRetention, clearHistory } = usePlayerStore();
  const { ui, setUiPref, resetUiPrefs } = useThemeStore();

  const {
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

  // --- CIADPI ---
  const [ciadpi, setCiadpi] = useState<CiadpiStatus | null>(null);
  const [ciadpiPort, setCiadpiPort] = useState('1080');
  const [ciadpiPreset, setCiadpiPreset] = useState('default');
  const [ciadpiExtraArgs, setCiadpiExtraArgs] = useState('');
  const [ciadpiAutoStart, setCiadpiAutoStart] = useState(true);
  const [ciadpiSaving, setCiadpiSaving] = useState(false);
  const [ciadpiMessage, setCiadpiMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // --- Диагностика сети ---
  const [diag, setDiag] = useState<NetworkDiagnostics | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagError, setDiagError] = useState<string | null>(null);
  const [clientIdBusy, setClientIdBusy] = useState(false);
  const [clientIdMessage, setClientIdMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    initVersion();
    invoke<string>('get_proxy_config')
      .then((val) => setProxyUrl(val || ''))
      .catch(() => { });

    getCiadpiConfig()
      .then((cfg) => {
        setCiadpi(cfg);
        setCiadpiPort(String(cfg.port || 1080));
        setCiadpiPreset(cfg.preset || 'default');
        setCiadpiExtraArgs(cfg.extra_args || '');
        setCiadpiAutoStart(cfg.auto_start);
      })
      .catch(() => { });
  }, []);

  // Статус CIADPI мог измениться после запуска приложения или падения sidecar —
  // обновляем индикатор и текст ошибки, не сбрасывая поля формы.
  useEffect(() => {
    let alive = true;
    const poll = () => {
      getCiadpiStatus()
        .then((status) => {
          if (alive) setCiadpi(status);
        })
        .catch(() => { });
    };
    const id = window.setInterval(poll, 5000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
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
        text: saved ? `${t('settings.proxyApplied')}: ${saved}` : t('settings.direct'),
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

  const handleSaveCiadpi = async () => {
    const port = Number(ciadpiPort);
    if (!Number.isFinite(port) || port < 1 || port > 65535) {
      setCiadpiMessage({ type: 'err', text: t('settings.ciadpiPortInvalid') });
      return;
    }
    setCiadpiSaving(true);
    setCiadpiMessage(null);
    try {
      const next = await setCiadpiConfig(Math.round(port), ciadpiPreset, ciadpiExtraArgs, ciadpiAutoStart);
      setCiadpi(next);
      setCiadpiMessage({ type: 'ok', text: t('settings.ciadpiSaved') });
    } catch (e: any) {
      setCiadpiMessage({ type: 'err', text: String(e) });
    } finally {
      setCiadpiSaving(false);
    }
  };

  const handleCiadpiStartStop = async (start: boolean) => {
    setCiadpiSaving(true);
    setCiadpiMessage(null);
    try {
      const next = start ? await startCiadpi() : await stopCiadpi();
      setCiadpi(next);
    } catch (e: any) {
      setCiadpiMessage({ type: 'err', text: String(e) });
    } finally {
      setCiadpiSaving(false);
    }
  };

  const handleRunDiagnostics = async () => {
    setDiagLoading(true);
    setDiagError(null);
    try {
      const res = await runNetworkDiagnostics();
      setDiag(res);
    } catch (e: any) {
      setDiagError(String(e));
    } finally {
      setDiagLoading(false);
    }
  };

  const handleRefreshClientId = async () => {
    setClientIdBusy(true);
    setClientIdMessage(null);
    try {
      await refreshSoundCloudClientId();
      setClientIdMessage({ type: 'ok', text: t('settings.clientIdRefreshed') });
    } catch (e: any) {
      setClientIdMessage({ type: 'err', text: String(e) });
    } finally {
      setClientIdBusy(false);
    }
  };

  const toggleRow = (
    key: keyof UiPreferences,
    title: string,
    hint?: string
  ) => {
    const value = Boolean(ui[key]);
    return (
      <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0b0912] border border-white/[0.08]">
        <div className="min-w-0">
          <div className="text-xs font-bold text-white">{title}</div>
          {hint && <div className="text-[11px] text-zinc-500">{hint}</div>}
        </div>
        <button
          type="button"
          onClick={() => setUiPref(key, !value as never)}
          className={`px-3.5 py-1.5 rounded-full text-[11px] font-semibold border transition shrink-0 ${
            value
              ? 'bg-violet-600 border-violet-400/50 text-white'
              : 'bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white'
          }`}
        >
          {value ? t('common.on') : t('common.off')}
        </button>
      </div>
    );
  };

  const activeCiadpiRunning = ciadpi?.running ?? false;

  return (
    <div className="onyx-settings space-y-4 w-full min-w-0">
      <div className="rounded-2xl bg-[#110e1b] border border-white/[0.08] p-5 sm:p-6 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-white">{t('settings.title')}</h2>
            <p className="text-xs text-zinc-400 mt-1">{t('settings.subtitle')}</p>
          </div>
          <span className="settings-version-badge">
            <Sparkles className="w-3 h-3" />
            iskorka {VERSION_LABEL}
          </span>
        </div>

        {/* Обновления и сообщество */}
        <CollapsibleSection
          title={t('settings.updates')}
          subtitle={`${t('settings.appVersion')} ${VERSION_LABEL} • GitHub Releases`}
          icon={<RefreshCw className="w-4 h-4" />}
          defaultOpen={true}
          rightSlot={
            <button
              type="button"
              onClick={handleOpenTelegram}
              className="px-3 py-1.5 rounded-full bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-[11px] font-semibold text-sky-200 flex items-center gap-1.5 transition"
              title={t('settings.telegram')}
            >
              <Send className="w-3 h-3" />
              <span>{t('settings.telegram')}</span>
              <ExternalLink className="w-2.5 h-2.5 opacity-75" />
            </button>
          }
        >
          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0b0912] border border-white/[0.08]">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white">{t('settings.autoUpdate')}</div>
              <div className="text-[11px] text-zinc-500">{t('settings.autoUpdateHint')}</div>
            </div>
            <button
              type="button"
              onClick={() => setAutoCheck(!autoCheck)}
              className={`px-3.5 py-1.5 rounded-full text-[11px] font-semibold border transition shrink-0 ${
                autoCheck
                  ? 'bg-violet-600 border-violet-400/50 text-white'
                  : 'bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white'
              }`}
            >
              {autoCheck ? t('common.on') : t('common.off')}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#0b0912] border border-white/[0.08]">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-white">{t('settings.appVersion')}</span>
                <span className="px-2 py-0.5 rounded-md bg-white/[0.05] text-[11px] text-zinc-300 font-mono">
                  {VERSION_LABEL}
                </span>
              </div>

              {updateStatus === 'idle' && (
                <p className="text-[11px] text-zinc-500">{t('settings.checkUpdates')}</p>
              )}

              {updateStatus === 'checking' && (
                <p className="text-[11px] text-violet-300 flex items-center gap-1.5">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>{t('settings.checking')}</span>
                </p>
              )}

              {updateStatus === 'latest' && (
                <p className="text-[11px] text-emerald-400 font-medium flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5" />
                  <span>{t('settings.latest')}</span>
                </p>
              )}

              {updateStatus === 'available' && availableUpdate && (
                <p className="text-[11px] text-violet-300 font-medium">
                  {t('settings.available')}:{' '}
                  <span className="text-white font-bold">v{availableUpdate.version}</span>
                </p>
              )}

              {updateStatus === 'downloading' && (
                <div className="space-y-1.5 pt-0.5">
                  <p className="text-[11px] text-violet-300 flex items-center gap-1.5">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>
                      {t('settings.downloading')} {updateProgress}%
                    </span>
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
                  <span>
                    {t('settings.download')} v{availableUpdate.version}
                  </span>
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
                <span>{t('settings.checkUpdates')}</span>
              </button>
            </div>
          </div>
        </CollapsibleSection>

        {/* Интерфейс и поведение */}
        <CollapsibleSection
          title={t('settings.interface')}
          subtitle={t('settings.interfaceSubtitle')}
          icon={<SlidersHorizontal className="w-4 h-4" />}
          defaultOpen={true}
          rightSlot={
            <button
              type="button"
              onClick={resetUiPrefs}
              className="px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[11px] font-medium text-zinc-300 flex items-center gap-1.5 transition"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{t('common.reset')}</span>
            </button>
          }
        >
          {/* Язык интерфейса */}
          <div className="p-3.5 rounded-xl bg-[#0b0912] border border-white/[0.08] space-y-2.5">
            <div className="flex items-center gap-2">
              <Languages className="w-4 h-4 text-violet-300" />
              <div>
                <div className="text-xs font-bold text-white">{t('settings.language')}</div>
                <div className="text-[11px] text-zinc-500">{t('settings.languageHint')}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {LANGUAGES.map((lang) => {
                const selected = language === lang.code;
                return (
                  <button
                    type="button"
                    key={lang.code}
                    onClick={() => setLanguage(lang.code)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                      selected
                        ? 'bg-violet-500/20 border-violet-400/50 text-white'
                        : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="text-base leading-none">{lang.flag}</span>
                    <span className="truncate">{lang.native}</span>
                    {selected && <Check className="w-3.5 h-3.5 ml-auto text-violet-300 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Источник музыки */}
          <div className="p-3.5 rounded-xl bg-[#0b0912] border border-white/[0.08] space-y-2.5">
            <div className="flex items-center gap-2">
              <Music2 className="w-4 h-4 text-violet-300" />
              <div>
                <div className="text-xs font-bold text-white">{t('source.settingsRow')}</div>
                <div className="text-[11px] text-zinc-500">{t('source.settingsHint')}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label={t('source.label')}>
              {MUSIC_SOURCES.map((item: MusicSource) => {
                const selected = musicSource === item;
                const label =
                  item === 'mixed'
                    ? t('source.mixed')
                    : item === 'soundcloud'
                      ? t('source.soundcloud')
                      : item === 'youtube'
                        ? t('source.youtube')
                        : t('source.yandex');
                return (
                  <button
                    type="button"
                    key={item}
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setMusicSource(item)}
                    className={`px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                      selected
                        ? 'bg-violet-500/20 border-violet-400/50 text-white'
                        : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {(musicSource === 'yandex' || musicSource === 'mixed') && (
              <div className="space-y-1">
                <input
                  type="password"
                  value={ymToken}
                  onChange={(e) => setYmToken(e.target.value)}
                  placeholder={t('source.tokenPlaceholder')}
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.08] text-[11.5px] text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-violet-400/40"
                />
                <div className="text-[10px] text-zinc-500 leading-snug">{t('source.tokenHint')}</div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {toggleRow('showWaveButton', t('settings.showWave'))}
            {toggleRow('showLyricsButton', t('settings.showLyrics'))}
            {toggleRow('showQueueButton', t('settings.showQueue'))}
            {toggleRow('playerGlow', t('settings.playerGlow'), t('settings.playerGlowHint'))}
            {toggleRow('reduceMotion', t('settings.reduceMotion'), t('settings.reduceMotionHint'))}
            {toggleRow('pageTransitions', t('settings.pageAnimations'))}
            {toggleRow('showTrackNumbers', t('settings.showTrackNumbers'))}
            {toggleRow('showTrackAlbum', t('settings.showTrackAlbum'), t('settings.showTrackAlbumHint'))}
            {toggleRow('showSpectrum', t('settings.showSpectrum'), t('settings.showSpectrumHint'))}
            {toggleRow('dynamicAccent', t('settings.dynamicAccent'), t('settings.dynamicAccentHint'))}
            {toggleRow('artworkBackground', t('settings.artworkBackground'))}
            {toggleRow('holidayDecor', t('holiday.decor'), t('holiday.decorHint'))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="block p-3 rounded-xl bg-[#0b0912] border border-white/[0.08] space-y-2">
              <span className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                <span>{t('settings.cornerRadius')}</span>
                <span className="font-mono normal-case text-zinc-300">{ui.cornerRadius}px</span>
              </span>
              <input
                type="range"
                min={4}
                max={28}
                step={1}
                value={ui.cornerRadius}
                onChange={(e) => setUiPref('cornerRadius', Number(e.target.value))}
                className="w-full accent-[var(--iskorka-accent)]"
              />
            </label>
            <label className="block p-3 rounded-xl bg-[#0b0912] border border-white/[0.08] space-y-2">
              <span className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                <span>{t('settings.fontScale')}</span>
                <span className="font-mono normal-case text-zinc-300">{Math.round(ui.fontScale * 100)}%</span>
              </span>
              <input
                type="range"
                min={0.85}
                max={1.2}
                step={0.05}
                value={ui.fontScale}
                onChange={(e) => setUiPref('fontScale', Number(e.target.value))}
                className="w-full accent-[var(--iskorka-accent)]"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0b0912] border border-white/[0.08]">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white">{t('settings.autoDlFav')}</div>
              <div className="text-[11px] text-zinc-500">
                {t('settings.autoDlFavHint')}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAutoDownloadFavorites(!autoDownloadFavorites)}
              className={`px-3.5 py-1.5 rounded-full text-[11px] font-semibold border transition shrink-0 ${
                autoDownloadFavorites
                  ? 'bg-violet-600 border-violet-400/50 text-white'
                  : 'bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white'
              }`}
            >
              {autoDownloadFavorites ? t('common.on') : t('common.off')}
            </button>
          </div>
        </CollapsibleSection>

        {/* Студия оформления и Iskorka Premium */}
        <CustomizationStudio />

        {/* Кэш и хранилище */}
        <CollapsibleSection
          title={t('settings.cache')}
          subtitle={t('settings.cacheSubtitle')}
          icon={<HardDrive className="w-4 h-4" />}
          defaultOpen={false}
        >
          <CacheSettingsSection />
        </CollapsibleSection>

        {/* История */}
        <CollapsibleSection
          title={t('settings.history')}
          subtitle={`${t('settings.historySubtitle')}: ${history.length}`}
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
                <span>{t('common.delete')}</span>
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
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition ${
                    selected
                      ? 'bg-violet-500/20 border-violet-400/45 text-violet-200'
                      : 'bg-[#0b0912] border-white/[0.08] text-zinc-400 hover:text-white'
                  }`}
                >
                  {HISTORY_RETENTION_LABELS[opt.value]}
                </button>
              );
            })}
          </div>
        </CollapsibleSection>

        {/* CIADPI */}
        <CollapsibleSection
          title={t('settings.ciadpi')}
          subtitle={t('settings.ciadpiSubtitle')}
          icon={<Shield className="w-4 h-4" />}
          defaultOpen={false}
          rightSlot={
            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-bold border flex items-center gap-1.5 ${
                activeCiadpiRunning
                  ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                  : 'bg-white/[0.04] border-white/10 text-zinc-400'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  activeCiadpiRunning ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-500'
                }`}
              />
              {activeCiadpiRunning ? t('settings.ciadpiRunning') : t('settings.ciadpiStopped')}
            </span>
          }
        >
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block p-3 rounded-xl bg-[#0b0912] border border-white/[0.08] space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  {t('settings.ciadpiPort')}
                </span>
                <input
                  type="number"
                  min={1}
                  max={65535}
                  value={ciadpiPort}
                  onChange={(e) => setCiadpiPort(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-[#110e1b] border border-white/10 text-xs text-zinc-200 focus:outline-none focus:border-violet-400/50"
                />
              </label>
              <div className="p-3 rounded-xl bg-[#0b0912] border border-white/[0.08] flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-white">{t('settings.ciadpiAutoStart')}</div>
                  <div className="text-[11px] text-zinc-500">{t('settings.ciadpiAutoStartHint')}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setCiadpiAutoStart(!ciadpiAutoStart)}
                  className={`px-3.5 py-1.5 rounded-full text-[11px] font-semibold border transition shrink-0 ${
                    ciadpiAutoStart
                      ? 'bg-violet-600 border-violet-400/50 text-white'
                      : 'bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  {ciadpiAutoStart ? t('common.on') : t('common.off')}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                {t('settings.ciadpiPreset')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CIADPI_PRESETS.map((preset) => {
                  const selected = ciadpiPreset === preset.id;
                  return (
                    <button
                      type="button"
                      key={preset.id}
                      onClick={() => setCiadpiPreset(preset.id)}
                      className={`text-left p-3 rounded-xl border transition ${
                        selected
                          ? 'bg-violet-500/15 border-violet-400/50'
                          : 'bg-[#0b0912] border-white/[0.08] hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">{t(preset.labelKey)}</span>
                        {selected && <Check className="w-3.5 h-3.5 text-violet-300 shrink-0" />}
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-0.5">{t(preset.descriptionKey)}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="block p-3 rounded-xl bg-[#0b0912] border border-white/[0.08] space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                {t('settings.ciadpiArgs')}
              </span>
              <input
                type="text"
                value={ciadpiExtraArgs}
                onChange={(e) => setCiadpiExtraArgs(e.target.value)}
                placeholder="--debug --timeout 5"
                className="w-full px-3 py-1.5 rounded-lg bg-[#110e1b] border border-white/10 text-xs font-mono text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-violet-400/50"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveCiadpi}
                disabled={ciadpiSaving}
                className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-xs font-semibold text-white transition flex items-center gap-1.5"
              >
                {ciadpiSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{t('common.save')}</span>
              </button>

              {activeCiadpiRunning ? (
                <button
                  type="button"
                  onClick={() => handleCiadpiStartStop(false)}
                  disabled={ciadpiSaving}
                  className="px-4 py-2 rounded-xl bg-rose-600/80 hover:bg-rose-500 disabled:opacity-50 text-xs font-semibold text-white transition flex items-center gap-1.5"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>{t('settings.ciadpiStop')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleCiadpiStartStop(true)}
                  disabled={ciadpiSaving}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white transition flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{t('settings.ciadpiStart')}</span>
                </button>
              )}

              {ciadpi?.proxy_url && (
                <span className="text-[11px] font-mono text-zinc-500 ml-auto">
                  {ciadpi.proxy_url}
                </span>
              )}
            </div>

            {ciadpiMessage && (
              <div
                className={`flex items-center gap-2 text-xs px-3 py-2 rounded-xl border ${
                  ciadpiMessage.type === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/25 text-rose-300'
                }`}
              >
                {ciadpiMessage.type === 'ok' ? (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{ciadpiMessage.text}</span>
              </div>
            )}

            {ciadpi?.last_error && (
              <div className="flex items-start gap-2 text-[11px] leading-snug px-3 py-2 rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-300">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" />
                <span className="break-words">{ciadpi.last_error}</span>
              </div>
            )}
          </div>
        </CollapsibleSection>

        {/* Диагностика сети */}
        <CollapsibleSection
          title={t('settings.network')}
          subtitle={t('settings.networkSubtitle')}
          icon={<Wifi className="w-4 h-4" />}
          defaultOpen={false}
        >
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRunDiagnostics}
                disabled={diagLoading}
                className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-xs font-semibold text-white transition flex items-center gap-1.5"
              >
                {diagLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Activity className="w-3.5 h-3.5" />
                )}
                <span>{diagLoading ? t('settings.networkChecking') : t('settings.networkCheck')}</span>
              </button>

              <button
                type="button"
                onClick={handleRefreshClientId}
                disabled={clientIdBusy}
                className="px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 disabled:opacity-50 text-xs font-semibold text-zinc-200 transition flex items-center gap-1.5"
              >
                {clientIdBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{t('settings.refreshClientId')}</span>
              </button>
            </div>

            {diagError && (
              <div className="flex items-center gap-2 text-xs px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="break-all">{diagError}</span>
              </div>
            )}

            {clientIdMessage && (
              <div
                className={`flex items-center gap-2 text-xs px-3 py-2 rounded-xl border ${
                  clientIdMessage.type === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/25 text-rose-300'
                }`}
              >
                {clientIdMessage.type === 'ok' ? (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{clientIdMessage.text}</span>
              </div>
            )}

            {diag && (
              <div className="space-y-1.5">
                <div className="text-[11px] text-zinc-500">
                  {t('settings.diagProxy')}: <span className="font-mono text-zinc-300">{diag.proxy || t('settings.diagDirect')}</span>
                </div>
                {diag.results.map((r) => (
                  <div
                    key={r.url}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[#0b0912] border border-white/[0.08]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          r.ok ? 'bg-emerald-400' : 'bg-rose-400'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-zinc-100 truncate">{r.name}</div>
                        {r.error && (
                          <div className="text-[10px] text-rose-400/80 truncate">{r.error}</div>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-[11px] font-semibold ${
                          r.ok ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {r.ok ? t('settings.networkOk') : t('settings.networkFail')}
                        {r.status ? ` · HTTP ${r.status}` : ''}
                      </div>
                      {r.latency_ms !== null && (
                        <div className="text-[10px] text-zinc-500 font-mono">
                          {t('settings.networkLatency')}: {r.latency_ms} ms
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CollapsibleSection>

        {/* Локальный прокси */}
        <CollapsibleSection
          title={t('settings.proxy')}
          subtitle={t('settings.proxySubtitle')}
          icon={<Globe className="w-4 h-4" />}
          defaultOpen={false}
        >
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={proxyUrl}
              onChange={(e) => setProxyUrl(e.target.value)}
              placeholder={t('settings.proxyPlaceholder')}
              className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-[#0b0912] border border-white/10 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-violet-400/50"
            />
            <button
              type="button"
              onClick={() => handleSaveProxy()}
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-xs font-semibold text-white transition flex items-center justify-center gap-1.5 shrink-0"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : t('common.apply')}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {PRESET_VALUES.map((p) => (
              <button
                type="button"
                key={p.label || p.labelKey || p.value}
                onClick={() => {
                  setProxyUrl(p.value);
                  handleSaveProxy(p.value);
                }}
                className={`px-3 py-1 rounded-full text-[11px] border transition ${
                  proxyUrl === p.value
                    ? 'bg-violet-500/20 border-violet-400/40 text-violet-200'
                    : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white'
                }`}
              >
                {p.labelKey ? t(p.labelKey) : p.label}
              </button>
            ))}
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
        </CollapsibleSection>

        {twilightUnlocked ? (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 px-1">
            <div className="flex items-center gap-3.5 min-w-0">
              <img
                src={twilightImg}
                alt="Iskorka"
                className="w-10 h-10 rounded-xl object-cover border border-violet-400/30 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white truncate">{t('settings.twilightMode')}</div>
                <div className="text-xs text-zinc-500 truncate">
                  {t('settings.twilightModeHint')}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setTwilightVisible(!twilightVisible)}
              className={`px-4 py-2 rounded-full text-xs font-bold transition shrink-0 ${
                twilightVisible
                  ? 'bg-violet-600 text-white shadow-lg shadow-violet-600/30'
                  : 'bg-white/[0.05] text-zinc-400 hover:text-white'
              }`}
            >
              {twilightVisible ? t('common.on') : t('common.off')}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 text-xs text-zinc-500 pt-2 px-1">
            <Sparkles className="w-4 h-4 text-violet-400/70 shrink-0" />
            <span>{t('settings.twilightHidden')}</span>
          </div>
        )}
      </div>
    </div>
  );
}
