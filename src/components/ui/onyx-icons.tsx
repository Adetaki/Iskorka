import type { ReactNode, SVGProps } from 'react';

/**
 * ONYX ICONS — кастомный набор тонколинейных иконок Iskorka.
 * Геометрия 24×24, штрих 1.4, скруглённые окончания, «ониксовые» точки-акценты.
 * Полностью заменяет lucide-react в интерфейсе, чтобы вся оболочка жила
 * в одном визуальном языке (референс: onyx thin-line icon set).
 */
export type OnyxIconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & {
  strokeWidth?: number;
};

function createIcon(node: ReactNode) {
  return function OnyxIcon({ strokeWidth = 1.4, className, ...rest }: OnyxIconProps) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
        focusable="false"
        {...rest}
      >
        {node}
      </svg>
    );
  };
}

/* ---------- Навигация ---------- */

export const Home = createIcon(
  <>
    <path d="M3.5 10.6 12 3.6l8.5 7" />
    <path d="M5.6 9.4v10.2h12.8V9.4" />
    <path d="M10 19.6v-4.4h4v4.4" />
  </>,
);

export const Search = createIcon(
  <>
    <circle cx="11" cy="11" r="6.4" />
    <path d="m15.8 15.8 4.7 4.7" />
  </>,
);

export const Library = createIcon(
  <>
    <path d="M4.4 4.6h3.1v14.8H4.4z" />
    <path d="m9.7 5.4 3-.7 3 14.6-3 .6z" />
    <path d="m17.1 5.3 2.8.7-3.6 13.7" />
  </>,
);

export const ListMusic = createIcon(
  <>
    <path d="M4 6.2h11M4 11.2h11M4 16.2h6.5" />
    <path d="M17.5 17.4V8.4l3.2-1v8.4" />
    <circle cx="16" cy="17.8" r="1.6" />
  </>,
);

export const Heart = createIcon(
  <path d="M12 20.2C6.8 16.5 4 13.4 4 9.9 4 7.2 6 5.2 8.5 5.2c1.5 0 2.8.7 3.5 1.9.7-1.2 2-1.9 3.5-1.9C18 5.2 20 7.2 20 9.9c0 3.5-2.8 6.6-8 10.3Z" />,
);

export const History = createIcon(
  <>
    <path d="M4.6 12a7.4 7.4 0 1 0 2.3-5.4L4 9.3" />
    <path d="M4 4.8v4.5h4.5" />
    <path d="M12 8v4.5l3 1.8" />
  </>,
);

export const UserRound = createIcon(
  <>
    <circle cx="12" cy="8" r="3.4" />
    <path d="M5.2 19.6c.8-3.2 3.4-5.1 6.8-5.1s6 1.9 6.8 5.1" />
  </>,
);

export const Settings = createIcon(
  <>
    <path d="M12 3.6 13.3 5.8l2.5-.2.9 2.4 2.2 1.3-.9 2.4.9 2.4-2.2 1.3-.9 2.4-2.5-.2L12 20.4l-1.3-2.2-2.5.2-.9-2.4-2.2-1.3.9-2.4-.9-2.4 2.2-1.3.9-2.4 2.5.2z" />
    <circle cx="12" cy="12" r="2.7" />
  </>,
);

export const Sparkles = createIcon(
  <>
    <path d="M10 3.5 11.4 8l4.6 1.5-4.6 1.4L10 15.5l-1.4-4.6L4 9.5l4.6-1.5z" />
    <path d="M18 14.2l.8 2.1 2.2.8-2.2.8-.8 2.1-.8-2.1-2.2-.8 2.2-.8z" />
    <circle cx="19.2" cy="5.2" r="0.7" fill="currentColor" stroke="none" />
  </>,
);

export const Moon = createIcon(
  <path d="M19.2 14.8A7.9 7.9 0 0 1 9.2 4.9a7.9 7.9 0 1 0 10 9.9Z" />,
);

export const Snowflake = createIcon(
  <>
    <path d="M12 2.8v18.4" />
    <path d="M4 7.4l16 9.2M20 7.4 4 16.6" />
    <path d="M9.4 4.2 12 6.8l2.6-2.6M9.4 19.8 12 17.2l2.6 2.6" />
    <path d="M5 10.2l3.3 1.9-1.9 3.3M19 13.8l-3.3-1.9 1.9-3.3" />
    <path d="M19 10.2l-3.3 1.9 1.9 3.3M5 13.8l3.3-1.9-1.9-3.3" />
  </>,
);

/* ---------- Транспорт ---------- */

