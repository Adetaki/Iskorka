import { useMemo, useRef } from 'react';
import {
  Play,
  Heart,
  Music,
  Loader2,
  ListMusic,
  Library,
  Moon,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Search,
  Radio,
} from '../components/ui/onyx-icons';
import { PageId, Track } from '../types/track';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useT } from '../i18n';
import { TwilightMascot } from '../components/ui/TwilightMascot';

interface ShelfCard {
  id: string;
  title: string;
  subtitle: string;
  cover?: string | null;
  gradient?: string;
  glowColor?: string;
  waterIcon?: 'heart' | 'library' | 'moon' | 'playlist';
  onPlay: () => void;
  onOpen: () => void;
}

interface ShelfProps {
  title: string;
  hudIndex: string;
  hudCode: string;
  count?: number;
  onSeeAll?: () => void;
  children: React.ReactNode;
}

function Shelf({ title, hudIndex, hudCode, count, onSeeAll, children }: ShelfProps) {
  const t = useT();
  const rowRef = useRef<HTMLDivElement | null>(null);

  const scroll = (direction: -1 | 1) => {
    rowRef.current?.scrollBy({ left: direction * 560, behavior: 'smooth' });
  };

  return (
    <section className="shelf space-y-3.5">
      <div className="shelf-head flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="shelf-kicker">
            <span className="hud-label hud-label--dim">{hudIndex}</span>
            <span className="hud-rule-line" aria-hidden />
            <span className="hud-label">{hudCode}</span>
            {typeof count === 'number' && (
              <span className="shelf-count">[{String(count).padStart(2, '0')}]</span>
            )}
          </div>
          <h2 className="shelf-title">{title}</h2>
        </div>
        <div className="shelf-tools flex items-center gap-2">
          {onSeeAll && (
            <button type="button" onClick={onSeeAll} className="shelf-link">
              {t('home.seeAll')}
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button type="button" onClick={() => scroll(-1)} aria-label="←" className="shelf-arrow">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => scroll(1)} aria-label="→" className="shelf-arrow">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        ref={rowRef}
        className="shelf-row flex gap-4 overflow-x-auto iskorka-scroll-x pb-1 -mx-1 px-1 scroll-smooth"
      >
        {children}
      </div>
    </section>
  );
}

function MediaCard({ card, index }: { card: ShelfCard; index: number }) {
  return (
    <div className="group relative w-[176px] shrink-0 iskorka-card media-card rounded-[22px]">
      <button type="button" onClick={card.onOpen} className="block w-full text-left">
        <div
          className="iskorka-card-art media-card-art relative aspect-square rounded-[22px] overflow-hidden border border-white/[0.08] bg-[#0d0d12] shadow-[0_14px_34px_-20px_rgba(0,0,0,0.95)]"
          style={!card.cover && card.gradient ? { background: card.gradient } : undefined}
        >
          {card.cover ? (
            <img
              src={card.cover}
              alt={card.title}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
            />
          ) : (
            <>
              {card.glowColor && (
                <span
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: `radial-gradient(circle at 78% 20%, ${card.glowColor}, transparent 66%)`,
                  }}
                />
              )}
              <span className="absolute right-3.5 top-3 text-white/[0.16] group-hover:text-white/[0.24] transition-colors">
                {card.waterIcon === 'heart' && <Heart className="w-11 h-11 fill-current" />}
                {card.waterIcon === 'library' && <Library className="w-11 h-11" />}
                {card.waterIcon === 'moon' && <Moon className="w-11 h-11 fill-current" />}
                {card.waterIcon === 'playlist' && <ListMusic className="w-11 h-11" />}
                {!card.waterIcon && <Music className="w-11 h-11" />}
              </span>
            </>
          )}

          <span className="media-card-index hud-label">{String(index + 1).padStart(2, '0')}</span>
          <span className="media-card-glare" aria-hidden />
          <span className="media-card-scan" aria-hidden />
          <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors" />

          <span
            role="button"
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation();
              card.onPlay();
            }}
            className="media-card-play absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full flex items-center justify-center opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200"
          >
            <Play className="w-4 h-4 fill-current ml-0.5" />
          </span>
        </div>

        <div className="mt-2.5 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-white truncate leading-tight">
              {card.title}
            </div>
            <div className="text-[11px] text-[var(--iskorka-muted)] truncate mt-1">{card.subtitle}</div>
          </div>
          <span className="media-card-tick" aria-hidden />
        </div>
      </button>
    </div>
  );
}

