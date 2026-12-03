import { invoke } from '@tauri-apps/api/core';

const ZAPRET_DIR_KEY = 'iskorka_zapret_dir_v1';
const ZAPRET_STRATEGY_KEY = 'iskorka_zapret_active_strategy_v1';

export interface SavedZapretConfig {
  zapretDir: string;
  strategyName: string;
}

export interface ZapretQuickStartResponse {
  zapret_dir: string;
  active_strategy: string | null;
  soundcloud_reachable: boolean;
  message: string;
}

export function getSavedZapretConfig(): SavedZapretConfig {
  try {
    return {
      zapretDir: localStorage.getItem(ZAPRET_DIR_KEY) || '',
      strategyName: localStorage.getItem(ZAPRET_STRATEGY_KEY) || '',
    };
  } catch {
    return { zapretDir: '', strategyName: '' };
  }
}

export function saveZapretConfig(zapretDir: string, strategyName?: string | null) {
  try {
    if (zapretDir) {
      localStorage.setItem(ZAPRET_DIR_KEY, zapretDir);
    }
    if (strategyName) {
      localStorage.setItem(ZAPRET_STRATEGY_KEY, strategyName);
    }
  } catch {
    // игнорируем ошибки хранилища
  }
}

export async function startSavedZapretStrategyApi(
  zapretDir: string,
  strategyName: string
): Promise<ZapretQuickStartResponse> {
  return invoke<ZapretQuickStartResponse>('start_saved_zapret_strategy', {
    zapretDir,
    strategyName,
  });
}