export const Play = createIcon(<path d="M8 5.2v13.6l11-6.8z" />);
export const Pause = createIcon(
  <>
    <rect x="7.4" y="5.4" width="3.1" height="13.2" rx="1.3" fill="currentColor" stroke="none" />
    <rect x="13.5" y="5.4" width="3.1" height="13.2" rx="1.3" fill="currentColor" stroke="none" />
  </>,
);
export const SkipBack = createIcon(
  <>
    <path d="M7 5.6v12.8" />
    <path d="M18.4 6.2v11.6L9.6 12z" />
  </>,
);
export const SkipForward = createIcon(
  <>
    <path d="M17 5.6v12.8" />
    <path d="M5.6 6.2v11.6L14.4 12z" />
  </>,
);
export const Shuffle = createIcon(
  <>
    <path d="M4 7h3.3c4.4 0 5.4 10 9.7 10h3" />
    <path d="M4 17h3.3c1.6 0 2.8-1.3 3.6-2.7" />
    <path d="M13.2 8.4c.9-.9 1.9-1.4 3.1-1.4H20" />
    <path d="m17.6 4.6 2.5 2.4-2.5 2.4M17.6 14.6l2.5 2.4-2.5 2.4" />
  </>,
);
export const Repeat = createIcon(
  <>
    <path d="M5.5 9.5A3.5 3.5 0 0 1 9 6h9" />
    <path d="m15.5 3.5 3 2.5-3 2.5" />
    <path d="M18.5 14.5A3.5 3.5 0 0 1 15 18H6" />
    <path d="m8.5 15.5-3 2.5 3 2.5" />
  </>,
);
export const Repeat1 = createIcon(
  <>
    <path d="M5.5 9.5A3.5 3.5 0 0 1 9 6h9" />
    <path d="m15.5 3.5 3 2.5-3 2.5" />
    <path d="M18.5 14.5A3.5 3.5 0 0 1 15 18H6" />
    <path d="m8.5 15.5-3 2.5 3 2.5" />
    <path d="M11.2 10.4v4.2M11.2 10.4l1.4-.9" />
  </>,
);
export const Volume2 = createIcon(
  <>
    <path d="M4.5 9.5h3L11 6.2v11.6l-3.5-3.3h-3z" />
    <path d="M14.4 9.1a4.2 4.2 0 0 1 0 5.8M17 6.6a7.6 7.6 0 0 1 0 10.8" />
  </>,
);
export const VolumeX = createIcon(
  <>
    <path d="M4.5 9.5h3L11 6.2v11.6l-3.5-3.3h-3z" />
    <path d="m15 9.6 4.4 4.8M19.4 9.6 15 14.4" />
  </>,
);

/* ---------- Управление и действия ---------- */

export const ChevronLeft = createIcon(<path d="M14.6 5.5 8 12l6.6 6.5" />);
export const ChevronRight = createIcon(<path d="M9.4 5.5 16 12l-6.6 6.5" />);
export const ChevronDown = createIcon(<path d="M5.5 9.4 12 16l6.5-6.6" />);
export const ArrowLeft = createIcon(
  <>
    <path d="M19.5 12h-15" />
    <path d="m9.5 6.5-6 5.5 6 5.5" />
  </>,
);
export const ArrowUp = createIcon(
  <>
    <path d="M12 19.5v-15" />
    <path d="m6.5 9.5 5.5-6 5.5 6" />
  </>,
);
export const ArrowDown = createIcon(
  <>
    <path d="M12 4.5v15" />
    <path d="m6.5 14.5 5.5 6 5.5-6" />
  </>,
);
export const Minus = createIcon(<path d="M5 12h14" />);
export const Plus = createIcon(<path d="M12 5v14M5 12h14" />);
export const X = createIcon(<path d="M6 6l12 12M18 6 6 18" />);
export const Check = createIcon(<path d="M5 12.6 9.8 17.4 19 7.6" />);
export const Square = createIcon(<rect x="5.5" y="5.5" width="13" height="13" rx="1.6" />);
export const Circle = createIcon(<circle cx="12" cy="12" r="8" />);
export const MoreHorizontal = createIcon(
  <>
    <circle cx="5.5" cy="12" r="1.15" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.15" fill="currentColor" stroke="none" />
    <circle cx="18.5" cy="12" r="1.15" fill="currentColor" stroke="none" />
  </>,
);
export const GripVertical = createIcon(
  <>
    <circle cx="9" cy="6" r="1" fill="currentColor" stroke="none" />
    <circle cx="15" cy="6" r="1" fill="currentColor" stroke="none" />
    <circle cx="9" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="15" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="9" cy="18" r="1" fill="currentColor" stroke="none" />
    <circle cx="15" cy="18" r="1" fill="currentColor" stroke="none" />
  </>,
);
export const Loader2 = createIcon(
  <>
    <path d="M20 12a8 8 0 1 1-2.4-5.7" />
    <path d="M20 4.6v4.2h-4.2" opacity="0.55" />
  </>,
);
export const RotateCw = createIcon(
  <>
    <path d="M20 12a8 8 0 1 1-2.4-5.7" />
    <path d="M20 4.5v4h-4" />
  </>,
);
export const RotateCcw = createIcon(
  <>
    <path d="M4 12a8 8 0 1 0 2.4-5.7" />
    <path d="M4 4.5v4h4" />
  </>,
);
export const RefreshCw = createIcon(
  <>
    <path d="M20 5v4.4h-4.4" />
    <path d="M19.6 9.4A8 8 0 0 0 5 8" />
    <path d="M4 19v-4.4h4.4" />
    <path d="M4.4 14.6A8 8 0 0 0 19 16" />
  </>,
);

