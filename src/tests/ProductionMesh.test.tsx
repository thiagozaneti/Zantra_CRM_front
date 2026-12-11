import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import ProductionMesh from '../pages/ProductionMesh';
import { productionApi as api } from '../lib/production';

const fixtures = vi.hoisted(() => ({ local: { id: 'bar', name: 'Bar Bocha' }, toast: vi.fn() }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { permissions: ['production:view', 'production:manage'], workLocation: fixtures.local } }) }));
vi.mock('../components/ConfirmDialog', () => ({ useConfirm: () => ({ confirm: vi.fn().mockResolvedValue(true) }) }));
vi.mock('../components/Toast', () => ({ useToast: () => ({ showToast: fixtures.toast }) }));
vi.mock('../lib/production', () => ({
  statuses: {}, productionApi: { locations: vi.fn(), types: vi.fn(), mesh: vi.fn(), savePrinter: vi.fn(), saveMesh: vi.fn() },
}));
afterEach(() => { cleanup(); Reflect.deleteProperty(window, 'rpccDesktop'); vi.resetAllMocks(); });

function fixture() {
  vi.mocked(api.locations).mockResolvedValue([fixtures.local]);
  vi.mocked(api.types).mockResolvedValue([{ id: 'pastel', name: 'Pastéis', description: null, active: true, _count: { products: 2 } }]);
  vi.mocked(api.mesh).mockResolvedValue({ location: fixtures.local, revision: 0, active: false, routes: [], nodes: [], types: [], printerIds: [],
    stations: [], printers: [{ id: 'cozinha', name: 'Cozinha', queue: 'Cozinha', paper: 80, connection: 'REDE', active: true, stationId: null }] });
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><ProductionMesh/></MemoryRouter>);
}
it('cadastra impressora de rede usando o nome técnico selecionado no Windows', async () => {
  Object.defineProperty(window, 'rpccDesktop', { configurable: true, value: {
    productionPrinters: vi.fn().mockResolvedValue({ ok: true, value: [{ name: 'FILA-COZINHA', label: 'Elgin da cozinha', offline: false, network: true }] }),
    productionStatus: vi.fn().mockResolvedValue({ ok: true, value: null }),
  } });
  fixture();
  fireEvent.click(screen.getByRole('button', { name: 'Impressoras' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Nova impressora' }));
  const group = await screen.findByRole('group', { name: 'Impressoras de rede' });
  expect(within(group).getByRole('option', { name: 'Elgin da cozinha' })).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Impressoras reconhecidas pelo Windows'), { target: { value: 'FILA-COZINHA' } });
  expect(screen.getByLabelText<HTMLInputElement>('Nome técnico da fila').value).toBe('FILA-COZINHA');
  fireEvent.click(screen.getByRole('button', { name: 'Gravar' }));
  await waitFor(() => expect(api.savePrinter).toHaveBeenCalledWith('bar', {
    name: 'Elgin da cozinha', queue: 'FILA-COZINHA', active: true, connection: 'REDE', paper: 80, stationId: null,
  }, undefined));
});

it('salva vínculo da malha com a revisão carregada', async () => {
  vi.mocked(api.saveMesh).mockResolvedValue({ revision: 1 });
  fixture();
  fireEvent.change(await screen.findByLabelText('Tipo de pedido', { exact: true }), { target: { value: 'pastel' } });
  fireEvent.click(screen.getByRole('button', { name: 'Adicionar tipo' }));
  fireEvent.change(screen.getByLabelText('Impressora', { exact: true }), { target: { value: 'cozinha' } });
  fireEvent.click(screen.getByRole('button', { name: 'Adicionar impressora' }));
  fireEvent.click(screen.getByRole('button', { name: /^Pastéis/ }));
  fireEvent.change(screen.getByLabelText('Vincular impressora'), { target: { value: 'cozinha' } });
  fireEvent.click(screen.getByRole('button', { name: 'Vincular' }));
  fireEvent.click(screen.getByLabelText('Ativar'));
  fireEvent.click(screen.getByRole('button', { name: 'Salvar configuração' }));
  await waitFor(() => expect(api.saveMesh).toHaveBeenCalledWith('bar', 0, {
    active: true, types: ['pastel'], printerIds: ['cozinha'], nodes: [], routes: [{ typeId: 'pastel', printerId: 'cozinha' }],
  }));
});
