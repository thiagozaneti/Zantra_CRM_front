import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import PrinterSettings from '../pages/PrinterSettings';
import { getPrintMode, PRINT_MODE_KEY } from '../lib/printMode';

vi.mock('../components/ZantraAgentPanel', () => ({ default: () => <p>Pareamento</p> }));
const hasActionPermission = vi.hoisted(() => vi.fn());
vi.mock('../components/Layout', () => ({ hasActionPermission }));

afterEach(() => { cleanup(); localStorage.clear(); Reflect.deleteProperty(window, 'rpccDesktop'); vi.restoreAllMocks(); });

it('começa no Agent, salva o modo local e permite voltar sem apagar o pareamento', () => {
  hasActionPermission.mockReturnValue(true);
  const view = render(<PrinterSettings/>);
  const select = () => screen.getByLabelText<HTMLSelectElement>('Modo de impressão deste caixa');
  expect(select().value).toBe('agent');
  fireEvent.change(select(), { target: { value: 'browser' } });
  expect(localStorage.getItem(PRINT_MODE_KEY)).toBe('browser');
  expect(screen.getByText(/impressora padrão deste caixa/)).toBeTruthy();
  expect(screen.getByText('Pareamento')).toBeTruthy();
  view.unmount();
  render(<PrinterSettings/>);
  expect(select().value).toBe('browser');
  fireEvent.change(select(), { target: { value: 'agent' } });
  expect(getPrintMode()).toBe('agent');
});

it('só permite alterar com a permissão de gerenciar impressoras', () => {
  hasActionPermission.mockReturnValue(false);
  render(<PrinterSettings/>);
  expect(screen.getByLabelText<HTMLSelectElement>('Modo de impressão deste caixa').disabled).toBe(true);
  expect(hasActionPermission).toHaveBeenCalledWith('printer:manage');
  expect(screen.queryByRole('option', { name: /Nativo/ })).toBeNull();
});

it('no Desktop abre no modo Nativo e permite salvar a fila e a largura da bobina', async () => {
  hasActionPermission.mockReturnValue(true);
  const queue = { printerId: 'elgin', label: 'Elgin i9', paper: 58, available: true };
  const selectPrinter = vi.fn().mockResolvedValue({ ok: true, value: queue });
  Object.defineProperty(window, 'rpccDesktop', { configurable: true, value: {
    getPrinterSettings: vi.fn().mockResolvedValue({ ok: true, value: { printerId: null, label: 'Elgin i9', paper: 80, available: true, automatic: true } }),
    listPrinters: vi.fn().mockResolvedValue({ ok: true, value: [{ id: 'elgin', label: 'Elgin i9' }] }),
    selectPrinter,
  } });
  render(<PrinterSettings/>);
  expect(screen.getByLabelText<HTMLSelectElement>('Modo de impressão deste caixa').value).toBe('native');
  await screen.findByRole('option', { name: 'Elgin i9' });
  expect(screen.getByText('Detectada automaticamente: Elgin i9')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Impressora', { exact: true }), { target: { value: 'elgin' } });
  fireEvent.change(screen.getByLabelText('Bobina'), { target: { value: '58' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar impressora' }));
  expect(await screen.findByText('Impressora salva neste caixa.')).toBeTruthy();
  expect(selectPrinter).toHaveBeenCalledWith('elgin', 58);
});
