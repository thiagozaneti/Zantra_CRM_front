export type InstallPromptEvent = Event & {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

type InstallState = { prompt: InstallPromptEvent | null; installed: boolean };
let state: InstallState = { prompt: null, installed: false };
const listeners = new Set<() => void>();

function update(next: InstallState) {
  state = next;
  listeners.forEach((listener) => listener());
}

export function captureInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    update({ prompt: event as InstallPromptEvent, installed: false });
  });
  window.addEventListener('appinstalled', () => update({ prompt: null, installed: true }));
}

export function subscribeInstallPrompt(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const getInstallState = () => state;

export function takeInstallPrompt() {
  const prompt = state.prompt;
  if (prompt) update({ ...state, prompt: null });
  return prompt;
}
