import { useMemo } from 'react';
import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Minus, Square, X } from 'lucide-react';

export function Titlebar() {
  const appWindow = useMemo(() => {
    if (!isTauri()) return null;
    try {
      return getCurrentWindow();
    } catch {
      return null;
    }
  }, []);

  if (!appWindow) return null;

  return (
    <div
      data-tauri-drag-region
      className="h-9 bg-[#09080f] border-b border-white/[0.06] px-4 flex items-center justify-between select-none shrink-0"
    >
      <span
        data-tauri-drag-region
        className="text-xs font-semibold tracking-wider text-zinc-400"
      >
        ISKORKA
      </span>

      <div className="flex items-center gap-1">
        <button
          onClick={() => appWindow.minimize()}
          className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => appWindow.toggleMaximize()}
          className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition"
        >
          <Square className="w-3 h-3" />
        </button>
        <button
          onClick={() => appWindow.close()}
          className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-rose-500/80 transition"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}