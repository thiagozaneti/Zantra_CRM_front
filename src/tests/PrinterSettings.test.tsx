import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import PrinterSettings from '../pages/PrinterSettings';
import { getPrintMode, PRINT_MODE_KEY } from '../lib/printMode';

vi.mock('../components/ZantraAgentPanel', () => ({ default: () => <p>Pareamento</p> }));
const hasActionPermission = vi.hoisted(() => vi.fn());
vi.mock('../components/Layout', () => ({ hasActionPermission }));

afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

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
});
