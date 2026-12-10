import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Materials from '../pages/Materials';
import { materialsApi } from '../lib/materialsApi';

const mocks = vi.hoisted(() => ({
  user: { workLocation: { id: 'deposito' }, permissions: ['materials:view', 'materials:transfer'] },
  toast: vi.fn(),
}));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('../components/Toast', () => ({ useToast: () => ({ showToast: mocks.toast }) }));
vi.mock('../components/ConfirmDialog', () => ({ useConfirm: () => ({ confirm: vi.fn(), prompt: vi.fn() }) }));
vi.mock('../lib/materialsApi', () => ({
  materialsApi: { options: vi.fn(), movements: vi.fn(), available: vi.fn(), move: vi.fn() },
}));

const material = { id: 'luva', name: 'Luva de limpeza', code: 'L001', unit: 'un' };
const capabilities = { acceptsEntry: true, allowsConsumption: true, allowsTransferDestination: true, allowsTransferOrigin: true };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.user.permissions = ['materials:view', 'materials:transfer'];
  vi.mocked(materialsApi.options).mockResolvedValue({
    locations: [{ id: 'deposito', name: 'Depósito', ...capabilities }, { id: 'bar', name: 'Bar Bocha', ...capabilities }],
    materials: [material], units: [{ symbol: 'un', label: 'Unidade' }],
  });
  vi.mocked(materialsApi.available).mockResolvedValue([{ materialId: 'luva', quantity: '8' }]);
  vi.mocked(materialsApi.movements).mockResolvedValue({ data: [], pagination: { page: 1, pages: 1, total: 0 } });
});
afterEach(cleanup);

it('usa a origem da sessão e envia destino digitado e motivo, sem ID de destino', async () => {
  render(<Materials section="transfers"/>);
  const add = await screen.findByRole<HTMLButtonElement>('button', { name: 'Nova transferência' });
  await waitFor(() => expect(add.disabled).toBe(false));
  fireEvent.click(add);
  expect(screen.getByLabelText<HTMLSelectElement>('Local de origem').value).toBe('deposito');
  await screen.findByRole('option', { name: 'L001 — Luva de limpeza' });
  fireEvent.change(screen.getByLabelText('Material', { exact: true }), { target: { value: 'luva' } });
  expect(screen.getByText('8 un')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Tipo de destino'), { target: { value: 'free' } });
  fireEvent.change(screen.getByLabelText('Destino informado'), { target: { value: 'Feira externa' } });
  fireEvent.change(screen.getByLabelText('Motivo (obrigatório)'), { target: { value: 'Equipe de montagem' } });
  fireEvent.change(screen.getByLabelText('Quantidade'), { target: { value: '2' } });
  expect(screen.queryByLabelText(/confirmar o recebimento/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Gravar' }));
  await waitFor(() => expect(materialsApi.move).toHaveBeenCalledWith({
    type: 'TRANSFERENCIA', materialId: 'luva', quantity: 2, note: 'Equipe de montagem', originId: 'deposito',
    destinationId: undefined, destinationText: 'Feira externa', requiresConfirmation: false,
  }));
});

it('mostra o destino não cadastrado e o motivo para quem só pode consultar', async () => {
  mocks.user.permissions = ['materials:view'];
  vi.mocked(materialsApi.movements).mockResolvedValue({
    data: [{ id: 'mov', type: 'TRANSFERENCIA', status: 'CONCLUIDA', material, origin: { id: 'deposito', name: 'Depósito' },
      destination: null, destinationText: 'Feira externa', quantity: '2', note: 'Equipe de montagem', createdAt: '2026-12-09T12:00:00Z',
      createdBy: { name: 'Operador' }, reviewedAt: null, reviewedBy: null, reviewNote: null }],
    pagination: { page: 1, pages: 1, total: 1 },
  });
  render(<Materials section="transfers"/>);
  expect(await screen.findByText('Feira externa')).toBeTruthy();
  expect(screen.getByText('Não cadastrado')).toBeTruthy();
  expect(screen.getByText('Equipe de montagem')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Nova transferência' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Estornar' })).toBeNull();
});
