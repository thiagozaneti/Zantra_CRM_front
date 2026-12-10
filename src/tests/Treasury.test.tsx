import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import TreasuryCash from '../pages/treasury/TreasuryCash';
import TreasuryDaily from '../pages/treasury/TreasuryDaily';
import { treasuryApi } from '../pages/treasury/treasuryApi';

vi.mock('../components/Layout', () => ({ hasActionPermission: (key: string) => key.endsWith('-write') }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('../components/ConfirmDialog', () => ({ useConfirm: () => ({ prompt: vi.fn() }) }));
vi.mock('../components/Toast', () => ({ useToast: () => ({ showToast: vi.fn() }) }));

beforeEach(() => {
  vi.spyOn(treasuryApi, 'settings').mockResolvedValue({ lockedUntil: null, updatedAt: null, updatedBy: null });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('consulta o mês e busca do cofre mantendo os totais mensais', async () => {
  const load = vi.spyOn(treasuryApi, 'cash').mockResolvedValue({
    data: [], pagination: { page: 1, pages: 1, total: 0 },
    summary: { opening: '5.00', incoming: '2.00', outgoing: '1.00', closing: '6.00' },
  });
  render(<MemoryRouter initialEntries={['/treasury/cash?month=2026-12']}><TreasuryCash/></MemoryRouter>);
  await screen.findByText('Saldo final do mês');
  expect(screen.getByRole('heading', { name: /Controle de cofre.*dezembro de 2026/i })).toBeTruthy();
  expect(screen.getByText('Ainda não há lançamentos neste mês.')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Buscar lançamento'), { target: { value: 'Troco' } });
  expect(screen.queryByText(/Busca: “Troco”/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
  await waitFor(() => expect(load.mock.calls[1][0].toString()).toBe('month=2026-12&search=Troco&page=1'));
  expect(await screen.findByText('Saldo final do mês')).toBeTruthy();
  expect(screen.getByText(/Busca: “Troco”.*0 registros/)).toBeTruthy();
  expect(screen.getByText('Nenhum resultado para os filtros selecionados.')).toBeTruthy();
});

it('usa pontos de venda cadastrados e envia o total com decimal normalizado', async () => {
  vi.spyOn(treasuryApi, 'points').mockResolvedValue([{ id: 'ponto-1', name: 'Bar do clube', active: true, allowsSale: true }]);
  vi.spyOn(treasuryApi, 'daily').mockResolvedValue({ data: [], pagination: { page: 1, pages: 1, total: 0 }, totalAmount: '0.00' });
  const save = vi.spyOn(treasuryApi, 'saveDaily').mockResolvedValue({});
  render(<MemoryRouter><TreasuryDaily/></MemoryRouter>);
  await screen.findByRole('option', { name: 'Bar do clube' });
  fireEvent.click(screen.getByRole('button', { name: 'Novo lançamento' }));
  expect((screen.getByLabelText('Ponto de venda') as HTMLSelectElement).value).toBe('ponto-1');
  fireEvent.change(screen.getByLabelText('Bandeira da maquininha'), { target: { value: 'Visa' } });
  fireEvent.change(screen.getByLabelText('Total (R$)'), { target: { value: '12,34' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
  await waitFor(() => expect(save).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ locationId: 'ponto-1', amount: '12.34', brand: 'Visa' }), false));
});
