import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import InstallBanner from '../components/InstallBanner';
import UpdateAvailable from '../components/UpdateAvailable';
import { captureInstallPrompt, takeInstallPrompt } from '../lib/installPrompt';

function displayMode(standalone: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches: standalone, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
}

beforeAll(captureInstallPrompt);
beforeEach(() => {
  displayMode(false);
  vi.stubGlobal('isSecureContext', true);
});
afterEach(() => {
  cleanup();
  takeInstallPrompt();
  sessionStorage.removeItem('zantra_install_banner_hidden');
  vi.unstubAllGlobals();
});

it('apresenta um caminho de instalação quando o prompt não está disponível', () => {
  render(<InstallBanner />);
  fireEvent.click(screen.getByRole('button', { name: 'Instalar aplicativo' }));
  expect(screen.getByRole('status').textContent).toContain('Chrome ou Microsoft Edge');
});

it('não oferece instalação em janela standalone', () => {
  displayMode(true);
  render(<InstallBanner />);
  expect(screen.queryByRole('button', { name: 'Instalar aplicativo' })).toBeNull();
});

it('respeita Agora não durante a sessão', () => {
  const view = render(<InstallBanner />);
  fireEvent.click(screen.getByRole('button', { name: 'Agora não' }));
  view.unmount();
  render(<InstallBanner />);
  expect(screen.queryByRole('button', { name: 'Instalar aplicativo' })).toBeNull();
});

it('usa o prompt nativo uma única vez e oculta a opção após appinstalled', async () => {
  const prompt = vi.fn().mockResolvedValue(undefined);
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt, userChoice: Promise.resolve({ outcome: 'accepted' }),
  });
  expect(window.dispatchEvent(event)).toBe(false);
  render(<InstallBanner />);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Instalar aplicativo' })));
  expect(prompt).toHaveBeenCalledTimes(1);
  expect(takeInstallPrompt()).toBeNull();
  act(() => { window.dispatchEvent(new Event('appinstalled')); });
  expect(screen.queryByRole('button', { name: 'Instalar aplicativo' })).toBeNull();
  expect(screen.getByRole('status').textContent).toContain('RPCC SYS instalado');
});

it('detecta novo build sem credenciais e avisa sem recarregar automaticamente', async () => {
  vi.stubGlobal('__ZANTRA_BUILD_ID__', 'build-atual');
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ version: 'novo-build' }) });
  vi.stubGlobal('fetch', fetchMock);
  render(<UpdateAvailable />);
  expect(await screen.findByRole('button', { name: 'Atualizar aplicativo' })).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledWith('/version.json', expect.objectContaining({ cache: 'no-store', credentials: 'omit' }));
});
