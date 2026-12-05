import { afterEach, expect, it, vi } from 'vitest';
import { api, request } from '../lib/api';

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

it('usa cookies, não lê tokens antigos e renova uma vez para requisições simultâneas', async () => {
  localStorage.setItem('zantra_token', 'legado');
  let renewed = false;
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    expect(init.credentials).toBe('same-origin');
    expect(new Headers(init.headers).has('Authorization')).toBe(false);
    if (url === '/api/auth/web/refresh') {
      expect(init.body).toBeUndefined();
      await new Promise((resolve) => setTimeout(resolve, 10));
      renewed = true;
      return new Response(null, { status: 204 });
    }
    if (renewed) return Response.json({ ok: true });
    return Response.json({ code: 'AUTH_REQUIRED' }, { status: 401 });
  });
  vi.stubGlobal('fetch', fetchMock);
  expect(await Promise.all([request('/stock'), request('/products')])).toEqual([{ ok: true }, { ok: true }]);
  expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/web/refresh')).toHaveLength(1);
});

it('não tenta renovar credenciais inválidas nem senha atual incorreta', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ error: 'Credenciais inválidas' }, { status: 401 }))
    .mockResolvedValueOnce(Response.json({ error: 'Senha atual incorreta' }, { status: 401 }));
  vi.stubGlobal('fetch', fetchMock);
  await expect(api.login('operador', 'incorreta')).rejects.toThrow('Credenciais inválidas');
  await expect(api.changePassword({ currentPassword: 'incorreta' })).rejects.toThrow('Senha atual incorreta');
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/auth/web/login', '/api/auth/change-password']);
});