/* ---------- Медиатека и треки ---------- */

export const Music = createIcon(
  <>
    <path d="M9 18V6l10-2v12" />
    <circle cx="6.8" cy="18" r="2.2" />
    <circle cx="16.8" cy="16" r="2.2" />
    <path d="M9 10l10-2" opacity="0.45" />
  </>,
);
export const Music2 = createIcon(
  <>
    <path d="M8 17V5l9 2v10" />
    <circle cx="6" cy="17.4" r="2" />
    <circle cx="15" cy="17.4" r="2" />
  </>,
);
export const Disc3 = createIcon(
  <>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="2.1" />
    <path d="M12 4a8 8 0 0 1 8 8" opacity="0.55" />
    <path d="M8.2 15.8a5.4 5.4 0 0 0 7.6 0" opacity="0.5" />
  </>,
);
export const Download = createIcon(
  <>
    <path d="M12 4v11M7.8 11.2 12 15.4l4.2-4.2" />
    <path d="M5 19.5h14" />
  </>,
);
export const ListPlus = createIcon(
  <>
    <path d="M4 6.2h10M4 11.2h10M4 16.2h6" />
    <path d="M17.2 11.6v6.8M13.8 15h6.8" />
  </>,
);
export const ListEnd = createIcon(
  <>
    <path d="M4 6.2h13M4 11.2h13M4 16.2h7.5" />
    <path d="M18 11.8v8M15.4 17.2 18 19.8l2.6-2.6" />
  </>,
);
export const ListX = createIcon(
  <>
    <path d="M4 6.2h11M4 11.2h8M4 16.2h7" />
    <path d="m15.4 13.4 5 5M20.4 13.4l-5 5" />
  </>,
);
export const Lock = createIcon(
  <>
    <rect x="5.5" y="10.4" width="13" height="9.2" rx="2" />
    <path d="M8.5 10.4V8a3.5 3.5 0 0 1 7 0v2.4" />
    <circle cx="12" cy="15" r="1" fill="currentColor" stroke="none" />
  </>,
);
export const Copy = createIcon(
  <>
    <rect x="9" y="9" width="10.2" height="10.2" rx="1.8" />
    <path d="M5.6 15V5.6H15" />
  </>,
);
export const Mic2 = createIcon(
  <>
    <rect x="9.2" y="3.6" width="5.6" height="9.2" rx="2.8" />
    <path d="M6 11.5a6 6 0 0 0 12 0M12 17.5v3M9 20.5h6" />
  </>,
);
export const MicVocal = Mic2;
export const Gauge = createIcon(
  <>
    <path d="M4.5 16.5a8 8 0 1 1 15 0" />
    <path d="m12 13.6 3.8-3.8" />
    <circle cx="12" cy="13.6" r="1" fill="currentColor" stroke="none" />
  </>,
);
export const Timer = createIcon(
  <>
    <circle cx="12" cy="13.4" r="6.8" />
    <path d="M12 9.4v4l2.4 1.8M9.5 3.6h5M12 3.6v3" />
  </>,
);
export const SlidersHorizontal = createIcon(
  <>
    <path d="M4 7h8.2M17.2 7H20M4 12h2.2M11.2 12H20M4 17h8.2M17.2 17H20" />
    <circle cx="14.7" cy="7" r="2" />
    <circle cx="8.7" cy="12" r="2" />
    <circle cx="14.7" cy="17" r="2" />
  </>,
);
export const Waves = createIcon(
  <>
    <path d="M3.6 8.4c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2" />
    <path d="M3.6 13c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2" />
    <path d="M3.6 17.6c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2" />
  </>,
);
export const Radio = createIcon(
  <>
    <circle cx="12" cy="12" r="1.8" />
    <path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4" />
    <path d="M5 4.9a10 10 0 0 0 0 14.2M19 4.9a10 10 0 0 1 0 14.2" opacity="0.45" />
  </>,
);

