import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Sales from '../pages/Sales';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { api } from '../lib/api';
import { printSaleReceipt, receiptRows } from '../lib/saleReceipt';
import { savePrintMode } from '../lib/printMode';

vi.mock('../lib/api', () => ({
  request: async () => ['PIX', 'DINHEIRO', 'CARTAO_DEBITO', 'CARTAO_CREDITO', 'COMANDA', 'OUTRO'].map((code) => ({ code, name: code })),
  api: { identifyRFIDCard: vi.fn(), getSaleProducts: vi.fn(), getSales: vi.fn(), getWorkstationStatus: vi.fn(), createSale: vi.fn(), getPrintJob: vi.fn(), printSale: vi.fn(), reverseSale: vi.fn() },
}));
const showToast = vi.hoisted(() => vi.fn());
vi.mock('../components/Toast', () => ({ useToast: () => ({ showToast }) }));
vi.mock('../lib/saleReceipt', async (original) => ({ ...await original<typeof import('../lib/saleReceipt')>(), printSaleReceipt: vi.fn() }));
vi.mock('../components/ConfirmDialog', () => ({ useConfirm: () => ({ prompt: vi.fn() }) }));
vi.mock('../components/Layout', () => ({ hasActionPermission: (permission: string) => ['sales:view', 'sales:create', 'sales:reverse'].includes(permission) }));
const account = vi.hoisted(() => ({ role: 'ADMINISTRADOR', locations: [{ id: 'bar-1' }], workLocation: null as null | { id: string; name: string; allowsSale: boolean } }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: account }) }));
vi.mock('../lib/uuid', () => ({ createUuid: () => 'requisicao-1' }));

const product = { id: 'p1', name: 'Refrigerante', sku: '123', barcode: '7890123456789', unit: 'un', salePrice: 5, availableQuantity: 3 };
const directSale = { id: 'sale-1', number: 12, createdAt: '2026-12-01T12:00:00Z', status: 'CONCLUIDA',
  location: { name: 'Bar' }, registeredBy: { name: 'Operador' }, paymentMethod: 'PIX',
  subtotal: 5, discount: 0, totalAmount: 5, items: [{ product, quantity: 1, unitPrice: 5, total: 5 }],
  printJob: null, printWarning: null, printMode: 'browser',
};

