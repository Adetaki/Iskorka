import heroImg from '../../assets/mascot/twilight-hero.webp';
import chibiImg from '../../assets/mascot/twilight-chibi.webp';
import sitImg from '../../assets/mascot/twilight-sit.webp';

export type MascotPose = 'hero' | 'chibi' | 'sit';

const POSES: Record<MascotPose, string> = {
  hero: heroImg,
  chibi: chibiImg,
  sit: sitImg,
};

interface TwilightMascotProps {
  pose?: MascotPose;
  className?: string;
  float?: boolean;
  glow?: boolean;
}

/**
 * Маскот Iskorka — Сумеречная Искорка (Twilight Sparkle).
 * Прозрачные fan-векторы, тонируются только свечением темы вокруг,
 * поэтому одинаково читаются во всех палитрах.
 */
export function TwilightMascot({
  pose = 'hero',
  className = '',
  float = true,
  glow = true,
}: TwilightMascotProps) {
  return (
    <span
      aria-hidden
      className={`onyx-mascot ${float ? 'onyx-mascot--float' : ''} ${glow ? 'onyx-mascot--glow' : ''} ${className}`}
    >
      <img src={POSES[pose]} alt="" draggable={false} />
    </span>
  );
}
