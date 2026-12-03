const CACHE_LIMIT_KEY = 'iskorka_cache_limit_mb_v1';
const DEFAULT_CACHE_LIMIT_MB = 1024;

export function loadSavedCacheLimitMb(): number {
  try {
    const raw = localStorage.getItem(CACHE_LIMIT_KEY);
    if (!raw) return DEFAULT_CACHE_LIMIT_MB;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return DEFAULT_CACHE_LIMIT_MB;
    }
    return parsed;
  } catch {
    return DEFAULT_CACHE_LIMIT_MB;
  }
}

export function saveCacheLimitMb(limitMb: number): void {
  try {
    if (!Number.isFinite(limitMb) || limitMb <= 0) return;
    localStorage.setItem(CACHE_LIMIT_KEY, String(limitMb));
  } catch {
    // игнорируем ошибки хранилища
  }
}