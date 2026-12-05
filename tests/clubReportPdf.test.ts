import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { jsPDF } from 'jspdf';
import { expect, it } from 'vitest';
import { renderClubReport, type ClubReport } from '../src/lib/clubReportPdf';
import { closingPdf, commandStatementPdf, entryPdf, inventoryPdf, reservationPdf, transferPdf } from '../src/lib/operationPdfs';
import { saleReceiptReport } from '../src/lib/saleReceipt';
import { cardRefundReport } from '../src/lib/cardRefundReceipt';
import { cashReport, dailyReport, receiptsReport, statementReport, subtotals } from '../src/pages/treasury/consolidatedPdf';

const logo = new Uint8Array(readFileSync('src/images/LOGO-ACQUA-PARK-TOPO-SITE-300X300-1.png'));
const createdAt = '2026-12-05T14:20:00.000Z';
const location = { name: 'Ponto de teste' };
const user = { name: 'Operador de teste' };
const product = { name: 'Água mineral', unit: 'un', sku: 'DEMO01', deletedAt: null };
function render(report: ClubReport, preview?: string) {
  const doc = new jsPDF({ orientation: report.landscape ? 'landscape' : 'portrait' });
  renderClubReport(doc, logo, report);
  const path = process.env.ZANTRA_PDF_PREVIEW;
  if (path && preview) writeFileSync(join(path, preview + '.pdf'), Buffer.from(doc.output('arraybuffer')));
  expect(doc.output()).toContain('Rio das Pedras Country Club');
  expect(doc.output()).toContain('Página 1 de');
  return doc;
}

it('separa cancelamentos dos totais de prestações e recibos', () => {
  const statement = { id: 'demo', number: 1, contactId: 'tenant', contactName: 'Arrendatário de teste', start: '2026-11-01', end: '2026-11-30',
    rate: '25', energy: '10.25', expensesTotal: '0.25', gross: '100.00', rent: '25.00', net: '64.50', cancelledAt: null };
  const report = statementReport([statement, { ...statement, number: 2, cancelledAt: createdAt }], ['Período: novembro']);
  expect(report.sections[1].rows).toEqual([['R$ 100,00', 'R$ 25,00', 'R$ 10,25', 'R$ 0,25', 'R$ 64,50']]);
  render(report, 'consolidado');
  const receipt = { id: 'recibo', number: 1, contactName: 'Destinatário de teste', document: null, kind: 'tenant' as const,
    date: '2026-12-05', description: 'Prestação', amount: '64.50', cancelledAt: null, statement: null };
  const receiptReport = receiptsReport([receipt, { ...receipt, number: 2, cancelledAt: createdAt, amount: '2.25' }], []);
  expect(receiptReport.sections[2].rows).toEqual([['Emitidos', 1, 'R$ 64,50'], ['Cancelados', 1, 'R$ 2,25']]);
  render(receiptReport, 'recibos');
  const grouped = subtotals(['0.10', '0.20'], 'Subtotal', () => 'Ponto A', (amount) => amount);
  expect(grouped.rows).toEqual([['Ponto A', 'R$ 0,30']]);
});

it('registra estados reais em inventário, transferências, entradas, fechamento e reservas', () => {
  const inventory = { number: 1, location, status: 'APLICADO', openedAt: createdAt, createdBy: user, reviewedBy: user,
    items: [{ product, expectedQuantity: 9, countedQuantity: 8, difference: -1, status: 'APROVADO' }] };
  expect(() => inventoryPdf({ ...inventory, status: 'EM_CONTAGEM' })).toThrow('aplicação');
  render(inventoryPdf(inventory), 'inventario');
  render(entryPdf({ id: 'demo', location, product, quantity: 8, unit: 'un', createdAt, receivedBy: user }), 'recebimento');
  const transfer = { id: 'demo', origin: { name: 'Almoxarifado' }, destination: location, product, quantity: 8, createdAt, status: 'PENDENTE_CONFIRMACAO' };
  const pending = transferPdf(transfer, 'Aguardando confirmação');
  expect(pending.title).toBe('Registro de transferência');
  expect(pending.sections[1].rows).toContainEqual(['Confirmação do recebimento', 'Não registrada']);
  render(transferPdf({ ...transfer, status: 'CONCLUIDA', confirmedAt: createdAt, confirmedBy: user }, 'Concluída'), 'transferencia');
  const snapshot = { sales: { count: 1, revenue: 80, discount: 5 }, entries: { count: 1, quantity: 8 },
    consumption: { count: 2, quantity: 7, cost: 24 }, losses: { count: 1, quantity: 2, cost: 8 }, transfers: { count: 1 } };
  render(closingPdf({ number: 1, createdAt, createdBy: user, approvedAt: createdAt, approvedBy: user,
    status: 'APROVADO', periodStart: createdAt, periodEnd: createdAt, snapshot }), 'fechamento');
  const reservation = reservationPdf({ id: 'demo', kiosk: { id: 'kiosk', name: 'Quiosque de teste', status: 'ATIVO',
    price: '20', latitude: 0, longitude: 0, photos: [], capacity: 5, description: '', nearby: null, notes: null },
    startsAt: createdAt, endsAt: '2026-12-05T18:00:00.000Z', people: 2, amount: '20', status: 'CONFIRMADA',
    cardMasked: '****1234', paymentMode: 'SIMULADO', history: [] });
  expect(reservation.sections[0].rows).toContainEqual(['Pagamento', 'Simulado - não comprova pagamento']);
  render(reservation, 'reserva');
});