export function HomePage({ onNavigate }: { onNavigate: (p: PageId) => void }) {
  const t = useT();
  const {
    favorites,
    playlists,
    deletedPlaylistIds,
    playlistCovers,
    savedTracksMeta,
    allAvailableTracks,
  } = useLibraryStore();

  const { history, currentTrack, playTrack, startMyWave, isWaveLoading } = usePlayerStore();

  const availableTracks = useMemo(() => allAvailableTracks(), [allAvailableTracks]);

  const visiblePlaylists = useMemo(
    () => playlists.filter((p) => !deletedPlaylistIds.includes(p.id)),
    [playlists, deletedPlaylistIds]
  );

  const recentTracks = useMemo(() => {
    const seen = new Set<string>();
    const list: Track[] = [];
    for (const entry of history) {
      if (!seen.has(entry.track.id)) {
        seen.add(entry.track.id);
        list.push(entry.track);
      }
      if (list.length >= 10) break;
    }
    return list;
  }, [history]);

  const recentCards = useMemo<ShelfCard[]>(() => {
    const cards: ShelfCard[] = recentTracks.map((track) => ({
      id: track.id,
      title: track.title,
      subtitle: track.artist,
      cover: track.artwork_url,
      onOpen: () => void playTrack(track, recentTracks),
      onPlay: () => void playTrack(track, recentTracks),
    }));

    // Дополняем ленту плейлистами, если истории ещё мало.
    for (const pl of visiblePlaylists) {
      if (cards.length >= 8) break;
      const plTracks = pl.track_ids
        .map((id) => savedTracksMeta[id] || availableTracks.find((tr) => tr.id === id))
        .filter((tr): tr is Track => Boolean(tr));
      cards.push({
        id: `recent-${pl.id}`,
        title: pl.name,
        subtitle: `${t('home.playlist')} · ${pl.track_ids.length} ${t('nav.tracksCount')}`,
        cover: playlistCovers[pl.id] ?? plTracks[0]?.artwork_url ?? null,
        gradient: 'linear-gradient(135deg, #2a2538 0%, #15131d 56%, #0a090e 100%)',
        glowColor: 'rgba(var(--iskorka-accent-rgb), 0.32)',
        waterIcon: 'playlist',
        onOpen: () => onNavigate('playlists'),
        onPlay: () => {
          if (plTracks.length > 0) void playTrack(plTracks[0], plTracks);
          else onNavigate('playlists');
        },
      });
    }

    if (cards.length === 0) {
      cards.push({
        id: 'recent-empty',
        title: t('home.findMusic'),
        subtitle: t('home.historyEmptyText'),
        waterIcon: 'library',
        gradient: 'linear-gradient(135deg, #25222f 0%, #15131c 56%, #0a090d 100%)',
        glowColor: 'rgba(var(--iskorka-accent-rgb), 0.28)',
        onOpen: () => onNavigate('ether'),
        onPlay: () => onNavigate('ether'),
      });
    }

    return cards;
  }, [
    recentTracks,
    visiblePlaylists,
    savedTracksMeta,
    availableTracks,
    playlistCovers,
    playTrack,
    onNavigate,
    t,
  ]);

  const forYouCards = useMemo<ShelfCard[]>(() => {
    const playlistTracks = (trackIds: string[]) =>
      trackIds
        .map((id) => savedTracksMeta[id] || availableTracks.find((tr) => tr.id === id))
        .filter((tr): tr is Track => Boolean(tr));

    const favTracks = availableTracks.filter((tr) => favorites.includes(tr.id));

    const cards: ShelfCard[] = [
      {
        id: 'fav-mix',
        title: t('home.favMix'),
        subtitle: `${t('home.playlist')} · ${favorites.length} ${t('nav.tracksCount')}`,
        cover: favTracks[0]?.artwork_url ?? null,
        gradient: 'linear-gradient(135deg, #2e283f 0%, #171520 55%, #0b0a10 100%)',
        glowColor: 'rgba(var(--iskorka-accent-rgb), 0.34)',
        waterIcon: 'heart',
        onPlay: () => {
          if (favTracks.length > 0) void playTrack(favTracks[0], favTracks);
          else onNavigate('favorites');
        },
        onOpen: () => onNavigate('favorites'),
      },
      {
        id: 'iskra-wave',
        title: t('nav.wave'),
        subtitle: t('home.personalMix'),
        cover: currentTrack?.artwork_url ?? null,
        gradient: 'linear-gradient(135deg, #282c3d 0%, #151823 56%, #0a0b10 100%)',
        glowColor: 'rgba(var(--iskorka-accent-2-rgb), 0.34)',
        waterIcon: 'moon',
        onPlay: () => void startMyWave(),
        onOpen: () => void startMyWave(),
      },
      {
        id: 'local-lib',
        title: t('home.myLibrary'),
        subtitle: `${t('home.local')} · ${availableTracks.length} ${t('nav.tracksCount')}`,
        cover: availableTracks[0]?.artwork_url ?? null,
        gradient: 'linear-gradient(135deg, #2a2638 0%, #16141e 56%, #0a090e 100%)',
        glowColor: 'rgba(var(--iskorka-accent-rgb), 0.3)',
        waterIcon: 'library',
        onPlay: () => {
          if (availableTracks.length > 0) void playTrack(availableTracks[0], availableTracks);
          else onNavigate('library');
        },
        onOpen: () => onNavigate('library'),
      },
      ...visiblePlaylists.slice(0, 4).map((pl, idx): ShelfCard => {
        const plTracks = playlistTracks(pl.track_ids);
        const palettes = [
          { gradient: 'linear-gradient(135deg, #2c273c 0%, #16141f 56%, #0a090e 100%)', glow: 'rgba(var(--iskorka-accent-rgb), 0.32)' },
          { gradient: 'linear-gradient(135deg, #272b3b 0%, #141720 56%, #090a0f 100%)', glow: 'rgba(var(--iskorka-accent-2-rgb), 0.3)' },
          { gradient: 'linear-gradient(135deg, #2e2836 0%, #17141c 56%, #0b090d 100%)', glow: 'rgba(var(--iskorka-accent-rgb), 0.26)' },
          { gradient: 'linear-gradient(135deg, #232936 0%, #13161e 56%, #080a0e 100%)', glow: 'rgba(var(--iskorka-accent-2-rgb), 0.26)' },
        ];
        const style = palettes[idx % palettes.length];
        return {
          id: pl.id,
          title: pl.name,
          subtitle: `${t('home.playlist')} · ${pl.track_ids.length} ${t('nav.tracksCount')}`,
          cover: playlistCovers[pl.id] ?? plTracks[0]?.artwork_url ?? null,
          gradient: style.gradient,
          glowColor: style.glow,
          waterIcon: 'playlist',
          onPlay: () => {
            if (plTracks.length > 0) void playTrack(plTracks[0], plTracks);
            else onNavigate('playlists');
          },
          onOpen: () => onNavigate('playlists'),
        };
      }),
    ];

    return cards;
  }, [
    favorites,
    savedTracksMeta,
    availableTracks,
    currentTrack,
    visiblePlaylists,
    playlistCovers,
    startMyWave,
    playTrack,
    onNavigate,
    t,
  ]);

  const heroTitle = t('home.heroTitle');
  const heroSplit = heroTitle.indexOf(' ');
  const heroLineOne = heroSplit > 0 ? heroTitle.slice(0, heroSplit) : heroTitle;
  const heroLineTwo = heroSplit > 0 ? heroTitle.slice(heroSplit + 1) : '';

  const handleHeroPlay = () => {
    if (recentTracks.length > 0) {
      void playTrack(recentTracks[0], recentTracks);
    } else if (availableTracks.length > 0) {
      void playTrack(availableTracks[0], availableTracks);
    } else {
      void startMyWave();
    }
  };

  return (
    <div className="onyx-home space-y-8 pb-8">
      {/* Editorial hero: крупная типографика, маскот-арт, dot-matrix HUD */}
      <section className="app-hero onyx-hero relative overflow-hidden rounded-[28px] min-h-[300px] md:min-h-[332px]">
        <span className="onyx-hero-grid" aria-hidden />
        <span className="onyx-hero-orb onyx-hero-orb--a" aria-hidden />
        <span className="onyx-hero-orb onyx-hero-orb--b" aria-hidden />
        <div className="onyx-hero-art" aria-hidden>
          <span className="onyx-hero-dots" />
          <span className="onyx-hero-ring" />
          <TwilightMascot pose="hero" className="onyx-hero-mascot" />
        </div>

        <div className="relative z-10 flex h-full flex-col justify-center px-7 md:px-10 py-8 max-w-[640px]">
          <div className="onyx-hero-kicker">
            <span className="hud-label">ISKORKA · AUDIO OS</span>
            <span className="hud-rule-line" aria-hidden />
            <span className="hud-label hud-label--dim">EST. 2025</span>
            <span className="onyx-dotmatrix" aria-hidden />
          </div>

          <h1 className="app-hero-title onyx-hero-title">
            <span className="onyx-hero-title-line">{heroLineOne}</span>
            {heroLineTwo && (
              <span className="onyx-hero-title-line onyx-hero-title-line--accent">{heroLineTwo}</span>
            )}
          </h1>

          <p className="app-hero-sub onyx-hero-sub">{t('home.heroSubtitle')}</p>

          <div className="onyx-hero-actions">
            <button type="button" onClick={handleHeroPlay} className="app-cta onyx-cta">
              <Play className="w-4 h-4" />
              {t('home.listenPlaylist')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ether')}
              className="onyx-ghost-btn"
            >
              <Search className="w-4 h-4" />
              {t('home.findMusic')}
            </button>
          </div>

          <div className="onyx-hero-meta">
            <span className="onyx-meta-chip">
              <span className="onyx-meta-value">{String(availableTracks.length).padStart(2, '0')}</span>
              <span className="hud-label hud-label--dim">{t('nav.tracksCount')}</span>
            </span>
            <span className="onyx-meta-chip">
              <span className="onyx-meta-value">{String(favorites.length).padStart(2, '0')}</span>
              <span className="hud-label hud-label--dim">{t('nav.favorites')}</span>
            </span>
            <span className="onyx-meta-chip onyx-meta-chip--live">
              <Radio className="w-3.5 h-3.5" />
              <span className="hud-label">SC · LIVE SEARCH</span>
            </span>
          </div>
        </div>
      </section>

      <Shelf
        title={t('home.recent')}
        hudIndex="01"
        hudCode="RECENT / HISTORY"
        count={recentCards.length}
        onSeeAll={() => onNavigate('history')}
      >
        {recentCards.map((card, idx) => (
          <MediaCard key={card.id} card={card} index={idx} />
        ))}
      </Shelf>

      <Shelf
        title={t('home.forYou')}
        hudIndex="02"
        hudCode="CURATED / FOR YOU"
        count={forYouCards.length}
        onSeeAll={() => onNavigate('library')}
      >
        {forYouCards.map((card, idx) => (
          <MediaCard key={card.id} card={card} index={idx} />
        ))}
      </Shelf>

      <section className="app-wave-card onyx-wave-card relative overflow-hidden rounded-[24px] p-6 md:p-7 flex flex-col sm:flex-row sm:items-center gap-5">
        <span className="onyx-wave-bars" aria-hidden>
          {Array.from({ length: 28 }).map((_, i) => (
            <i key={i} style={{ height: `${18 + ((i * 37) % 60)}%` }} />
          ))}
        </span>
        <div className="relative z-10 flex items-center gap-4 min-w-0 flex-1">
          <span className="onyx-wave-icon">
            <Sparkles className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <div className="onyx-hero-kicker mb-1.5">
              <span className="hud-label hud-label--dim">PERSONAL WAVE</span>
              <span className="hud-rule-line" aria-hidden />
              <span className="hud-label">AI · MIX</span>
            </div>
            <div className="text-[19px] font-bold text-[var(--iskorka-text)] tracking-tight">
              {t('nav.wave')}
            </div>
            <div className="text-[13px] text-[var(--iskorka-muted)] mt-1.5">
              {t('home.personalMix')}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void startMyWave()}
          disabled={isWaveLoading}
          className="app-cta onyx-cta relative z-10 self-start sm:self-auto disabled:opacity-60"
        >
          {isWaveLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Play className="w-4 h-4" />
          )}
          {t('home.listen')}
        </button>
      </section>
    </div>
  );
}
