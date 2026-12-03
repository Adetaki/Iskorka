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
} from 'lucide-react';
import { useProfileStore } from '../store/useProfileStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useLibraryStore } from '../store/useLibraryStore';
import { THEME_PRESETS, useThemeStore } from '../store/useThemeStore';
import twilightFallback from '../assets/twilight-peek.jpg';

function formatListeningDuration(totalSeconds: number): { main: string; sub: string } {
  const mins = Math.floor(totalSeconds / 60);
  const hours = totalSeconds / 3600;
  if (hours >= 1) {
    return {
      main: `${hours.toFixed(1)} ч`,
      sub: `${mins} мин в эфире`,
    };
  }
  return {
    main: `${mins} мин`,
    sub: `${Math.floor(totalSeconds % 60)} сек`,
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
  const { profile, stats, updateProfile, setAvatarFromFile, setBannerFromFile, resetStats } =
    useProfileStore();
  const { history } = usePlayerStore();
  const { favorites, playlists, allAvailableTracks } = useLibraryStore();
  const { activeTheme, customPalette } = useThemeStore();

  const currentPalette =
    activeTheme === 'custom'
      ? customPalette
      : THEME_PRESETS.find((t) => t.id === activeTheme)?.palette ?? THEME_PRESETS[0].palette;

  const [editing, setEditing] = useState(false);
  const [nickInput, setNickInput] = useState(profile.nickname);
  const [bioInput, setBioInput] = useState(profile.bio);
  const [confirmReset, setConfirmReset] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);

  const timeFormatted = formatListeningDuration(stats.totalSecondsListened);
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
      nickname: nickInput.trim() || 'Слушатель',
      bio: bioInput.trim(),
    });
    setEditing(false);
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await setAvatarFromFile(file);
    e.target.value = '';
  };

  const handleBannerChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await setBannerFromFile(file);
    e.target.value = '';
  };

  const bannerSrc = profile.bannerUrl || twilightFallback;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        onChange={handleAvatarChange}
        className="hidden"
      />
      <input
        ref={bannerInputRef}
        type="file"
        accept="image/*"
        onChange={handleBannerChange}
        className="hidden"
      />

      {/* Шапка профиля с баннером и аватаркой */}
      <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#100e18] shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
        {/* Фоновый баннер */}
        <div className="relative h-48 sm:h-56 w-full overflow-hidden group">
          <img
            src={bannerSrc}
            alt="Баннер профиля"
            className="w-full h-full object-cover object-center scale-[1.01] transition-transform duration-500 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0d0b14] via-[#0d0b14]/55 to-black/20" />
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
              onClick={() => bannerInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-xs font-semibold text-white transition"
            >
              <ImagePlus className="w-3.5 h-3.5 text-purple-300" />
              <span>Сменить фон</span>
            </button>
            {profile.bannerUrl && (
              <button
                type="button"
                onClick={() => updateProfile({ bannerUrl: null })}
                title="Сбросить фон на стандартный"
                className="p-1.5 rounded-xl bg-black/55 hover:bg-red-500/30 backdrop-blur-md border border-white/15 text-zinc-300 hover:text-red-200 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Основная информация профиля */}
        <div className="relative px-6 pb-6 -mt-14 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4 min-w-0">
            {/* Аватар */}
            <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden border-2 border-white/20 bg-[#161324] shadow-2xl shrink-0 group">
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
                title="Изменить аватар"
                className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center gap-1 text-white text-[11px] font-semibold transition"
              >
                <Camera className="w-5 h-5" />
                <span>Аватар</span>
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
                    placeholder="Твой ник"
                    className="w-full px-3 py-1.5 rounded-xl bg-white/[0.06] border border-purple-400/40 text-base font-bold text-white focus:outline-none"
                  />
                  <input
                    type="text"
                    value={bioInput}
                    onChange={(e) => setBioInput(e.target.value)}
                    maxLength={100}
                    placeholder="Короткое описание или статус..."
                    className="w-full px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-zinc-200 focus:outline-none"
                  />
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight truncate">
                      {profile.nickname}
                    </h1>
                    <span className="px-2.5 py-0.5 rounded-full bg-purple-500/20 border border-purple-400/30 text-[10px] font-bold tracking-wider text-purple-200">
                      LOCAL PROFILE
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-zinc-400 mt-1 line-clamp-2">
                    {profile.bio || 'Слушаю музыку. Наслаждаюсь моментом.'}
                  </p>
                </>
              )}
            </div>
          </div>

          {/* Кнопка редактирования */}
          <div className="flex items-center gap-2 shrink-0">
            {editing ? (
              <>
                <button
                  type="button"
                  onClick={handleSaveText}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-xs font-bold text-white transition"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Сохранить</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNickInput(profile.nickname);
                    setBioInput(profile.bio);
                    setEditing(false);
                  }}
                  className="px-3 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-zinc-300 transition"
                >
                  Отмена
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
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-zinc-200 transition"
              >
                <Edit3 className="w-3.5 h-3.5 text-purple-300" />
                <span>Редактировать</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Статистика прослушивания */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-zinc-400">
            Твоя статистика
          </h2>

          {confirmReset ? (
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-zinc-400">Сбросить счётчики?</span>
              <button
                type="button"
                onClick={() => {
                  resetStats();
                  setConfirmReset(false);
                }}
                className="px-2.5 py-1 rounded-lg bg-red-500/20 border border-red-500/40 text-[11px] font-semibold text-red-300 hover:bg-red-500/30 transition"
              >
                Да, сбросить
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2.5 py-1 rounded-lg bg-white/[0.05] text-[11px] text-zinc-400 hover:text-white transition"
              >
                Отмена
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-300 transition"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Сбросить статистику</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Часов прослушано */}
          <div className="rounded-2xl bg-[#100e18] border border-white/[0.06] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-purple-500/15 flex items-center justify-center text-purple-300">
                <Clock className="w-4 h-4" />
              </div>
              <span className="text-[10px] font-bold tracking-widest text-zinc-500">ВРЕМЯ</span>
            </div>
            <div>
              <div className="text-2xl font-extrabold text-white">{timeFormatted.main}</div>
              <div className="text-xs text-zinc-500 mt-0.5">{timeFormatted.sub}</div>
            </div>
          </div>

          {/* Треков запущено */}
          <div className="rounded-2xl bg-[#100e18] border border-white/[0.06] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-fuchsia-500/15 flex items-center justify-center text-fuchsia-300">
                <Play className="w-4 h-4" />
              </div>
              <span className="text-[10px] font-bold tracking-widest text-zinc-500">ЗАПУСКИ</span>
            </div>
            <div>
              <div className="text-2xl font-extrabold text-white">{stats.tracksStarted}</div>
              <div className="text-xs text-zinc-500 mt-0.5">Треков включено</div>
            </div>
          </div>

          {/* Дослушано до конца */}
          <div className="rounded-2xl bg-[#100e18] border border-white/[0.06] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-300">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <span className="text-[10px] font-bold tracking-widest text-zinc-500">ДО КОНЦА</span>
            </div>
            <div>
              <div className="text-2xl font-extrabold text-white">{stats.tracksCompleted}</div>
              <div className="text-xs text-zinc-500 mt-0.5">
                {completionRate}% дослушиваний
              </div>
            </div>
          </div>

          {/* Серия дней */}
          <div className="rounded-2xl bg-[#100e18] border border-white/[0.06] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 flex items-center justify-center text-amber-300">
                <Flame className="w-4 h-4" />
              </div>
              <span className="text-[10px] font-bold tracking-widest text-zinc-500">СЕРИЯ</span>
            </div>
            <div>
              <div className="text-2xl font-extrabold text-white">
                {streakDays} {streakDays === 1 ? 'день' : streakDays >= 2 && streakDays <= 4 ? 'дня' : 'дней'}
              </div>
              <div className="text-xs text-zinc-500 mt-0.5">
                Всего активных дней: {stats.activeDays.length}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Дополнительные инсайты по медиатеке */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div className="rounded-2xl bg-[#100e18] border border-white/[0.06] p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-purple-500/15 flex items-center justify-center text-purple-300 shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-zinc-500">Топ исполнитель (по истории)</div>
            <div className="text-sm font-bold text-white truncate">
              {topArtist ? `${topArtist.name} (${topArtist.count})` : 'Пока не определён'}
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-[#100e18] border border-white/[0.06] p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-pink-500/15 flex items-center justify-center text-pink-300 shrink-0">
            <Heart className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-zinc-500">Любимых треков</div>
            <div className="text-sm font-bold text-white">
              {favorites.length} в избранном
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-[#100e18] border border-white/[0.06] p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 flex items-center justify-center text-indigo-300 shrink-0">
            <Disc3 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-zinc-500">Коллекция на диске</div>
            <div className="text-sm font-bold text-white">
              {allAvailableTracks().length} треков • {playlists.length} плейлистов
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}