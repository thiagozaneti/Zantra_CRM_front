import { isDesktop } from './desktop';

export type PrintMode = 'agent' | 'browser' | 'native';

export const PRINT_MODE_KEY = 'zantra_print_mode';

export function getPrintMode(): PrintMode {
  try {
    const mode = localStorage.getItem(PRINT_MODE_KEY);
    if (mode === 'agent' || mode === 'browser') return mode;
    if (mode === 'native' && isDesktop()) return mode;
  } catch {
    // Keep the original mode when browser storage is unavailable.
  }
  if (isDesktop()) return 'native';
  return 'agent';
}

export function savePrintMode(mode: PrintMode) {
  if (!['agent', 'browser', 'native'].includes(mode)) throw new Error('Modo inválido.');
  if (mode === 'native' && !isDesktop()) throw new Error('Modo indisponível.');
  localStorage.setItem(PRINT_MODE_KEY, mode);
}
