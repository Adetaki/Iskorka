import { ReactNode, useState } from 'react';
import { ChevronDown } from '../ui/onyx-icons';

interface CollapsibleSectionProps {
  title: string;
  subtitle?: string;
  icon: ReactNode;
  defaultOpen?: boolean;
  rightSlot?: ReactNode;
  children: ReactNode;
}

export function CollapsibleSection({
  title,
  subtitle,
  icon,
  defaultOpen = true,
  rightSlot,
  children,
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="rounded-2xl bg-[#0b0912]/80 border border-white/[0.08] overflow-hidden transition">
      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="flex items-center gap-3 min-w-0 flex-1 text-left group"
          aria-expanded={open}
        >
          <div className="w-8 h-8 rounded-xl bg-violet-500/15 border border-violet-400/30 flex items-center justify-center text-violet-300 shrink-0">
            {icon}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-white truncate group-hover:text-violet-200 transition">
              {title}
            </div>
            {subtitle && (
              <div className="text-xs text-zinc-500 truncate">{subtitle}</div>
            )}
          </div>
          <ChevronDown
            aria-hidden="true"
            className={`w-4 h-4 text-zinc-400 transition-transform duration-200 shrink-0 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>

        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>

      {open && (
        <div className="px-4 pb-4 pt-1 border-t border-white/[0.06] space-y-3">
          {children}
        </div>
      )}
    </section>
  );
}