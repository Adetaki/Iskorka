import { create } from 'zustand';

export type PremiumPlan = 'trial' | 'lifetime' | null;

const PREMIUM_STORAGE_KEY = 'iskorka_premium_v1';
const TRIAL_DAYS = 7;

/** Приветственный код этой сборки. Активация локальная и не требует сети. */
export const PREMIUM_WELCOME_CODE = 'ISKORKA-PREMIUM';
const VALID_CODES = new Set([PREMIUM_WELCOME_CODE, 'ISKORKA-RELEASE']);

interface PersistedPremium {
  plan: PremiumPlan;
  activatedAt: number | null;
  expiresAt: number | null;
}

interface PremiumState extends PersistedPremium {
  activateWithCode: (code: string) => { ok: boolean; reason?: 'invalid' | 'already_active' };
  startTrial: () => { ok: boolean; reason?: 'already_active' | 'trial_used' };
  deactivate: () => void;
  isActive: () => boolean;
}

function loadPremium(): PersistedPremium {
  try {
    const raw = localStorage.getItem(PREMIUM_STORAGE_KEY);
    if (!raw) return { plan: null, activatedAt: null, expiresAt: null };
    const parsed = JSON.parse(raw) as Partial<PersistedPremium>;
    const plan: PremiumPlan =
      parsed.plan === 'trial' || parsed.plan === 'lifetime' ? parsed.plan : null;
    return {
      plan,
      activatedAt: typeof parsed.activatedAt === 'number' ? parsed.activatedAt : null,
      expiresAt: typeof parsed.expiresAt === 'number' ? parsed.expiresAt : null,
    };
  } catch {
    return { plan: null, activatedAt: null, expiresAt: null };
  }
}

function persistPremium(state: PersistedPremium) {
  try {
    localStorage.setItem(PREMIUM_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // хранилище недоступно — пасс просто не сохранится между запусками
  }
}

function trialUsed(): boolean {
  try {
    return localStorage.getItem('iskorka_premium_trial_used') === 'true';
  } catch {
    return false;
  }
}

function markTrialUsed() {
  try {
    localStorage.setItem('iskorka_premium_trial_used', 'true');
  } catch {
    // игнорируем
  }
}

export function isPremiumActive(state: Pick<PersistedPremium, 'plan' | 'expiresAt'>): boolean {
  if (!state.plan) return false;
  if (state.expiresAt === null) return true;
  return state.expiresAt > Date.now();
}

const initial = loadPremium();

export const usePremiumStore = create<PremiumState>((set, get) => ({
  ...initial,

  activateWithCode: (rawCode) => {
    const code = rawCode.trim().toUpperCase().replace(/\s+/g, '');
    if (!VALID_CODES.has(code)) {
      return { ok: false, reason: 'invalid' };
    }
    if (isPremiumActive(get())) {
      return { ok: false, reason: 'already_active' };
    }
    const next: PersistedPremium = {
      plan: 'lifetime',
      activatedAt: Date.now(),
      expiresAt: null,
    };
    persistPremium(next);
    set(next);
    return { ok: true };
  },

  startTrial: () => {
    if (isPremiumActive(get())) return { ok: false, reason: 'already_active' };
    if (trialUsed()) return { ok: false, reason: 'trial_used' };
    const now = Date.now();
    const next: PersistedPremium = {
      plan: 'trial',
      activatedAt: now,
      expiresAt: now + TRIAL_DAYS * 24 * 60 * 60 * 1000,
    };
    markTrialUsed();
    persistPremium(next);
    set(next);
    return { ok: true };
  },

  deactivate: () => {
    const next: PersistedPremium = { plan: null, activatedAt: null, expiresAt: null };
    persistPremium(next);
    set(next);
  },

  isActive: () => isPremiumActive(get()),
}));

export function premiumTrialDays(): number {
  return TRIAL_DAYS;
}
