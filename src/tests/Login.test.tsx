import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { api, ApiError } from '../lib/api';
import Login from '../pages/Login';

vi.mock('../lib/api', async (original) => ({
  ...await original<typeof import('../lib/api')>(),
  api: { login: vi.fn(), logout: vi.fn(), getMe: vi.fn(), getWorkLocations: vi.fn(), confirmWorkLocation: vi.fn() },
}));

const user = { id: 'ana', name: 'Ana', workLocationConfirmed: false };
const bar = { id: 'bar', name: 'Bar Bocha', allowsSale: true };
const kitchen = { id: 'kitchen', name: 'Cozinha', allowsSale: false };

function renderLogin() {
  return render(<AuthProvider><MemoryRouter initialEntries={['/login']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes><Route path="/login" element={<Login/>}/><Route path="/" element={<h1>Área interna</h1>}/></Routes>
  </MemoryRouter></AuthProvider>);
}

afterEach(() => { cleanup(); localStorage.clear(); vi.resetAllMocks(); });

it('pede o local depois das credenciais e espera a confirmação do servidor', async () => {
  vi.mocked(api.getMe).mockRejectedValue(new ApiError('Sem sessão', 401));
  vi.mocked(api.login).mockResolvedValue({ user });
  vi.mocked(api.getWorkLocations).mockResolvedValue({ locations: [bar, kitchen] });
  vi.mocked(api.confirmWorkLocation).mockResolvedValue({ workLocation: bar, workLocationConfirmed: true });
  renderLogin();
  fireEvent.change(await screen.findByLabelText('E-mail ou usuário'), { target: { value: 'ana' } });
  expect(screen.getByText('RPCC SYS')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'senha' } });
  fireEvent.click(screen.getByRole('button', { name: 'Entrar no Zantra' }));
  const location = await screen.findByLabelText('Em qual local você está trabalhando?');
  expect(screen.queryByText('Área interna')).toBeNull();
  fireEvent.change(location, { target: { value: 'bar' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar local e entrar' }));
  expect(await screen.findByText('Área interna')).toBeTruthy();
  expect(api.confirmWorkLocation).toHaveBeenCalledWith('bar');
});

it('não bloqueia uma conta sem locais de trabalho', async () => {
  vi.mocked(api.getMe).mockResolvedValue(user);
  vi.mocked(api.getWorkLocations).mockResolvedValue({ locations: [] });
  vi.mocked(api.confirmWorkLocation).mockResolvedValue({ workLocation: null, workLocationConfirmed: true });
  renderLogin();
  fireEvent.click(await screen.findByRole('button', { name: 'Continuar sem local' }));
  await waitFor(() => expect(api.confirmWorkLocation).toHaveBeenCalledWith(null));
  expect(await screen.findByText('Área interna')).toBeTruthy();
});
