import { useEffect, useRef } from 'react';
import { equalizerEngine } from '../../store/player/equalizer';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useThemeStore } from '../../store/useThemeStore';

interface SpectrumProps {
  bars?: number;
}

/**
 * Живой спектр частот. Когда граф эквалайзера ещё не подключён к аудио,
 * рисует мягкую псевдо-огибающую, чтобы индикатор не выглядел мёртвым.
 */
export function Spectrum({ bars = 14 }: SpectrumProps) {
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const reduceMotion = useThemeStore((s) => s.ui.reduceMotion);
  const refs = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    if (reduceMotion) {
      for (let i = 0; i < bars; i++) {
        const el = refs.current[i];
        if (el) el.style.transform = 'scaleY(0.22)';
      }
      return;
    }

    let raf = 0;
    let phase = 0;

    const tick = () => {
      phase += 0.085;
      const real = isPlaying ? equalizerEngine.sampleSpectrum(bars) : null;
      // Если анализатор подключён, но данных нет (тихий/«испорченный» источник),
      // не показываем мёртвую линию — переключаемся на псевдо-огибающую.
      const realAlive = real !== null && Math.max(...real) > 0.2;
      for (let i = 0; i < bars; i++) {
        const el = refs.current[i];
        if (!el) continue;
        let v: number;
        if (real && realAlive) {
          v = real[i];
        } else if (isPlaying) {
          const a = Math.abs(Math.sin(phase * (0.65 + (i % 5) * 0.21) + i * 0.85));
          const b = Math.abs(Math.sin(phase * 1.7 + i * 1.9));
          v = 0.16 + 0.55 * a * (0.55 + 0.45 * b);
        } else {
          v = 0.12;
        }
        el.style.transform = `scaleY(${v.toFixed(3)})`;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [bars, isPlaying, reduceMotion]);

  return (
    <div className="flex items-end gap-[2px] h-5 w-14 shrink-0" aria-hidden>
      {Array.from({ length: bars }).map((_, i) => (
        <span
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          style={{
            height: '100%',
            transformOrigin: 'bottom',
            background:
              'linear-gradient(to top, rgba(var(--iskorka-accent-rgb), 0.95), rgba(var(--iskorka-accent-2-rgb), 0.7))',
          }}
          className="flex-1 rounded-sm will-change-transform"
        />
      ))}
    </div>
  );
}