function renderSales(path = '/sales') {
  return render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/sales/*" element={<Sales/>}/></Routes></MemoryRouter>);
}

async function chooseRefrigerante(value = '123') {
  const search = screen.getByLabelText('Código (F2)');
  fireEvent.change(search, { target: { value } });
  await screen.findByRole('button', { name: /Refrigerante/ });
  fireEvent.keyDown(search, { key: 'Enter' });
  return screen.getByLabelText<HTMLInputElement>('Quantidade (un)');
}

async function addRefrigerante() {
  fireEvent.keyDown(await chooseRefrigerante(), { key: 'Enter', shiftKey: true });
}

describe('Frente de vendas', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    account.workLocation = { id: 'bar-1', name: 'Bar', allowsSale: true };
    vi.mocked(printSaleReceipt).mockReset();
    vi.mocked(api.getSaleProducts).mockResolvedValue([product]);
    vi.mocked(api.identifyRFIDCard).mockResolvedValue({ data: { comandaId: 'comanda-1', cardCode: '1234', valorTotal: 20, status: 'active' } });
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
    await waitFor(() => expect(api.getSaleProducts).toHaveBeenCalledWith('bar-2'));
    expect(screen.queryByRole('region', { name: 'Resultados da busca' })).toBeNull();
    expect(screen.queryByText(/produtos disponíveis/)).toBeNull();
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
    await addRefrigerante();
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
    await addRefrigerante();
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
    await addRefrigerante();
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
    await addRefrigerante();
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
    await addRefrigerante();
    expect(screen.getByRole('table')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Aumentar quantidade de Refrigerante' }));
    expect((screen.getByLabelText('Quantidade de Refrigerante') as HTMLInputElement).value).toBe('2');
    const card = screen.getByLabelText('Número ou leitura da comanda');
    fireEvent.change(card, { target: { value: '1234' } });
    fireEvent.keyDown(card, { key: 'Enter' });
    await screen.findByText('Pagamento com saldo da comanda');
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

  it('permite buscar por barras, selecionar com clique e remover um item', async () => {
    renderSales();
    fireEvent.change(screen.getByLabelText('Código (F2)'), { target: { value: product.barcode } });
    fireEvent.click(await screen.findByRole('button', { name: /Refrigerante/ }));
    expect(document.activeElement).toBe(screen.getByLabelText('Quantidade (un)'));
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
    const table = screen.getByRole('table');
    expect(within(table).getByText('Refrigerante')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Resultados da busca' })).toBeNull();
    fireEvent.click(within(table).getByRole('button', { name: 'Remover Refrigerante' }));
    expect(screen.getByText(/Nenhum item na venda/)).toBeTruthy();
  });

  it('foca a comanda, usa F2 para o código e navega no pagamento sem cobrar no segundo Enter', async () => {
    renderSales();
    const search = screen.getByLabelText('Código (F2)');
    const card = screen.getByLabelText('Número ou leitura da comanda');
    expect(document.activeElement).toBe(card);
    fireEvent.keyDown(card, { key: 'F2' });
    expect(document.activeElement).toBe(search);
    const quantity = await chooseRefrigerante();
    expect(document.activeElement).toBe(quantity);
    fireEvent.change(quantity, { target: { value: '2' } });
    fireEvent.keyDown(quantity, { key: 'Enter' });
    const payment = screen.getByLabelText<HTMLSelectElement>('Forma de pagamento');
    expect(document.activeElement).toBe(payment);
    expect(api.createSale).not.toHaveBeenCalled();
    fireEvent.keyDown(payment, { key: 'ArrowDown' });
    expect(payment.value).toBe('DINHEIRO');
    fireEvent.keyDown(payment, { key: 'ArrowUp' });
    expect(payment.value).toBe('PIX');
    fireEvent.keyDown(payment, { key: '4' });
    expect(payment.value).toBe('CARTAO_CREDITO');
    fireEvent.keyDown(payment, { key: '7' });
    expect(payment.value).toBe('CARTAO_CREDITO');
    fireEvent.keyDown(payment, { key: '6' });
    expect(payment.value).toBe('OUTRO');
    fireEvent.keyDown(payment, { key: 'Enter', repeat: true });
    expect(document.activeElement).toBe(payment);
    fireEvent.keyDown(payment, { key: 'Enter' });
    const finish = screen.getByRole('button', { name: 'Concluir venda' });
    expect(document.activeElement).toBe(finish);
    expect(api.createSale).not.toHaveBeenCalled();
    fireEvent.click(finish);
    await waitFor(() => expect(api.createSale).toHaveBeenCalledTimes(1));
    expect(api.createSale).toHaveBeenCalledWith(expect.objectContaining({ paymentMethod: 'OUTRO', items: [{ productId: 'p1', quantity: 2, unitPrice: 5 }] }));
    expect(vi.mocked(api.createSale).mock.calls[0][0]).not.toHaveProperty('discount');
    expect(api.identifyRFIDCard).not.toHaveBeenCalled();
  });

  it('bipa a comanda no pagamento e só debita quando o operador confirma', async () => {
    vi.spyOn(performance, 'now').mockReturnValue(0);
    renderSales();
    fireEvent.keyDown(await chooseRefrigerante(), { key: 'Enter' });
    const payment = screen.getByLabelText<HTMLSelectElement>('Forma de pagamento');
    expect(document.activeElement).toBe(payment);
    for (const digit of '1234567890') fireEvent.keyDown(payment, { key: digit });
    fireEvent.keyDown(payment, { key: 'Enter' });
    await screen.findByText('Pagamento com saldo da comanda');
    expect(api.identifyRFIDCard).toHaveBeenCalledWith('1234567890', expect.any(AbortSignal));
    expect(screen.queryByLabelText('Forma de pagamento')).toBeNull();
    expect(api.createSale).not.toHaveBeenCalled();
    const finish = screen.getByRole('button', { name: 'Concluir venda' });
    expect(document.activeElement).toBe(finish);
    fireEvent.click(finish);
    await waitFor(() => expect(api.createSale).toHaveBeenCalledWith(expect.objectContaining({ paymentMethod: 'COMANDA', comandaId: 'comanda-1' })));
    vi.restoreAllMocks();
  });

  it('com a comanda já identificada, Enter na quantidade conclui pelo saldo', async () => {
    renderSales();
    const card = screen.getByLabelText('Número ou leitura da comanda');
    fireEvent.change(card, { target: { value: '1234' } });
    fireEvent.keyDown(card, { key: 'Enter' });
    await screen.findByText('Pagamento com saldo da comanda');
    fireEvent.keyDown(await chooseRefrigerante(), { key: 'Enter' });
    await waitFor(() => expect(api.createSale).toHaveBeenCalledWith(expect.objectContaining({ paymentMethod: 'COMANDA', comandaId: 'comanda-1' })));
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
    const quantity = await chooseRefrigerante();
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
    const search = await screen.findByLabelText('Código (F2)');
    fireEvent.change(search, { target: { value: 'Refrigerante' } });
    await screen.findByRole('button', { name: /Refrigerante zero/ });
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
    await addRefrigerante();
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
    await addRefrigerante();
    const button = screen.getByRole('button', { name: 'Concluir venda' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(api.createSale).toHaveBeenCalledTimes(1);
    resolve({ number: 2, totalAmount: 5, printWarning: { message: 'Sem impressora' } });
    await waitFor(() => expect(screen.getByText(/Nenhum item na venda/)).toBeTruthy());
  });

  it('consulta produtos em tela própria e volta com o carrinho intacto', async () => {
    renderSales();
    await addRefrigerante();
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

  it('busca pelo nome no F2 com caixa, acentos, espaços e ordem das palavras diferentes', async () => {
    vi.mocked(api.getSaleProducts).mockResolvedValue([product, { ...product, id: 'p2', name: 'Água mineral sem gás', sku: '987', barcode: '7890123456796' }]);
    renderSales();
    fireEvent.keyDown(screen.getByLabelText('Número ou leitura da comanda'), { key: 'F2' });
    const search = screen.getByLabelText('Código (F2)');
    expect(document.activeElement).toBe(search);
    fireEvent.change(search, { target: { value: '  GAS   AGUA  ' } });
    const row = await screen.findByRole('button', { name: /Água mineral/ });
    expect(row.textContent).toContain('SKU: 987');
    expect(row.textContent).toContain('Barras: 7890123456796');
    expect(screen.queryByRole('button', { name: /Refrigerante/ })).toBeNull();
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(screen.getByText('Produto selecionado:').parentElement?.textContent).toContain('Água mineral sem gás');
    expect(document.activeElement).toBe(screen.getByLabelText('Quantidade (un)'));
  });

  it('não mostra SKU vazio nem usa código de barras como SKU', async () => {
    vi.mocked(api.getSaleProducts).mockResolvedValue([{ ...product, sku: '  ' }]);
    renderSales();
    fireEvent.change(screen.getByLabelText('Código (F2)'), { target: { value: product.barcode } });
    const row = await screen.findByRole('button', { name: /Refrigerante/ });
    expect(row.textContent).toContain(`Barras: ${product.barcode}`);
    expect(row.textContent).not.toContain('SKU:');
  });

  it('F4 edita apenas a descrição da venda, preserva o texto ao adicionar itens e grava em notes', async () => {
    renderSales();
    const card = screen.getByLabelText('Número ou leitura da comanda');
    fireEvent.keyDown(card, { key: 'F4' });
    const description = screen.getByLabelText<HTMLInputElement>('Descrição da venda (F4)');
    expect(document.activeElement).toBe(description);
    fireEvent.change(description, { target: { value: '  Refrigerante para o evento  ' } });
    fireEvent.keyDown(description, { key: 'Enter' });
    expect(document.activeElement).toBe(description);
    expect(screen.queryByRole('region', { name: 'Resultados da busca' })).toBeNull();
    expect(screen.queryByText(/Produto selecionado/)).toBeNull();
    expect(api.createSale).not.toHaveBeenCalled();

    await addRefrigerante();
    expect(description.value).toBe('  Refrigerante para o evento  ');
    fireEvent.click(screen.getByRole('button', { name: 'Concluir venda' }));
    await waitFor(() => expect(api.createSale).toHaveBeenCalledWith(expect.objectContaining({ notes: 'Refrigerante para o evento' })));
    await waitFor(() => expect(description.value).toBe(''));
  });
});

it('PDF apresenta códigos, quantidade e valores reais dos itens', () => {
  const rows = receiptRows({ number: 10, createdAt: '2026-01-01T00:00:00Z', status: 'CONCLUIDA', location: { name: 'Bar' }, registeredBy: { name: 'Operador' }, paymentMethod: 'PIX', subtotal: '10.00', discount: '0.00', totalAmount: '10.00', items: [{ product: { name: 'Refrigerante', sku: '123', unit: 'un' }, quantity: 2, unitPrice: '5.00', total: '10.00' }] });
  expect(rows[0][1]).toBe('123');
  expect(rows[0][2]).toBe('Refrigerante');
  expect(rows[0][3]).toBe('2 un');
  expect(rows[0][5]).toContain('10,00');
});
