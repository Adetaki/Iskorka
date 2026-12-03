import { useState } from 'react';
import { X } from 'lucide-react';
import twilightImg from '../../assets/twilight-peek.jpg';
import { useLibraryStore } from '../../store/useLibraryStore';

const PHRASES = [
  'Этот трек звучит просто волшебно! ✨',
  'Ты нашёл секретный режим Искорки!',
  'Моя волна настроена на твой вайб 💜',
  'Никаких блокировок, только чистый звук!',
  'Отличный вкус в музыке~',
];

export function TwilightPeek() {
  const { twilightVisible, setTwilightVisible } = useLibraryStore();
  const [phrase, setPhrase] = useState<string | null>(null);

  if (!twilightVisible) return null;

  const handleBoop = () => {
    const next = PHRASES[Math.floor(Math.random() * PHRASES.length)];
    setPhrase(next);
    setTimeout(() => setPhrase(null), 3500);
  };

  return (
    <div className="fixed right-6 bottom-24 z-30 flex items-center gap-3 select-none">
      {phrase && (
        <div className="px-3.5 py-2 rounded-2xl rounded-br-sm bg-[#191528]/95 border border-purple-500/40 text-xs text-purple-200 shadow-xl backdrop-blur-md max-w-[210px]">
          {phrase}
        </div>
      )}

      <div className="relative group">
        <button
          onClick={() => setTwilightVisible(false)}
          title="Спрятать"
          className="opacity-0 group-hover:opacity-100 absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#1a1629] border border-white/15 text-zinc-400 hover:text-white flex items-center justify-center transition z-10"
        >
          <X className="w-3 h-3" />
        </button>

        <button
          onClick={handleBoop}
          title="Тыкни Искорку ✨"
          className="w-16 h-16 rounded-full p-[2px] bg-gradient-to-tr from-purple-600 via-fuchsia-500 to-indigo-400 shadow-[0_0_24px_rgba(168,85,247,0.5)] hover:scale-105 active:scale-95 transition focus:outline-none overflow-hidden"
        >
          <img
            src={twilightImg}
            alt="Iskorka"
            className="w-full h-full object-cover rounded-full"
          />
        </button>
      </div>
    </div>
  );
}