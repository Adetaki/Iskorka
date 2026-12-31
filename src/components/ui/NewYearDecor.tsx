import { CSSProperties, useMemo } from 'react';

/**
 * Новогодние украшения десктопного интерфейса: гирлянда под топбаром,
 * ёлочные шары, морозные снежинки-кристаллы и лёгкий снегопад.
 * Слой декоративный (aria-hidden) и не перехватывает клики.
 */

const BULB_TONES = ['gold', 'ice', 'warm', 'rose'] as const;
const BAUBLE_TONES = ['gold', 'berry', 'ice', 'accent'] as const;

interface SnowParticle {
  left: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
  opacity: number;
}

function pseudoRandom(seed: number): number {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function buildSnow(): SnowParticle[] {
  return Array.from({ length: 24 }, (_, index) => {
    const r1 = pseudoRandom(index + 1);
    const r2 = pseudoRandom(index + 31);
    const r3 = pseudoRandom(index + 67);
    const r4 = pseudoRandom(index + 101);
    const r5 = pseudoRandom(index + 149);
    return {
      left: 2 + r1 * 96,
      size: 2 + r2 * 2.6,
      duration: 15 + r3 * 14,
      delay: -(r4 * 28),
      drift: (r5 - 0.5) * 90,
      opacity: 0.22 + r2 * 0.42,
    };
  });
}

function OrnamentFlake({ className }: { className?: string }) {
  const angles = [0, 60, 120, 180, 240, 300];
  return (
    <svg className={className} viewBox="-50 -50 100 100" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round">
        {angles.map((angle) => (
          <g key={angle} transform={`rotate(${angle})`}>
            <path d="M0 0V-44" />
            <path d="M0 -17 9.5 -26.5M0 -17-9.5 -26.5" />
            <path d="M0 -29 7.5 -36.5M0 -29-7.5 -36.5" />
            <circle cx="0" cy="-44" r="2.3" fill="currentColor" stroke="none" />
            <circle cx="9.5" cy="-26.5" r="1.2" fill="currentColor" stroke="none" />
            <circle cx="-9.5" cy="-26.5" r="1.2" fill="currentColor" stroke="none" />
          </g>
        ))}
        <circle r="6" />
        <path d="M0-4.6 4 2.3H-4Z" fill="currentColor" stroke="none" />
      </g>
    </svg>
  );
}

export function NewYearDecor({ showBaubles = true }: { showBaubles?: boolean }) {
  const snow = useMemo(buildSnow, []);
  const bulbs = useMemo(() => Array.from({ length: 19 }, (_, i) => i), []);
  const baubles = useMemo(
    () => [
      { drop: 12, size: 11, tone: BAUBLE_TONES[0], delay: '-0.4s' },
      { drop: 26, size: 15, tone: BAUBLE_TONES[1], delay: '-1.7s' },
      { drop: 8, size: 9, tone: BAUBLE_TONES[2], delay: '-0.9s' },
      { drop: 22, size: 13, tone: BAUBLE_TONES[3], delay: '-2.3s' },
      { drop: 14, size: 10, tone: BAUBLE_TONES[0], delay: '-1.2s' },
    ],
    [],
  );

  return (
    <div className="ny-decor" aria-hidden="true">
      <div className="ny-glow ny-glow--gold" />
      <div className="ny-glow ny-glow--ice" />

      <OrnamentFlake className="ny-flake ny-flake--a" />
      <OrnamentFlake className="ny-flake ny-flake--b" />
      <OrnamentFlake className="ny-flake ny-flake--c" />

      <div className="ny-garland">
        <span className="ny-garland-wire" />
        {bulbs.map((index) => {
          const drop = 6 + Math.abs(Math.sin(index * 0.62)) * 8;
          const tone = BULB_TONES[index % BULB_TONES.length];
          const style: CSSProperties & Record<string, string> = {
            '--ny-drop': `${drop.toFixed(1)}px`,
            animationDelay: `${((index * 0.37) % 3.4).toFixed(2)}s`,
          };
          return <i key={index} className={`ny-bulb ny-bulb--${tone}`} style={style} />;
        })}
      </div>

      {showBaubles && (
        <div className="ny-baubles">
          {baubles.map((bauble, index) => {
            const style = {
              animationDelay: bauble.delay,
              '--ny-drop': `${bauble.drop}px`,
              '--ny-size': `${bauble.size}px`,
            } as CSSProperties;
            return <span key={index} className={`ny-bauble ny-bauble--${bauble.tone}`} style={style} />;
          })}
        </div>
      )}

      <div className="ny-snow">
        {snow.map((particle, index) => {
          const style = {
            left: `${particle.left.toFixed(2)}%`,
            width: `${particle.size.toFixed(2)}px`,
            height: `${particle.size.toFixed(2)}px`,
            opacity: particle.opacity,
            animationDuration: `${particle.duration.toFixed(2)}s`,
            animationDelay: `${particle.delay.toFixed(2)}s`,
            ['--ny-drift' as string]: `${particle.drift.toFixed(1)}px`,
          } as CSSProperties;
          return <i key={index} className="ny-snow-particle" style={style} />;
        })}
      </div>
    </div>
  );
}
