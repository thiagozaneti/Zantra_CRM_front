export type PrintMode = 'agent' | 'browser';

export const PRINT_MODE_KEY = 'zantra_print_mode';

export function getPrintMode(): PrintMode {
  try {
    if (localStorage.getItem(PRINT_MODE_KEY) === 'browser') return 'browser';
  } catch {
    // Keep the original mode when browser storage is unavailable.
  }
  return 'agent';
}

export function savePrintMode(mode: PrintMode) {
  localStorage.setItem(PRINT_MODE_KEY, mode);
}
