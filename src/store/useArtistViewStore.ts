import { create } from 'zustand';

interface ArtistViewState {
  artist: string | null;
  open: (artist: string) => void;
  close: () => void;
}

/** Глобальный вид «страница исполнителя»: открывается из любой строки трека. */
export const useArtistViewStore = create<ArtistViewState>((set) => ({
  artist: null,
  open: (artist) => set({ artist: artist?.trim() || null }),
  close: () => set({ artist: null }),
}));