/* ---------- Профиль и статистика ---------- */

export const Clock = createIcon(
  <>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 7.4V12l3 1.8" />
  </>,
);
export const Clock3 = Clock;
export const Flame = createIcon(
  <path d="M12 3.6c.4 3.5 4.6 4.5 4.6 9.1a4.6 4.6 0 0 1-9.2 0c0-2 1-3 1.7-4.3.4 1.5 1.4 2 2 2 .4-2.4-.3-4.5.9-6.8Z" />,
);
export const CheckCircle2 = createIcon(
  <>
    <circle cx="12" cy="12" r="8" />
    <path d="m8.2 12.3 2.7 2.7 4.9-5.4" />
  </>,
);
export const AlertCircle = createIcon(
  <>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 8v4.6" />
    <circle cx="12" cy="15.8" r="0.8" fill="currentColor" stroke="none" />
  </>,
);
export const Info = createIcon(
  <>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 11v5" />
    <circle cx="12" cy="7.8" r="0.8" fill="currentColor" stroke="none" />
  </>,
);
export const Camera = createIcon(
  <>
    <path d="M4.5 8h3l1.3-2.2h6.4L16.5 8h3v10.4h-15z" />
    <circle cx="12" cy="12.8" r="3" />
  </>,
);
export const ImagePlus = createIcon(
  <>
    <rect x="4" y="5" width="16" height="14" rx="2" />
    <circle cx="8.6" cy="9.6" r="1.2" />
    <path d="m4.5 16 4-4 3 3 2.5-2.5 5 4.5" />
  </>,
);
export const Edit3 = createIcon(
  <>
    <path d="m4.5 19.5 1-4L15.7 5.3l3 3L8.5 18.5z" />
    <path d="m14 7 3 3" />
  </>,
);
export const Trash2 = createIcon(
  <>
    <path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l.8 12.2h9.4L17.5 7" />
    <path d="M10 11v4.6M14 11v4.6" />
  </>,
);
export const Save = createIcon(
  <>
    <path d="M5 4.5h11l3 3v12H5z" />
    <path d="M8 4.5v5h7v-5M8 19.5v-6h8v6" />
  </>,
);
export const Languages = createIcon(
  <>
    <path d="M4 5.6h8M8 3.6v2M10.6 5.6c-.8 3.7-3 6.3-6.6 7.5" />
    <path d="M6 8.5c1 2 2.6 3.4 4.8 4.2" />
    <path d="m13 19.5 3.9-9 3.9 9M14.4 16.5h5" />
  </>,
);

/* ---------- Сеть, система, настройки ---------- */

