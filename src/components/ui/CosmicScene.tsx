/**
 * Космическая сцена для hero-баннеров: мягкие облака, орбиты и сияющая
 * четырёхлучевая звезда. Чистый SVG/CSS — без растровых картинок и без
 * ярких неоновых цветов.
 */
interface CosmicSceneProps {
  className?: string;
}

export function CosmicScene({ className }: CosmicSceneProps) {
  return (
    <svg
      viewBox="0 0 800 420"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      aria-hidden
      focusable="false"
    >
      <defs>
        <radialGradient id="cosmic-halo" cx="72%" cy="50%" r="55%">
          <stop offset="0%" stopColor="#c9b8ff" stopOpacity="0.42" />
          <stop offset="45%" stopColor="#7c5cd6" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#2a1a5e" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="cosmic-star" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#8b6df0" />
          <stop offset="55%" stopColor="#c9b8ff" />
          <stop offset="100%" stopColor="#f4efff" />
        </linearGradient>
        <linearGradient id="cosmic-cloud-a" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#8d6fea" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#4d359e" stopOpacity="0.35" />
        </linearGradient>
        <linearGradient id="cosmic-cloud-b" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#b29cf5" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#5a3fbf" stopOpacity="0.3" />
        </linearGradient>
        <filter id="cosmic-blur" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="18" />
        </filter>
        <filter id="cosmic-glow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="9" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <rect width="800" height="420" fill="url(#cosmic-halo)" />

      {/* Звёздная пыль */}
      <g fill="#f2eeff">
        <circle cx="126" cy="92" r="1.4" opacity="0.55" />
        <circle cx="214" cy="176" r="1.1" opacity="0.4" />
        <circle cx="318" cy="64" r="1.3" opacity="0.5" />
        <circle cx="392" cy="292" r="1.1" opacity="0.35" />
        <circle cx="468" cy="58" r="1.5" opacity="0.6" />
        <circle cx="514" cy="352" r="1.2" opacity="0.4" />
        <circle cx="702" cy="94" r="1.4" opacity="0.55" />
        <circle cx="758" cy="206" r="1.1" opacity="0.45" />
        <circle cx="662" cy="332" r="1.3" opacity="0.4" />
        <circle cx="576" cy="132" r="1" opacity="0.5" />
      </g>

      {/* Облака */}
      <g filter="url(#cosmic-blur)">
        <ellipse cx="706" cy="354" rx="166" ry="58" fill="url(#cosmic-cloud-a)" />
        <ellipse cx="566" cy="386" rx="160" ry="52" fill="url(#cosmic-cloud-b)" />
        <ellipse cx="760" cy="236" rx="112" ry="46" fill="url(#cosmic-cloud-b)" opacity="0.85" />
        <ellipse cx="642" cy="112" rx="126" ry="42" fill="url(#cosmic-cloud-a)" opacity="0.55" />
        <ellipse cx="464" cy="398" rx="128" ry="42" fill="url(#cosmic-cloud-a)" opacity="0.6" />
      </g>

      {/* Орбиты */}
      <g fill="none" stroke="#c9b8ff">
        <ellipse
          cx="590"
          cy="210"
          rx="158"
          ry="50"
          transform="rotate(-22 590 210)"
          strokeOpacity="0.32"
          strokeWidth="1.3"
        />
        <ellipse
          cx="590"
          cy="210"
          rx="118"
          ry="34"
          transform="rotate(-22 590 210)"
          strokeOpacity="0.16"
          strokeWidth="1"
        />
      </g>
      <circle cx="438" cy="264" r="3" fill="#e9e1ff" opacity="0.85" />
      <circle cx="748" cy="158" r="2.4" fill="#d8ccff" opacity="0.8" />

      {/* Главная звезда */}
      <g filter="url(#cosmic-glow)">
        <path
          d="M590 66 C600 154 646 200 734 210 C646 220 600 266 590 354 C580 266 534 220 446 210 C534 200 580 154 590 66 Z"
          fill="url(#cosmic-star)"
        />
        <path
          d="M590 112 C596 168 628 198 684 206 C628 214 596 242 590 300 C584 242 552 214 496 206 C552 198 584 168 590 112 Z"
          fill="#ffffff"
          opacity="0.2"
        />
      </g>

      {/* Маленькие искры */}
      <path
        d="M470 92 Q474 106 488 110 Q474 114 470 128 Q466 114 452 110 Q466 106 470 92 Z"
        fill="#e9e1ff"
        opacity="0.8"
      />
      <path
        d="M742 280 Q745 291 756 294 Q745 297 742 308 Q739 297 728 294 Q739 291 742 280 Z"
        fill="#d8ccff"
        opacity="0.6"
      />
      <path
        d="M352 44 Q354.4 53 363 55.4 Q354.4 57.8 352 67 Q349.6 57.8 341 55.4 Q349.6 53 352 44 Z"
        fill="#e9e1ff"
        opacity="0.45"
      />
    </svg>
  );
}