it('emite extrato e comprovantes A4 sem inventar saldos ou confirmação fiscal', () => {
  const command = { cardMasked: '****1234', status: 'ATIVA', opening: '10.10', closing: '9.20', data: [{
    type: 'CONSUMO', previousValue: '10.10', movedValue: '-0.90', newValue: '9.20', reason: 'Compra no caixa', createdAt, user, sale: { number: 15 },
  }] };
  expect(commandStatementPdf({ ...command, opening: null, closing: null }, '', '').details?.join(' ')).toContain('sequência de movimentos não é contínua');
  render(commandStatementPdf(command, '2026-12-01', '2026-12-05'), 'extrato');
  render(saleReceiptReport({ number: 15, status: 'ESTORNADA', createdAt, location, registeredBy: user, paymentMethod: 'PIX',
    subtotal: '0.90', discount: '0', totalAmount: '0.90', items: [{ product, quantity: 1, unitPrice: '0.90', total: '0.90' }] }), 'venda');
  render(cardRefundReport({ id: 'demo', requestId: 'demo', createdAt, cardCode: '****1234', operator: user.name,
    amount: '0.90', previousBalance: '9.20', balance: '8.30', paymentMethod: 'DINHEIRO', reason: 'Teste de devolução' }), 'devolucao');
});

it('repete cabeçalhos e pagina tabelas largas, mantendo texto e assinaturas', () => {
  const doc = render({ title: 'Conferência do cofre', module: 'Tesouraria', fileName: 'conferencia', landscape: true,
    details: ['Mês: 12/2026'], sections: [{ title: 'Lançamentos', headers: ['Data', 'Histórico', 'Valor'], numeric: [2],
      rows: Array.from({ length: 37 }, (_, index) => ['05/12/2026', `Registro ${index + 1}. Descrição longa para conferir a quebra de linha no documento.`, 'R$ 10,50']) }],
    signatures: ['Responsável pelo cofre', 'Responsável pela conferência'],
  }, 'paginado');
  expect(doc.getNumberOfPages()).toBeGreaterThan(1);
  expect(doc.output().match(/\(Histórico\)/g)?.length).toBe(doc.getNumberOfPages());
  expect(doc.output()).toContain('Registro 37');
  expect(doc.output()).toContain('Responsável pelo cofre');
  expect(doc.output()).toContain('continuação');
});

it('gera valores diários agrupados e confere o cofre sem alterar saldo mensal por busca', () => {
  const pagination = { page: 1, pages: 1, total: 1 };
  const point = { id: 'a', name: 'Ponto A' };
  const daily = dailyReport({ pagination, totalAmount: '0.30', data: [
    { id: '1', date: '2026-12-05', location: point, locationId: point.id, brand: 'VISA', amount: '0.10' },
    { id: '2', date: '2026-12-05', location: point, locationId: point.id, brand: 'ELO', amount: '0.20' },
  ] }, ['Período: 05/12/2026']);
  expect(daily.sections[1].rows).toEqual([['Ponto A', 'R$ 0,30']]);
  expect(daily.sections[3].rows).toEqual([['05/12/2026', 'R$ 0,30']]);
  render(daily, 'valores-diarios');
  const cash = { pagination, summary: { opening: '0', incoming: '150', outgoing: '30', closing: '120' }, data: [{
    id: '1', number: 1, date: '2026-12-05', direction: 'SAIDA' as const, description: 'Retirada de teste', complement: 'Teste', amount: '30', balance: '120',
  }] };
  const filtered = cashReport(cash, '2026-12', 'Retirada', false);
  const conference = cashReport(cash, '2026-12', '', true);
  expect(filtered.sections[0].rows).toEqual(conference.sections[0].rows);
  expect(conference.signatures).toHaveLength(2);
  expect(filtered.signatures).toBeUndefined();
  render(filtered, 'relatorio-cofre');
  render(conference, 'conferencia-cofre');
});