export const Globe = createIcon(
  <>
    <circle cx="12" cy="12" r="8" />
    <path d="M4 12h16" />
    <path d="M12 4c2.5 2.5 3.5 5 3.5 8s-1 5.5-3.5 8c-2.5-2.5-3.5-5-3.5-8s1-5.5 3.5-8Z" />
  </>,
);
export const Shield = createIcon(
  <path d="M12 3.5 19 6v5.5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />,
);
export const ShieldAlert = createIcon(
  <>
    <path d="M12 3.5 19 6v5.5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
    <path d="M12 8v4.2" />
    <circle cx="12" cy="15" r="0.8" fill="currentColor" stroke="none" />
  </>,
);
export const Wifi = createIcon(
  <>
    <path d="M3.6 9.5a12 12 0 0 1 16.8 0M6.6 13a7.8 7.8 0 0 1 10.8 0M9.5 16.2a3.8 3.8 0 0 1 5 0" />
    <circle cx="12" cy="19.2" r="0.9" fill="currentColor" stroke="none" />
  </>,
);
export const WifiOff = createIcon(
  <>
    <path d="M4 4l16 16" />
    <path d="M8.3 10.3a10 10 0 0 1 8.9.3M9.5 16.2a3.8 3.8 0 0 1 5 0" />
    <circle cx="12" cy="19.2" r="0.9" fill="currentColor" stroke="none" />
  </>,
);
export const Send = createIcon(
  <>
    <path d="M20.5 3.5 3.5 10.2l6.7 2.1 2.1 6.7z" />
    <path d="m10.2 12.3 4.5-4.5" />
  </>,
);
export const ExternalLink = createIcon(
  <>
    <path d="M13.5 4.5h6v6M19.5 4.5 11 13" />
    <path d="M9 6.5H5.5v12h12V15" />
  </>,
);
export const Activity = createIcon(<path d="M3.5 12.5h4l2.5-7 4 13 2.5-6h4" />);
export const HardDrive = createIcon(
  <>
    <path d="M4.5 14.5 6.5 6h11l2 8.5v3.5h-15z" />
    <path d="M4.5 14.5h15" />
    <circle cx="8" cy="16.3" r="0.8" fill="currentColor" stroke="none" />
    <circle cx="11" cy="16.3" r="0.8" fill="currentColor" stroke="none" />
  </>,
);
export const HardDriveDownload = createIcon(
  <>
    <path d="M4.5 14.5 6.5 6h11l2 8.5v3.5h-15z" />
    <path d="M4.5 14.5h15M12 8v4M10 10.2l2 2 2-2" />
  </>,
);
export const Boxes = createIcon(
  <>
    <path d="M12 3.5 16.5 6v5L12 13.5 7.5 11V6z" />
    <path d="M7.5 11 3.5 13.5v4.8L8 20.5l4-2.2M16.5 11l4 2.5v4.8L16 20.5l-4-2.2M12 13.5v4.8" />
  </>,
);
export const FileText = createIcon(
  <>
    <path d="M6 3.5h8l4 4v13H6z" />
    <path d="M14 3.5v4h4M9 12h6M9 15.5h6M9 8.5h2.6" />
  </>,
);
export const FolderPlus = createIcon(
  <>
    <path d="M3.5 6.5h6l1.8 2h9.2v10h-17z" />
    <path d="M12 11v5M9.5 13.5h5" />
  </>,
);
export const FolderOpen = createIcon(
  <>
    <path d="M3.5 6.5h6l1.8 2h7.7v2.3" />
    <path d="M3.5 18l2-6h15l-2 6z" />
  </>,
);
export const Palette = createIcon(
  <>
    <path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.5 0 2-1 1.3-2-.6-1 .2-2 1.3-2h2A4.5 4.5 0 0 0 20.5 12 8.5 8.5 0 0 0 12 3.5Z" />
    <circle cx="8.2" cy="9.2" r="0.9" fill="currentColor" stroke="none" />
    <circle cx="12" cy="7.2" r="0.9" fill="currentColor" stroke="none" />
    <circle cx="15.8" cy="9.2" r="0.9" fill="currentColor" stroke="none" />
    <circle cx="8" cy="13.4" r="0.9" fill="currentColor" stroke="none" />
  </>,
);
export const Droplets = createIcon(
  <>
    <path d="M12 3.5c3 4 5.5 6.5 5.5 9.5a5.5 5.5 0 0 1-11 0c0-3 2.5-5.5 5.5-9.5Z" />
    <path d="M9.2 13.4a2.9 2.9 0 0 0 2.4 2.8" opacity="0.55" />
  </>,
);
export const Hexagon = createIcon(
  <path d="M12 3.2 19.2 7.4v9.2L12 20.8 4.8 16.6V7.4z" />,
);
export const Layers = createIcon(
  <>
    <path d="M12 3.5 20 8l-8 4.5L4 8z" />
    <path d="m4 12 8 4.5 8-4.5M4 16l8 4.5 8-4.5" />
  </>,
);
export const Crown = createIcon(
  <>
    <path d="M4 17.5h16M4.5 7l4 3.2L12 5l3.5 5.2 4-3.2-1.4 8H5.9z" />
  </>,
);
export const CheckSquare = createIcon(
  <>
    <rect x="4.5" y="4.5" width="15" height="15" rx="2.5" />
    <path d="m8.2 12.2 2.6 2.6 4.9-5.4" />
  </>,
);
export const PanelLeftClose = createIcon(
  <>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
    <path d="M9.5 4.8v14.4M16.2 9.4 13.6 12l2.6 2.6" />
  </>,
);
export const PanelLeftOpen = createIcon(
  <>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
    <path d="M9.5 4.8v14.4M13.6 9.4 16.2 12l-2.6 2.6" />
  </>,
);
export const Maximize2 = createIcon(
  <path d="M9 4.5H4.5V9M15 4.5h4.5V9M9 19.5H4.5V15M15 19.5h4.5V15" />,
);
export const AlignLeft = createIcon(
  <path d="M4 6h16M4 10.2h11M4 14.4h16M4 18.6h9" />,
);
