import { useEffect, useRef } from 'react';

/**
 * Финишный атмосферный слой интерфейса:
 *  - мелкое «плёночное» зерно поверх всех поверхностей (единая фактура стекла/металла/мата);
 *  - мягкий блик, следующий за курсором (эффект живого стекла и шлифованного металла).
 * Слой декоративный, не перехватывает события и не влияет на доступность.
 * Позиция курсора пишется в CSS-переменные --fx/--fy через rAF-троттлинг.
 */
export function FinishAtmosphere() {
  const lightRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let raf = 0;
    let x = window.innerWidth / 2;
    let y = 140;

    const flush = () => {
      raf = 0;
      const el = lightRef.current;
      if (el) {
        el.style.setProperty('--fx', `${x.toFixed(1)}px`);
        el.style.setProperty('--fy', `${y.toFixed(1)}px`);
      }
    };

    const onMove = (event: PointerEvent) => {
      x = event.clientX;
      y = event.clientY;
      if (!raf) raf = window.requestAnimationFrame(flush);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <>
      <div className="onyx-grain" aria-hidden="true" />
      <div ref={lightRef} className="onyx-cursor-light" aria-hidden="true" />
    </>
  );
}
