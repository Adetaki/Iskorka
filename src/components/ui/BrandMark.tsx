import { useId } from 'react';

interface BrandMarkProps {
  className?: string;
  /** Тонкая орбита и точки вокруг искры: для крупных размеров. */
  detailed?: boolean;
}

/**
 * Фирменный знак Искорки: четырёхлучевая искра с градиентом, мягким
 * свечением и маленькой искрой-спутником. Рисуется инлайном, поэтому
 * наследует размер и остаётся чётким на любом экране.
 */
export function BrandMark({ className = 'w-6 h-6', detailed = false }: BrandMarkProps) {
  const rawId = useId();
  const id = `brand-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden>
      <defs>
        <linearGradient
          id={`${id}-spark`}
          x1="5"
          y1="28"
          x2="27"
          y2="4"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#6d4fd4" />
          <stop offset="0.52" stopColor="#a78bfa" />
          <stop offset="1" stopColor="#f5f0ff" />
        </linearGradient>
        <linearGradient
          id={`${id}-small`}
          x1="21"
          y1="13"
          x2="29"
          y2="5"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#a78bfa" />
          <stop offset="1" stopColor="#efe9ff" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#a78bfa" stopOpacity="0.5" />
          <stop offset="0.55" stopColor="#7c5cd6" stopOpacity="0.16" />
          <stop offset="1" stopColor="#7c5cd6" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="16" cy="16" r="15.5" fill={`url(#${id}-glow)`} />

      {detailed && (
        <>
          <ellipse
            cx="16"
            cy="16"
            rx="13.6"
            ry="5.6"
            transform="rotate(-26 16 16)"
            stroke="#cbb9ff"
            strokeOpacity="0.24"
            strokeWidth="0.65"
          />
          <circle cx="27.2" cy="11.4" r="0.9" fill="#d9ccff" opacity="0.75" />
          <circle cx="4.9" cy="20.9" r="0.7" fill="#bfaeff" opacity="0.5" />
        </>
      )}

      <path
        d="M16 3.1 Q17.7 13 26.9 16 Q17.7 19 16 28.9 Q14.3 19 5.1 16 Q14.3 13 16 3.1 Z"
        fill={`url(#${id}-spark)`}
      />
      <path
        d="M25 5.4 Q25.8 8.2 28.5 9.1 Q25.8 10 25 12.8 Q24.2 10 21.5 9.1 Q24.2 8.2 25 5.4 Z"
        fill={`url(#${id}-small)`}
        opacity="0.94"
      />
    </svg>
  );
}
