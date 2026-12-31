import { useMemo, useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  Trash2,
  Clock,
  Play,
  CheckCircle2,
  Flame,
  Sparkles,
  Check,
  Edit3,
  Heart,
  Disc3,
  RotateCcw,
  SlidersHorizontal,
  Circle,
  Square,
  Loader2,
  AlertCircle,
} from '../components/ui/onyx-icons';
import { useProfileStore } from '../store/useProfileStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useLibraryStore } from '../store/useLibraryStore';
import { THEME_PRESETS, useThemeStore } from '../store/useThemeStore';
import { useT } from '../i18n';
import { TwilightMascot } from '../components/ui/TwilightMascot';
import twilightFallback from '../assets/twilight-peek.jpg';

function formatListeningDuration(totalSeconds: number, t: (k: string, v?: Record<string, string | number>) => string): { main: string; sub: string } {
  const mins = Math.floor(totalSeconds / 60);
  const hours = totalSeconds / 3600;
  if (hours >= 1) {
    return {
      main: `${hours.toFixed(1)} h`,
      sub: `${mins} ${t('profile.inAir')}`,
    };
  }
  return {
    main: `${mins} min`,
    sub: `${Math.floor(totalSeconds % 60)} ${t('profile.sec')}`,
  };
}

function calcStreak(days: string[]): number {
  if (!days.length) return 0;
  const set = new Set(days);
  let streak = 0;
  const cursor = new Date();

  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  if (!set.has(fmt(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!set.has(fmt(cursor))) return 0;
  }

  while (set.has(fmt(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function ProfilePage() {
  const {
    profile,
    stats,
    updateProfile,
    setAvatarFromFile,
    setBannerFromFile,
    setBackgroundFromFile,
    resetStats,
  } = useProfileStore();
  const { history } = usePlayerStore();
  const { favorites, playlists, allAvailableTracks } = useLibraryStore();
  const { activeTheme, customPalette } = useThemeStore();
  const t = useT();

  const currentPalette =
    activeTheme === 'custom'
      ? customPalette
      : THEME_PRESETS.find((t) => t.id === activeTheme)?.palette ?? THEME_PRESETS[0].palette;

  const [editing, setEditing] = useState(false);
  const [nickInput, setNickInput] = useState(profile.nickname);
  const [bioInput, setBioInput] = useState(profile.bio);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showAppearance, setShowAppearance] = useState(false);
  const [imageBusy, setImageBusy] = useState<'avatar' | 'banner' | 'background' | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const backgroundInputRef = useRef<HTMLInputElement | null>(null);

  const timeFormatted = formatListeningDuration(stats.totalSecondsListened, t);
  const streakDays = useMemo(() => calcStreak(stats.activeDays), [stats.activeDays]);

  const completionRate =
    stats.tracksStarted > 0
      ? Math.min(100, Math.round((stats.tracksCompleted / stats.tracksStarted) * 100))
      : 0;

  const topArtist = useMemo(() => {
    if (!history.length) return null;
    const counts = new Map<string, number>();
    for (const item of history) {
      const artist = item.track.artist?.trim();
      if (!artist) continue;
      counts.set(artist, (counts.get(artist) || 0) + 1);
    }
    let best: { name: string; count: number } | null = null;
    for (const [name, count] of counts.entries()) {
      if (!best || count > best.count) {
        best = { name, count };
      }
    }
    return best;
  }, [history]);

  const handleSaveText = () => {
    updateProfile({
      nickname: nickInput.trim() || t('profile.defaultNick'),
      bio: bioInput.trim(),
    });
    setEditing(false);
  };

  const runImageTask = async (kind: 'avatar' | 'banner' | 'background', task: () => Promise<void>) => {
    setImageBusy(kind);
    setImageError(null);
    try {
      await task();
    } catch (e) {
      setImageError(e instanceof Error ? e.message : String(e));
    } finally {
      setImageBusy(null);
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await runImageTask('avatar', () => setAvatarFromFile(file));
    e.target.value = '';
  };

  const handleBannerChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await runImageTask('banner', () => setBannerFromFile(file));
    e.target.value = '';
  };

  const handleBackgroundChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await runImageTask('background', () => setBackgroundFromFile(file));
    e.target.value = '';
  };

  const bannerSrc = profile.bannerUrl || twilightFallback;
  const avatarRadius = profile.avatarShape === 'circle' ? 'rounded-full' : 'rounded-2xl';

  return (
    <div className="onyx-profile relative -mx-6 -mt-5 px-6 pt-5 pb-2">
      {/* Фон страницы профиля (картинка или GIF) */}
      {profile.backgroundUrl && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <img
            src={profile.backgroundUrl}
            alt=""
            className="w-full h-full object-cover"
            style={{ filter: 'blur(1px) scale(1.02)' }}
          />
          <div
            className="absolute inset-0"
            style={{
              background: `linear-gradient(to bottom, rgba(6,5,11,${Math.max(
                0.1,
                profile.backgroundDim - 0.15
              )}), rgba(6,5,11,${profile.backgroundDim}))`,
            }}
          />
        </div>
      )}

      <div className="relative space-y-6 max-w-5xl mx-auto">
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/*,image/gif"
          onChange={handleAvatarChange}
          className="hidden"
        />
        <input
          ref={bannerInputRef}
          type="file"
          accept="image/*,image/gif"
          onChange={handleBannerChange}
          className="hidden"
        />
        <input
          ref={backgroundInputRef}
          type="file"
          accept="image/*,image/gif"
          onChange={handleBackgroundChange}
          className="hidden"
        />

        {/* Шапка профиля с баннером и аватаркой */}
        <div className="profile-shell relative rounded-2xl overflow-hidden border border-[var(--iskorka-hairline)] bg-[var(--iskorka-surface)] shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
          {/* Фоновый баннер */}
          <div
            className="relative w-full overflow-hidden group"
            style={{ height: `${profile.bannerHeight}px` }}
          >
            <div className="profile-banner-hud hidden sm:flex">
              <span className="hud-dot" />
              <span className="hud-label">PROFILE · ID 01</span>
              <span className="hud-rule-line" aria-hidden />
              <span className="hud-label hud-label--dim">LOCAL ARCHIVE</span>
            </div>
            <TwilightMascot
              pose="sit"
              className="profile-banner-mascot hidden lg:inline-flex"
            />
            <img
              src={bannerSrc}
              alt={t('profile.changeBanner')}
              className="w-full h-full object-cover object-center scale-[1.02] transition-transform duration-500 group-hover:scale-105"
              style={{ filter: profile.bannerBlur > 0 ? `blur(${profile.bannerBlur}px)` : undefined }}
            />
            <div className="absolute inset-0 profile-banner-scrim" />
            <div
              style={{
                background: `radial-gradient(circle at 80% 20%, ${currentPalette.accent}35, transparent 60%)`,
              }}
              className="absolute inset-0 pointer-events-none"
            />

            {/* Кнопки управления фоном */}
            <div className="absolute top-3.5 right-3.5 flex items-center gap-2 z-10">
              <button
                type="button"
                onClick={() => setShowAppearance((v) => !v)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl backdrop-blur-md border text-xs font-semibold transition ${
                  showAppearance
                    ? 'bg-purple-600/70 border-purple-300/50 text-white'
                    : 'bg-black/55 hover:bg-black/75 border-white/15 text-white'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{t('profile.appearance')}</span>
              </button>
              <button
                type="button"
                onClick={() => bannerInputRef.current?.click()}
                disabled={imageBusy === 'banner'}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-xs font-semibold text-white transition disabled:opacity-60"
              >
                {imageBusy === 'banner' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="w-3.5 h-3.5 text-purple-300" />
                )}
                <span>{t('profile.changeBanner')}</span>
              </button>
              {profile.bannerUrl && (
                <button
                  type="button"
                  onClick={() => updateProfile({ bannerUrl: null })}
                  title={t('profile.resetBanner')}
                  className="p-1.5 rounded-xl bg-black/55 hover:bg-red-500/30 backdrop-blur-md border border-white/15 text-zinc-300 hover:text-red-200 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Панель оформления профиля */}
          {showAppearance && (
            <div className="relative border-t border-white/10 bg-[#0c0a13]/95 px-4 py-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    {t('profile.avatarShape')}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateProfile({ avatarShape: 'rounded' })}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                        profile.avatarShape === 'rounded'
                          ? 'bg-purple-500/20 border-purple-400/50 text-purple-100'
                          : 'bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Square className="w-3.5 h-3.5" />
                      {t('profile.shapeRounded')}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateProfile({ avatarShape: 'circle' })}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                        profile.avatarShape === 'circle'
                          ? 'bg-purple-500/20 border-purple-400/50 text-purple-100'
                          : 'bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Circle className="w-3.5 h-3.5" />
                      {t('profile.shapeCircle')}
                    </button>
                  </div>
                  <p className="text-[10px] text-zinc-500">{t('profile.gifHint')}</p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    <span>{t('profile.background')}</span>
                    <span className="text-zinc-500 normal-case font-medium">
                      {profile.backgroundDim.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => backgroundInputRef.current?.click()}
                      disabled={imageBusy === 'background'}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-zinc-200 transition disabled:opacity-60"
                    >
                      {imageBusy === 'background' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="w-3.5 h-3.5 text-purple-300" />
                      )}
                      {t('profile.changeBackground')}
                    </button>
                    {profile.backgroundUrl && (
                      <button
                        type="button"
                        onClick={() => updateProfile({ backgroundUrl: null })}
                        title={t('profile.resetBackground')}
                        className="p-1.5 rounded-xl bg-white/[0.04] hover:bg-red-500/20 border border-white/10 text-zinc-400 hover:text-red-300 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] text-zinc-500">{t('profile.backgroundHint')}</p>
                  <input
                    type="range"
                    min={0}
                    max={0.95}
                    step={0.05}
                    value={profile.backgroundDim}
                    onChange={(e) => updateProfile({ backgroundDim: Number(e.target.value) })}
                    className="w-full accent-[var(--iskorka-accent)]"
                    aria-label={t('profile.backgroundDim')}
                  />
                </div>

                <label className="space-y-2 block">
                  <span className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    <span>{t('profile.bannerHeight')}</span>
                    <span className="text-zinc-500 normal-case font-medium">{profile.bannerHeight}px</span>
                  </span>
                  <input
                    type="range"
                    min={140}
                    max={360}
                    step={4}
                    value={profile.bannerHeight}
                    onChange={(e) => updateProfile({ bannerHeight: Number(e.target.value) })}
                    className="w-full accent-[var(--iskorka-accent)]"
                  />
                </label>

                <label className="space-y-2 block">
                  <span className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    <span>{t('profile.bannerBlur')}</span>
                    <span className="text-zinc-500 normal-case font-medium">{profile.bannerBlur}px</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={1}
                    value={profile.bannerBlur}
                    onChange={(e) => updateProfile({ bannerBlur: Number(e.target.value) })}
                    className="w-full accent-[var(--iskorka-accent)]"
                  />
                </label>
              </div>

              {imageError && (
                <div className="flex items-center gap-2 text-[11px] px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{imageError}</span>
                </div>
              )}
            </div>
          )}

          {/* Основная информация профиля */}
          <div className="relative px-6 pb-6 -mt-14 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex flex-col sm:flex-row sm:items-end gap-4 min-w-0">
              {/* Аватар */}
              <div
                className={`profile-avatar relative w-24 h-24 sm:w-28 sm:h-28 ${avatarRadius} overflow-hidden border-2 border-white/20 bg-[#0d0d13] shadow-2xl shrink-0 group`}
              >
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.nickname}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div
                    style={{
                      background: `linear-gradient(135deg, ${currentPalette.accent}44, ${currentPalette.accentSecondary}22)`,
                    }}
                    className="w-full h-full flex items-center justify-center text-3xl font-black text-white"
                  >
                    {profile.nickname.slice(0, 1).toUpperCase()}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  title={t('profile.changeAvatar')}
                  className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center gap-1 text-white text-[11px] font-semibold transition"
                >
                  {imageBusy === 'avatar' ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Camera className="w-5 h-5" />
                  )}
                  <span>{t('profile.avatar')}</span>
                </button>
              </div>

              {/* Ник и описание */}
              <div className="min-w-0 flex-1 pt-1">
                {editing ? (
                  <div className="space-y-2 max-w-md">
                    <input
                      type="text"
                      value={nickInput}
                      onChange={(e) => setNickInput(e.target.value)}
                      maxLength={28}
                      placeholder={t('profile.nickPlaceholder')}
                      className="w-full px-3 py-1.5 rounded-xl bg-white/[0.06] border border-purple-400/40 text-base font-bold text-white focus:outline-none"
                    />
                    <input
                      type="text"
                      value={bioInput}
                      onChange={(e) => setBioInput(e.target.value)}
                      maxLength={100}
                      placeholder={t('profile.bioPlaceholder')}
                      className="w-full px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-zinc-200 focus:outline-none"
                    />
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight truncate">
                        {profile.nickname}
                      </h1>
                      <span className="profile-badge">
                        {t('profile.localProfile')}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-zinc-400 mt-1 line-clamp-2">
                      {profile.bio || t('profile.defaultBio')}
                    </p>
                  </>
                )}
              </div>
            </div>

            {/* Кнопка редактирования */}
            <div className="profile-actions flex items-center gap-2 shrink-0">
              {editing ? (
                <>
                  <button
                    type="button"
                    onClick={handleSaveText}
                    className="app-cta onyx-cta flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{t('profile.save')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNickInput(profile.nickname);
                      setBioInput(profile.bio);
                      setEditing(false);
                    }}
                    className="onyx-soft-btn"
                  >
                    {t('profile.cancel')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setNickInput(profile.nickname);
                    setBioInput(profile.bio);
                    setEditing(true);
                  }}
                  className="onyx-soft-btn"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{t('profile.edit')}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Статистика прослушивания */}
        <div className="space-y-3">
          <div className="profile-stats-head flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-zinc-400">
              {t('profile.stats')}
            </h2>

            {confirmReset ? (
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-zinc-400">{t('profile.confirmReset')}</span>
                <button
                  type="button"
                  onClick={() => {
                    resetStats();
                    setConfirmReset(false);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-red-500/20 border border-red-500/40 text-[11px] font-semibold text-red-300 hover:bg-red-500/30 transition"
                >
                  {t('profile.yesReset')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1 rounded-lg bg-white/[0.05] text-[11px] text-zinc-400 hover:text-white transition"
                >
                  {t('common.cancel')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-300 transition"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t('profile.resetStats')}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="onyx-stat-card space-y-3">
              <div className="flex items-center justify-between">
                <div className="onyx-stat-icon">
                  <Clock className="w-4 h-4" />
                </div>
                <span className="onyx-stat-label">{t('profile.time')}</span>
              </div>
              <div>
                <div className="onyx-stat-value">{timeFormatted.main}</div>
                <div className="onyx-stat-sub mt-1">{timeFormatted.sub}</div>
              </div>
            </div>

            <div className="onyx-stat-card space-y-3">
              <div className="flex items-center justify-between">
                <div className="onyx-stat-icon">
                  <Play className="w-4 h-4" />
                </div>
                <span className="onyx-stat-label">{t('profile.starts')}</span>
              </div>
              <div>
                <div className="onyx-stat-value">{stats.tracksStarted}</div>
                <div className="onyx-stat-sub mt-1">{t('profile.listened')}</div>
              </div>
            </div>

            <div className="onyx-stat-card space-y-3">
              <div className="flex items-center justify-between">
                <div className="onyx-stat-icon">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <span className="onyx-stat-label">{t('profile.completed')}</span>
              </div>
              <div>
                <div className="onyx-stat-value">{stats.tracksCompleted}</div>
                <div className="onyx-stat-sub mt-1">
                  {completionRate}% {t('profile.completionRate')}
                </div>
              </div>
            </div>

            <div className="onyx-stat-card space-y-3">
              <div className="flex items-center justify-between">
                <div className="onyx-stat-icon">
                  <Flame className="w-4 h-4" />
                </div>
                <span className="onyx-stat-label">{t('profile.streak')}</span>
              </div>
              <div>
                <div className="onyx-stat-value">
                  {streakDays} {t('profile.days')}
                </div>
                <div className="onyx-stat-sub mt-1">
                  {t('profile.activeDays')}: {stats.activeDays.length}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Дополнительные инсайты по медиатеке */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="onyx-insight-card flex items-center gap-3.5">
            <div className="onyx-stat-icon shrink-0">
              <Sparkles className="w-[18px] h-[18px]" />
            </div>
            <div className="min-w-0">
              <div className="onyx-stat-label">{t('profile.topArtist')}</div>
              <div className="text-sm font-bold text-[var(--iskorka-text)] truncate mt-1">
                {topArtist ? `${topArtist.name} (${topArtist.count})` : t('profile.unknown')}
              </div>
            </div>
          </div>

          <div className="onyx-insight-card flex items-center gap-3.5">
            <div className="onyx-stat-icon shrink-0">
              <Heart className="w-[18px] h-[18px]" />
            </div>
            <div className="min-w-0">
              <div className="onyx-stat-label">{t('profile.favoritesCount')}</div>
              <div className="text-sm font-bold text-[var(--iskorka-text)] mt-1">
                {favorites.length}
              </div>
            </div>
          </div>

          <div className="onyx-insight-card flex items-center gap-3.5">
            <div className="onyx-stat-icon shrink-0">
              <Disc3 className="w-[18px] h-[18px]" />
            </div>
            <div className="min-w-0">
              <div className="onyx-stat-label">{t('profile.collection')}</div>
              <div className="text-sm font-bold text-[var(--iskorka-text)] mt-1">
                {allAvailableTracks().length} {t('profile.tracks')} · {playlists.length} {t('profile.playlists')}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
