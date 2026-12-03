import { useEffect, useRef } from 'react';

export interface ContextMenuItem {
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
  divider?: boolean;
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
}

export function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = () => onClose();
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('click', handleClick);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('click', handleClick);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [onClose]);

  // Не даём меню вылезти за края экрана
  const safeX = Math.min(x, window.innerWidth - 230);
  const safeY = Math.min(y, window.innerHeight - items.length * 38 - 20);

  return (
    <div
      ref={menuRef}
      style={{ top: safeY, left: safeX }}
      onClick={(e) => e.stopPropagation()}
      className="fixed z-50 w-56 rounded-2xl bg-[#151221]/95 backdrop-blur-xl border border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.75)] p-1.5 animate-in fade-in zoom-in-95 duration-100"
    >
      {items.map((item, idx) => (
        <div key={idx}>
          {item.divider && <div className="my-1 h-px bg-white/5" />}
          <button
            onClick={() => {
              item.onClick();
              onClose();
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-left transition ${
              item.danger
                ? 'text-red-400 hover:bg-red-500/15'
                : 'text-zinc-200 hover:bg-purple-600/20 hover:text-white'
            }`}
          >
            {item.icon && <span className="text-purple-400 shrink-0">{item.icon}</span>}
            <span className="truncate">{item.label}</span>
          </button>
        </div>
      ))}
    </div>
  );
}