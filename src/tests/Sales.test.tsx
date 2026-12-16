import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Sales from '../pages/Sales';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { api } from '../lib/api';
import { printSaleReceipt, receiptRows } from '../lib/saleReceipt';
import { savePrintMode } from '../lib/printMode';

vi.mock('../lib/api', () => ({ api: { getSaleProducts: vi.fn(), getSales: vi.fn(), getWorkstationStatus: vi.fn(), createSale: vi.fn(), getPrintJob: vi.fn(), printSale: vi.fn(), reverseSale: vi.fn() } }));
const showToast = vi.hoisted(() => vi.fn());
vi.mock('../components/Toast', () => ({ useToast: () => ({ showToast }) }));
vi.mock('../lib/saleReceipt', async (original) => ({ ...await original<typeof import('../lib/saleReceipt')>(), printSaleReceipt: vi.fn() }));
vi.mock('../components/ConfirmDialog', () => ({ useConfirm: () => ({ prompt: vi.fn() }) }));
vi.mock('../components/Layout', () => ({ hasActionPermission: (permission: string) => ['sales:view', 'sales:create', 'sales:reverse'].includes(permission) }));
const account = vi.hoisted(() => ({ role: 'ADMINISTRADOR', locations: [{ id: 'bar-1' }], workLocation: null as null | { id: string; name: string; allowsSale: boolean } }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: account }) }));
vi.mock('../components/RFIDCommandPanel', () => ({ default: ({ onSelect, cardInputRef }: any) => <><input aria-label="Número ou leitura da comanda" ref={cardInputRef}/><button onClick={() => onSelect({ comandaId: 'comanda-1', cardCode: '1234', valorTotal: 20, status: 'active' })}>Simular comanda</button></> }));
vi.mock('../lib/uuid', () => ({ createUuid: () => 'requisicao-1' }));

const product = { id: 'p1', name: 'Refrigerante', sku: '123', unit: 'un', salePrice: 5, availableQuantity: 3 };
const directSale = { id: 'sale-1', number: 12, createdAt: '2026-12-01T12:00:00Z', status: 'CONCLUIDA',
  location: { name: 'Bar' }, registeredBy: { name: 'Operador' }, paymentMethod: 'PIX',
  subtotal: 5, discount: 0, totalAmount: 5, items: [{ product, quantity: 1, unitPrice: 5, total: 5 }],
  printJob: null, printWarning: null, printMode: 'browser',
};

