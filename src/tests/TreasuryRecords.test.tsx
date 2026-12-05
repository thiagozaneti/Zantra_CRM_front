import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import TreasuryReceipts from '../pages/treasury/TreasuryReceipts';
import TreasuryMeals from '../pages/treasury/TreasuryMeals';
import { request } from '../lib/api';
import { downloadReceipt } from '../pages/treasury/documents';
import { downloadMealPdf } from '../pages/treasury/mealPdf';

vi.mock('../components/Layout', () => ({ hasActionPermission: () => true }));
vi.mock('../components/Toast', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('../components/ConfirmDialog', () => ({ useConfirm: () => ({ prompt: vi.fn() }) }));
vi.mock('../lib/api', () => ({ request: vi.fn() }));
vi.mock('../pages/treasury/documents', () => ({ downloadReceipt: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../pages/treasury/mealPdf', () => ({ downloadMealPdf: vi.fn().mockResolvedValue(undefined) }));

const receipt = { id: 'recibo1', number: 12, contactName: 'Fornecedor histórico', kind: 'supplier', date: '2026-12-08', description: 'Serviço', amount: '12.50', cancelledAt: null };
const page = { page: 1, pages: 1, total: 0 };
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(request).mockImplementation(async (path) => {
    if (path === '/treasury/settings') return { lockedUntil: '2026-12-10' };
    if (path === '/treasury/receipts/recibo1') return receipt;
    if (path.startsWith('/treasury/meals/report')) return {
      data: [{ id: '1', contactId: 'employee1', contactName: 'Nome registrado', jobTitle: 'Cozinheiro', date: '2026-12-08', quantity: 3, amount: '18.50', settlement: 'DESCONTAR' }],
      pagination: { ...page, total: 1 }, meals: 3, totalAmount: '18.50',
    };
    if (path.startsWith('/treasury/contacts')) return [];
    return { data: [], pagination: page };
  });
});
afterEach(cleanup);

it('reimprime recibo existente de uma data bloqueada sem nova emissão', async () => {
  render(<MemoryRouter initialEntries={['/treasury/receipts?id=recibo1']}><TreasuryReceipts/></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Reimprimir (PDF)' }));
  await waitFor(() => expect(downloadReceipt).toHaveBeenCalledWith(receipt));
  expect(vi.mocked(request).mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false);
});

it('gera relatório de vales com filtros, agrupamento e valor total sem multiplicação', async () => {
  render(<MemoryRouter initialEntries={['/treasury/reports?from=2026-12-01&to=2026-12-31']}><TreasuryMeals report/></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('Organizar por'), { target: { value: 'reference' } });
  fireEvent.change(screen.getByLabelText('O que incluir'), { target: { value: 'DESCONTAR' } });
  fireEvent.click(screen.getByRole('button', { name: 'Gerar relatório' }));
  expect(await screen.findByText('12/2026')).toBeTruthy();
  expect(screen.getByText('Subtotal')).toBeTruthy();
  expect(screen.getByText(/Marmitas: 3.*18,50/)).toBeTruthy();
  expect(vi.mocked(request).mock.calls.some(([path]) => path.startsWith('/treasury/meals/report') && path.includes('group=reference') && path.includes('mode=DESCONTAR'))).toBe(true);
  fireEvent.change(screen.getByLabelText('Organizar por'), { target: { value: 'employee' } });
  fireEvent.click(screen.getByRole('button', { name: 'Exportar PDF' }));
  await waitFor(() => expect(downloadMealPdf).toHaveBeenCalledWith(
    [expect.objectContaining({ amount: '18.50' })],
    expect.objectContaining({ group: 'reference', period: '01/12/2026 a 31/12/2026', mode: 'Descontar no pagamento' }),
  ));
});
