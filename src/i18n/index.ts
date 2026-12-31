import { create } from 'zustand';
import { LANGUAGES, LanguageCode, TRANSLATIONS } from './translations';

const LANGUAGE_STORAGE_KEY = 'iskorka_language_v1';

export function detectLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY) as LanguageCode | null;
    if (saved && LANGUAGES.some((l) => l.code === saved)) return saved;
  } catch {
    // игнорируем ошибки хранилища
  }

  const candidates = [
    typeof navigator !== 'undefined' ? navigator.language : 'ru',
    ...(typeof navigator !== 'undefined' && Array.isArray(navigator.languages)
      ? navigator.languages
      : []),
  ];

  for (const raw of candidates) {
    const code = (raw || '').toLowerCase();
    if (code.startsWith('ru')) return 'ru';
    if (code.startsWith('uk')) return 'uk';
    if (code.startsWith('es')) return 'es';
    if (code.startsWith('en')) return 'en';
  }
  return 'ru';
}

export function translate(
  language: LanguageCode,
  key: string,
  vars?: Record<string, string | number>
): string {
  const dict = TRANSLATIONS[language] ?? TRANSLATIONS.ru;
  let text = dict[key] ?? TRANSLATIONS.ru[key] ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.split(`{${name}}`).join(String(value));
    }
  }
  return text;
}

function applyLanguageToDom(language: LanguageCode) {
  try {
    document.documentElement.setAttribute('lang', language);
  } catch {
    // игнорируем
  }
}

interface I18nState {
  language: LanguageCode;
  setLanguage: (language: LanguageCode) => void;
}

const initialLanguage = detectLanguage();
applyLanguageToDom(initialLanguage);

export const useI18n = create<I18nState>((set) => ({
  language: initialLanguage,
  setLanguage: (language) => {
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // игнорируем ошибки хранилища
    }
    applyLanguageToDom(language);
    set({ language });
  },
}));

export type TranslateFn = (key: string, vars?: Record<string, string | number>) => string;

export function useT(): TranslateFn {
  const language = useI18n((s) => s.language);
  return (key, vars) => translate(language, key, vars);
}

export { LANGUAGES };
export type { LanguageCode };