function renderSales(path = '/sales') {
  return render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/sales/*" element={<Sales/>}/></Routes></MemoryRouter>);
}

describe('Frente de vendas', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    account.workLocation = { id: 'bar-1', name: 'Bar', allowsSale: true };
    vi.mocked(printSaleReceipt).mockReset();
    vi.mocked(api.getSaleProducts).mockResolvedValue([product]);
    vi.mocked(api.getSales).mockResolvedValue({ data: [], summary: { completedSales: 0, totalAmount: 0 } });
    vi.mocked(api.getWorkstationStatus).mockResolvedValue({ bound: false });
    vi.mocked(api.createSale).mockResolvedValue({ number: 1, totalAmount: 10, printWarning: { message: 'Sem impressora' } });
  });
  afterEach(() => { cleanup(); localStorage.clear(); Reflect.deleteProperty(window, 'rpccDesktop'); });

  it('usa apenas o local da sessão e não oferece seletor nem desconto', async () => {
    account.workLocation = { id: 'bar-2', name: 'Outro bar', allowsSale: true };
    localStorage.setItem('zantra_sale_location_anonymous', 'bar-1');
    renderSales();
    expect(screen.getByRole('heading', { name: /Outro bar/ })).toBeTruthy();
    expect(screen.queryByLabelText(/Local de venda|Desconto/)).toBeNull();
    expect(screen.queryByText('Venda, baixa no estoque e emissão automática de comprovante')).toBeNull();
    expect(await screen.findByRole('button', { name: /Refrigerante/ })).toBeTruthy();
    expect(vi.mocked(api.getSaleProducts).mock.calls).toEqual([['bar-2']]);
  });

  it('no desktop imprime a venda registrada pelo ID e reimprime sem acionar a fila', async () => {
    const printSale = vi.fn().mockResolvedValue({ ok: true, value: undefined });
    Object.defineProperty(window, 'rpccDesktop', { configurable: true, value: {
      printSale, getPrinterSettings: vi.fn().mockResolvedValue({ ok: true, value: { available: true, label: 'Elgin' } }),
    } });
    const sale = { ...directSale, printMode: 'native' };
    vi.mocked(api.createSale).mockResolvedValue(sale);
    vi.mocked(api.getSales).mockResolvedValue({ data: [sale], summary: { completedSales: 1, totalAmount: 5 } });
    renderSales();
    expect(await screen.findByText(/Impressão nativa · Elgin/)).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: /Refrigerante/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Concluir venda' }));
    await waitFor(() => expect(printSale).toHaveBeenCalledWith(sale.id, false));
    expect(api.createSale).toHaveBeenCalledWith(expect.objectContaining({ printMode: 'native', printReceipt: false }));
    fireEvent.click(screen.getByRole('button', { name: /Vendas recentes/ }));
    const [reprint] = await screen.findAllByRole('button', { name: 'Reimprimir venda 12' });
    fireEvent.click(reprint);
    await waitFor(() => expect(printSale).toHaveBeenCalledWith(sale.id, true));
    expect(api.printSale).not.toHaveBeenCalled();
    expect(printSaleReceipt).not.toHaveBeenCalled();
    expect(api.getWorkstationStatus).not.toHaveBeenCalled();
  });

  it('imprime a venda no navegador sem consultar nem enfileirar no Agent', async () => {
    savePrintMode('browser');
    vi.mocked(api.createSale).mockResolvedValue(directSale);
    renderSales();
    expect(screen.getByText(/Impressão pelo navegador/)).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: /Refrigerante/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Concluir venda' }));
    await waitFor(() => expect(printSaleReceipt).toHaveBeenCalledWith(directSale));
    expect(api.createSale).toHaveBeenCalledWith(expect.objectContaining({ printMode: 'browser', printReceipt: false }));
    expect(api.getWorkstationStatus).not.toHaveBeenCalled();
    expect(api.getPrintJob).not.toHaveBeenCalled();
    expect(showToast.mock.calls.flat().join(' ')).not.toContain('impresso');
  });

  it('mantém a venda concluída quando não consegue acionar a impressão', async () => {
    savePrintMode('browser');
    vi.mocked(api.createSale).mockResolvedValue(directSale);
    vi.mocked(printSaleReceipt).mockImplementationOnce(() => { throw new Error('Não disponível'); });
    renderSales();
    fireEvent.click(await screen.findByRole('button', { name: /Refrigerante/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Concluir venda' }));
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('warning', expect.stringMatching(/Venda concluída.*Reimprimir/)));
    expect(screen.getByText(/Nenhum item na venda/)).toBeTruthy();
    expect(api.createSale).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['backend antigo', { ...directSale, printMode: undefined, printJob: { id: 'agent-job' } }],
    ['resposta idempotente', { ...directSale, idempotent: true }],
  ])('não imprime automaticamente ao receber %s', async (_scenario, sale) => {
    savePrintMode('browser');
    vi.mocked(api.createSale).mockResolvedValue(sale);
    renderSales();
    fireEvent.click(await screen.findByRole('button', { name: /Refrigerante/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Concluir venda' }));
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('warning', expect.any(String)));
    expect(printSaleReceipt).not.toHaveBeenCalled();
  });

  it('reimprime uma venda recente no navegador sem vínculo com o Agent', async () => {
    savePrintMode('browser');
    vi.mocked(api.getSales).mockResolvedValue({ data: [directSale], summary: { completedSales: 1, totalAmount: 5 } });
    renderSales();
    fireEvent.click(screen.getByRole('button', { name: /Vendas recentes/ }));
    const [reprint] = await screen.findAllByRole('button', { name: 'Reimprimir venda 12' });
    expect((reprint as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(reprint);
    expect(printSaleReceipt).toHaveBeenCalledWith(directSale, true);
    expect(api.printSale).not.toHaveBeenCalled();
  });

  it('apresenta saldo, itens em tabela e conclui a venda com os valores corretos', async () => {
    renderSales();
    fireEvent.click(await screen.findByRole('button', { name: /Refrigerante/ }));
    expect(screen.getByRole('table')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Aumentar quantidade de Refrigerante' }));
    expect((screen.getByLabelText('Quantidade de Refrigerante') as HTMLInputElement).value).toBe('2');
    fireEvent.click(screen.getByRole('button', { name: 'Simular comanda' }));
    expect(document.activeElement).toBe(screen.getByLabelText('Código (F2)'));
    expect(screen.getByText('Saldo disponível').parentElement?.textContent).toContain('20,00');
    expect(screen.queryByLabelText('Forma de pagamento')).toBeNull();
    expect(screen.getByText('Pagamento com saldo da comanda')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Concluir venda' }));
    await waitFor(() => expect(api.createSale).toHaveBeenCalledWith(expect.objectContaining({
      locationId: 'bar-1', paymentMethod: 'COMANDA', comandaId: 'comanda-1', printReceipt: true,
      items: [{ productId: 'p1', quantity: 2, unitPrice: 5 }],
    })));
    await waitFor(() => expect(screen.getByText(/Nenhum item na venda/)).toBeTruthy());
  });

  it('permite pesquisar e remover um item', async () => {
    renderSales();
    fireEvent.change(await screen.findByLabelText('Código (F2)'), { target: { value: '123' } });
    fireEvent.click(await screen.findByRole('button', { name: /Refrigerante/ }));
    const table = screen.getByRole('table');
    expect(within(table).getByText('Refrigerante')).toBeTruthy();
    fireEvent.click(within(table).getByRole('button', { name: 'Remover Refrigerante' }));
    expect(screen.getByText(/Nenhum item na venda/)).toBeTruthy();
  });

  it('foca a comanda na abertura, usa F2 para o código e conclui com Enter na quantidade', async () => {
    renderSales();
    const search = await screen.findByLabelText('Código (F2)');
    await screen.findByRole('button', { name: /Refrigerante/ });
    const card = screen.getByLabelText('Número ou leitura da comanda');
    expect(document.activeElement).toBe(card);
    fireEvent.keyDown(card, { key: 'F2' });
    expect(document.activeElement).toBe(search);
    fireEvent.change(search, { target: { value: '123' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    const quantity = await screen.findByLabelText('Quantidade (un)');
    expect(document.activeElement).toBe(quantity);
    expect(api.createSale).not.toHaveBeenCalled();
    fireEvent.change(quantity, { target: { value: '2' } });
    fireEvent.keyDown(quantity, { key: 'Enter' });
    await waitFor(() => expect(api.createSale).toHaveBeenCalledTimes(1));
    expect(api.createSale).toHaveBeenCalledWith(expect.objectContaining({ paymentMethod: 'PIX', items: [{ productId: 'p1', quantity: 2, unitPrice: 5 }] }));
    expect(vi.mocked(api.createSale).mock.calls[0][0]).not.toHaveProperty('discount');
  });

  it('não sugere local nem permite venda se a sessão não está em local habilitado', () => {
    account.workLocation = { id: 'local-2', name: 'Câmara fria', allowsSale: false };
    localStorage.setItem('zantra_sale_location_anonymous', 'bar-1');
    renderSales();
    expect(screen.getByText(/local de trabalho não está habilitado/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Concluir venda' })).toBeNull();
    expect(screen.getByRole('button', { name: /Vendas recentes/ })).toBeTruthy();
    expect(api.getSaleProducts).not.toHaveBeenCalled();
  });

  it('rejeita fração para unidade e quantidade acima do estoque', async () => {
    renderSales();
    await screen.findByRole('button', { name: /Refrigerante/ });
    const search = screen.getByLabelText('Código (F2)');
    fireEvent.change(search, { target: { value: '123' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    const quantity = await screen.findByLabelText('Quantidade (un)');
    fireEvent.change(quantity, { target: { value: '0,42' } });
    fireEvent.keyDown(quantity, { key: 'Enter' });
    expect(screen.getByText(/quantidade inteira maior que zero/)).toBeTruthy();
    fireEvent.change(quantity, { target: { value: '4' } });
    fireEvent.keyDown(quantity, { key: 'Enter' });
    expect(screen.getByText(/Estoque insuficiente/)).toBeTruthy();
    expect(api.createSale).not.toHaveBeenCalled();
  });

  it('Shift+Enter volta à busca e não seleciona produto ambíguo sem escolha', async () => {
    vi.mocked(api.getSaleProducts).mockResolvedValue([product, { ...product, id: 'p2', name: 'Refrigerante zero', sku: '456' }]);
    renderSales();
    const search = await screen.findByLabelText('Descrição (F4)');
    await screen.findByRole('button', { name: /Refrigerante zero/ });
    fireEvent.change(search, { target: { value: 'Refrigerante' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    const quantity = await screen.findByLabelText('Quantidade (un)');
    fireEvent.keyDown(quantity, { key: 'Enter', shiftKey: true });
    expect(document.activeElement).toBe(search);
    fireEvent.change(search, { target: { value: 'Refriger' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(screen.getByText(/Há mais de um resultado/)).toBeTruthy();
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(screen.getByText('Produto selecionado:').parentElement?.textContent).toContain('Refrigerante zero');
    fireEvent.keyDown(screen.getByLabelText('Quantidade (un)'), { key: 'Escape' });
    await waitFor(() => expect(document.activeElement).toBe(search));
  });

  it('F6 prepara leitura da comanda e não envia venda sem identificação', async () => {
    renderSales();
    const search = await screen.findByLabelText('Código (F2)');
    fireEvent.click(await screen.findByRole('button', { name: /Refrigerante/ }));
    fireEvent.keyDown(search, { key: 'F6' });
    expect((screen.getByLabelText('Forma de pagamento') as HTMLSelectElement).value).toBe('COMANDA');
    expect(document.activeElement).toBe(screen.getByLabelText('Número ou leitura da comanda'));
    expect((screen.getByRole('button', { name: 'Concluir venda' }) as HTMLButtonElement).disabled).toBe(true);
    expect(api.createSale).not.toHaveBeenCalled();
  });

  it('não envia duas vendas enquanto a primeira ainda está sendo processada', async () => {
    let resolve!: (value: any) => void;
    vi.mocked(api.createSale).mockImplementation(() => new Promise((done) => { resolve = done; }));
    renderSales();
    fireEvent.click(await screen.findByRole('button', { name: /Refrigerante/ }));
    const button = screen.getByRole('button', { name: 'Concluir venda' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(api.createSale).toHaveBeenCalledTimes(1);
    resolve({ number: 2, totalAmount: 5, printWarning: { message: 'Sem impressora' } });
    await waitFor(() => expect(screen.getByText(/Nenhum item na venda/)).toBeTruthy());
  });

  it('consulta produtos em tela própria e volta com o carrinho intacto', async () => {
    renderSales();
    fireEvent.click(await screen.findByRole('button', { name: /Refrigerante/ }));
    fireEvent.click(screen.getByRole('link', { name: 'Consultar produtos' }));
    expect(screen.getByRole('heading', { name: /Consulta de produtos/ })).toBeTruthy();
    const search = screen.getByLabelText('Nome ou código do produto');
    fireEvent.change(search, { target: { value: 'inexistente' } });
    expect(screen.queryByText('Refrigerante')).toBeNull();
    fireEvent.change(search, { target: { value: '123' } });
    expect(screen.getByText('Refrigerante')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Voltar ao PDV' }));
    expect(screen.getByLabelText('Quantidade de Refrigerante')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Número ou leitura da comanda'));
    expect(api.createSale).not.toHaveBeenCalled();
  });

  it('F4 busca pelo nome com caixa, acentos, espaços e ordem das palavras diferentes', async () => {
    vi.mocked(api.getSaleProducts).mockResolvedValue([product, { ...product, id: 'p2', name: 'Água mineral sem gás', sku: '987' }]);
    renderSales();
    await screen.findByRole('button', { name: /Água mineral/ });
    fireEvent.keyDown(screen.getByLabelText('Número ou leitura da comanda'), { key: 'F4' });
    const description = screen.getByLabelText('Descrição (F4)');
    expect(document.activeElement).toBe(description);
    fireEvent.change(description, { target: { value: '  GAS   AGUA  ' } });
    expect(screen.queryByRole('button', { name: /Refrigerante/ })).toBeNull();
    fireEvent.keyDown(description, { key: 'Enter' });
    expect(screen.getByText('Produto selecionado:').parentElement?.textContent).toContain('Água mineral sem gás');
    expect(document.activeElement).toBe(screen.getByLabelText('Quantidade (un)'));
  });
});

it('PDF apresenta códigos, quantidade e valores reais dos itens', () => {
  const rows = receiptRows({ number: 10, createdAt: '2026-01-01T00:00:00Z', status: 'CONCLUIDA', location: { name: 'Bar' }, registeredBy: { name: 'Operador' }, paymentMethod: 'PIX', subtotal: '10.00', discount: '0.00', totalAmount: '10.00', items: [{ product: { name: 'Refrigerante', sku: '123', unit: 'un' }, quantity: 2, unitPrice: '5.00', total: '10.00' }] });
  expect(rows[0][1]).toBe('123');
  expect(rows[0][2]).toBe('Refrigerante');
  expect(rows[0][3]).toBe('2 un');
  expect(rows[0][5]).toContain('10,00');
});
