import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import UpdateAvailable from '../components/UpdateAvailable';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('detecta novo build sem credenciais e avisa sem recarregar automaticamente', async () => {
  vi.stubGlobal('__ZANTRA_BUILD_ID__', 'build-atual');
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ version: 'novo-build' }) });
  vi.stubGlobal('fetch', fetchMock);
  render(<UpdateAvailable />);
  expect(await screen.findByRole('button', { name: 'Atualizar aplicativo' })).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledWith('/version.json', expect.objectContaining({ cache: 'no-store', credentials: 'omit' }));
});
