import { invoke } from '@tauri-apps/api/core';

export interface CiadpiStatus {
  running: boolean;
  port: number;
  preset: string;
  extra_args: string;
  auto_start: boolean;
  proxy_url: string;
  last_error: string | null;
}

export interface CiadpiPreset {
  id: string;
  labelKey: string;
  descriptionKey: string;
}

export const CIADPI_PRESETS: CiadpiPreset[] = [
  {
    id: 'soft',
    labelKey: 'ciadpi.soft.label',
    descriptionKey: 'ciadpi.soft.desc',
  },
  {
    id: 'default',
    labelKey: 'ciadpi.default.label',
    descriptionKey: 'ciadpi.default.desc',
  },
  {
    id: 'aggressive',
    labelKey: 'ciadpi.aggressive.label',
    descriptionKey: 'ciadpi.aggressive.desc',
  },
  {
    id: 'custom',
    labelKey: 'ciadpi.custom.label',
    descriptionKey: 'ciadpi.custom.desc',
  },
];

export async function getCiadpiConfig(): Promise<CiadpiStatus> {
  return await invoke('get_ciadpi_config');
}

export async function setCiadpiConfig(
  port: number,
  preset: string,
  extraArgs: string,
  autoStart: boolean
): Promise<CiadpiStatus> {
  return await invoke('set_ciadpi_config', {
    port,
    preset,
    extraArgs,
    autoStart,
  });
}

export async function startCiadpi(): Promise<CiadpiStatus> {
  return await invoke('start_ciadpi');
}

export async function stopCiadpi(): Promise<CiadpiStatus> {
  return await invoke('stop_ciadpi_process');
}

export async function getCiadpiStatus(): Promise<CiadpiStatus> {
  return await invoke('ciadpi_status');
}
