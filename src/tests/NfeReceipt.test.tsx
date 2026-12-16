import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import NfeReceipt from '../components/NfeReceipt';
import { request } from '../lib/api';

vi.mock('../lib/api', () => ({ ApiError: Error, request: vi.fn() }));
const query = vi.mocked(request);
const key = '35261212345678000199550010000000011000000000';
const options = {
  catalog: [{ id: 'rubber', name: 'Luva', unit: 'un' }],
  locations: [{ id: 'store', name: 'Almoxarifado', acceptsEntry: true }],
  onCancel: vi.fn(), onSaved: vi.fn(),
};
afterEach(() => { cleanup(); vi.resetAllMocks(); });

function scan() {
  const input = screen.getByLabelText('Chave do DANFE');
  expect(document.activeElement).toBe(input);
  fireEvent.change(input, { target: { value: key } });
  fireEvent.submit(input.closest('form')!);
}

test('lê o DANFE e não exibe confirmação se a SEFAZ devolver só o resumo', async () => {
  query.mockResolvedValue({ status: 'summary', key, message: 'Acione o fiscal do clube.' });
  render(<NfeReceipt {...options} scope="materials"/>);
  scan();
  expect(await screen.findByText(/Acione o fiscal do clube/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Confirmar entrada/ })).toBeNull();
  expect(query).toHaveBeenCalledTimes(1);
});

test('só grava depois da confirmação, com conversão explícita de unidade e ignorando item já lançado', async () => {
  query.mockResolvedValueOnce({ status: 'complete', key, number: '12', supplier: 'Fornecedor', series: '1', canConfirm: true,
    items: [
      { number: 1, code: 'F1', description: 'Luvas em caixa', unit: 'CX', quantity: '2.00', total: '25.00', bookedIn: null },
      { number: 2, code: 'F2', description: 'Outro item', unit: 'UN', quantity: '2.00', total: '25.00', bookedIn: 'entries' },
    ],
  }).mockResolvedValueOnce({ count: 1 });
  render(<NfeReceipt {...options} scope="materials" workLocationId="store"/>);
  scan();
  const table = await screen.findByRole('table');
  expect(within(table).getByText('Já lançado em Entradas')).toBeTruthy();
  fireEvent.click(within(table).getByRole('button', { name: 'Vincular material' }));
  fireEvent.change(within(table).getByLabelText('Vínculo do item 1'), { target: { value: 'rubber' } });
  const quantity = within(table).getByLabelText('Quantidade para estoque do item 1') as HTMLInputElement;
  expect(quantity.value).toBe('');
  fireEvent.change(quantity, { target: { value: '24' } });
  expect(query).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar entrada (1)' }));
  await waitFor(() => expect(options.onSaved).toHaveBeenCalledWith(1));
  expect(query).toHaveBeenLastCalledWith('/materials/nfe/confirm', expect.objectContaining({
    body: JSON.stringify({ key, locationId: 'store', items: [{ line: 1, itemId: 'rubber', quantity: 24 }] }),
  }));
});
