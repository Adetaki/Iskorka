import { useRef, useState } from 'react';
import { X } from './onyx-icons';
import twilightImg from '../../assets/twilight-peek.jpg';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useT } from '../../i18n';

const PHRASE_KEYS = [
  'twilight.phrase1',
  'twilight.phrase2',
  'twilight.phrase3',
  'twilight.phrase4',
  'twilight.phrase5',
  'twilight.phrase6',
  'twilight.phrase7',
  'twilight.phrase8',
  'twilight.phrase9',
  'twilight.phrase10',
  'twilight.phrase11',
  'twilight.phrase12',
];

export function TwilightPeek() {
  const t = useT();
  const { twilightVisible, setTwilightVisible } = useLibraryStore();
  const [phraseKey, setPhraseKey] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  if (!twilightVisible) return null;

  const handleBoop = () => {
    const next = PHRASE_KEYS[Math.floor(Math.random() * PHRASE_KEYS.length)];
    setPhraseKey(next);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setPhraseKey(null), 3500);
  };

  return (
    <div className="twilight-peek">
      {phraseKey && (
        <div className="twilight-peek-bubble">{t(phraseKey)}</div>
      )}

      <div className="twilight-peek-wrap">
        <button
          type="button"
          onClick={() => setTwilightVisible(false)}
          title={t('twilight.hide')}
          className="twilight-peek-close"
        >
          <X className="w-3 h-3" />
        </button>

        <button
          type="button"
          onClick={handleBoop}
          title={t('twilight.boop')}
          className="twilight-peek-orb"
        >
          <img src={twilightImg} alt="Iskorka mascot" />
        </button>
      </div>
    </div>
  );
}
