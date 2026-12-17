import { type ClubReport, pdfDate, pdfDateTime, pdfMoney, pdfQuantity } from './clubReportPdf';
import { productLabel } from './productLabel';
import type { ClubReservation } from './club-api';

type Named = { name: string };
type Product = Named & { unit: string; sku?: string | null; deletedAt?: string | null };
type Inventory = {
  number: number; location: Named; status: string; openedAt: string; submittedAt?: string; reviewedAt?: string; appliedAt?: string;
  createdBy?: Named; submittedBy?: Named; reviewedBy?: Named; notes?: string; reviewNotes?: string;
  items: { product: Product; expectedQuantity?: number; countedQuantity?: number; difference?: number; status: string }[];
};
const inventoryItemStatuses: Record<string, string> = { PENDENTE: 'Pendente', CONTADO: 'Contado', RECONTAGEM_NECESSARIA: 'Recontagem necessária', APROVADO: 'Aprovado' };
export function inventoryPdf(row: Inventory): ClubReport {
  if (row.status !== 'APLICADO') throw new Error('O termo só está disponível após a aplicação do inventário.');
  return {
    title: `Termo de inventário aprovado nº ${row.number}`, module: 'Inventários', fileName: `inventario-${row.number}`,
    landscape: true, details: [`Local: ${row.location.name} | Situação: Aprovado e aplicado`,
      `Abertura: ${pdfDateTime(row.openedAt)} | Responsável: ${row.createdBy?.name || 'Não registrado'}`,
      `Contagem enviada: ${pdfDateTime(row.submittedAt)} | Por: ${row.submittedBy?.name || 'Não registrado'}`,
      `Revisão: ${pdfDateTime(row.reviewedAt)} | Por: ${row.reviewedBy?.name || 'Não registrado'} | Aplicação: ${pdfDateTime(row.appliedAt)}`],
    sections: [{ headers: ['Produto', 'SKU', 'Unidade', 'Esperado', 'Contado', 'Diferença', 'Situação'], numeric: [3, 4, 5],
      rows: row.items.map((item) => [productLabel(item.product), item.product.sku || '-', item.product.unit, pdfQuantity(item.expectedQuantity),
        pdfQuantity(item.countedQuantity), pdfQuantity(item.difference), inventoryItemStatuses[item.status] || item.status]) },
      ...(row.notes || row.reviewNotes ? [{ headers: ['Campo', 'Registro'], rows: [['Observações da abertura', row.notes || '-'],
        ['Observações da revisão', row.reviewNotes || '-']] }] : [])],
  };
}

type Entry = {
  id: string; location: Named; product: Product; quantity: number; unit: string; createdAt: string;
  supplier?: string; invoiceNumber?: string; registeredBy?: Named; receivedBy?: Named; notes?: string;
};
export function entryPdf(row: Entry): ClubReport {
  return {
    title: 'Comprovante de recebimento', module: 'Entradas', fileName: `recebimento-${row.id}`,
    details: [`Registro: ${row.id}`, `Data: ${pdfDateTime(row.createdAt)} | Destino no lançamento: ${row.location.name}`,
      `Origem (fornecedor): ${row.supplier || 'Não informada'} | Nota fiscal: ${row.invoiceNumber || 'Não informada'}`],
    sections: [
      { headers: ['Produto', 'Quantidade', 'Unidade'], numeric: [1], rows: [[productLabel(row.product), pdfQuantity(row.quantity), row.unit]] },
      { title: 'Dados do lançamento', headers: ['Campo', 'Registro'], rows: [['Recebido por', row.receivedBy?.name || 'Não registrado'],
        ['Registrado por', row.registeredBy?.name || 'Não registrado'], ['Observações', row.notes || '-']] },
    ],
  };
}

type Transfer = {
  id: string; product: Product; quantity: number; origin: Named; destination: Named; createdAt: string; status: string;
  withdrawnBy?: Named; receivedBy?: Named; registeredBy?: Named; confirmedBy?: Named; confirmedAt?: string; approvedBy?: Named;
  approvedAt?: string; reversedAt?: string; reversedBy?: Named; reversalReason?: string; notes?: string;
};
export function transferPdf(row: Transfer, status: string): ClubReport {
  return {
    title: row.status === 'CONCLUIDA' ? 'Comprovante de transferência' : 'Registro de transferência',
    module: 'Transferências', fileName: `transferencia-${row.id}`,
    details: [`Registro: ${row.id}`, `Data: ${pdfDateTime(row.createdAt)} | Situação: ${status}`, `Origem: ${row.origin.name} | Destino: ${row.destination.name}`],
    sections: [
      { headers: ['Produto', 'Quantidade', 'Unidade'], numeric: [1], rows: [[productLabel(row.product), pdfQuantity(row.quantity), row.product.unit]] },
      { title: 'Responsáveis e confirmação', headers: ['Campo', 'Registro'], rows: [
        ['Retirado por', row.withdrawnBy?.name || 'Não registrado'], ['Destinatário indicado', row.receivedBy?.name || 'Não registrado'],
        ['Registrado por', row.registeredBy?.name || 'Não registrado'],
        ['Aprovação', row.approvedAt ? `${row.approvedBy?.name || '-'} | ${pdfDateTime(row.approvedAt)}` : 'Não registrada'],
        ['Confirmação do recebimento', row.confirmedAt ? `${row.confirmedBy?.name || '-'} | ${pdfDateTime(row.confirmedAt)}` : 'Não registrada'],
        ...(row.reversedAt ? [['Estorno', `${pdfDateTime(row.reversedAt)} | ${row.reversedBy?.name || 'Operador não registrado'} | ${row.reversalReason || '-'}`]] : []),
        ['Observações', row.notes || '-'],
      ] },
    ],
  };
}

type Closing = {
  number: number; periodStart: string; periodEnd: string; status: string; location?: Named; createdBy?: Named; approvedBy?: Named;
  createdAt: string; approvedAt?: string; notes?: string;
  snapshot: { sales: { count: number; revenue: number; discount: number }; entries: { count: number; quantity: number };
    consumption: { count: number; quantity: number; cost: number }; losses: { count: number; quantity: number; cost: number }; transfers: { count: number } };
};
export function closingPdf(row: Closing): ClubReport {
  const { sales, entries, consumption, losses, transfers } = row.snapshot;
  const approved = row.status === 'APROVADO';
  return {
    title: `Termo de fechamento operacional nº ${row.number}`, module: 'Fechamentos', fileName: `fechamento-${row.number}`,
    details: [`Período: ${pdfDate(row.periodStart)} a ${pdfDate(row.periodEnd)} | Local: ${row.location?.name || 'Todos os locais'}`,
      `Situação: ${approved ? 'Aprovado' : 'Aguardando aprovação'}`, `Criado por: ${row.createdBy?.name || '-'} | ${pdfDateTime(row.createdAt)}`,
      `Aprovação: ${approved ? `${row.approvedBy?.name || '-'} | ${pdfDateTime(row.approvedAt)}` : 'Não registrada'}`,
      'Quantidades são os totais registrados no fechamento, sem separação por unidade.'],
    sections: [
      { title: 'Indicadores registrados no fechamento', headers: ['Movimento', 'Registros', 'Quantidade', 'Valor / custo'], numeric: [1, 2, 3],
        rows: [['Vendas', sales.count, '-', pdfMoney(sales.revenue)], ['Descontos em vendas', '-', '-', pdfMoney(sales.discount)],
          ['Entradas', entries.count, pdfQuantity(entries.quantity), '-'], ['Transferências', transfers.count, '-', '-'],
          ['Consumo (inclui perdas)', consumption.count, pdfQuantity(consumption.quantity), pdfMoney(consumption.cost)],
          ['Perdas e avarias', losses.count, pdfQuantity(losses.quantity), pdfMoney(losses.cost)]] },
      ...(row.notes ? [{ headers: ['Observações'], rows: [[row.notes]] }] : []),
    ],
  };
}

export function reservationPdf(row: ClubReservation): ClubReport {
  const labels: Record<string, string> = { PENDENTE_PAGAMENTO: 'Pendente de pagamento', CONFIRMADA: 'Confirmada', ATIVA: 'Ativa', CONCLUIDA: 'Concluída', CANCELADA: 'Cancelada', EXPIRADA: 'Expirada' };
  return {
    title: ['CONFIRMADA', 'ATIVA', 'CONCLUIDA'].includes(row.status) ? 'Comprovante de reserva de quiosque' : 'Registro de reserva de quiosque',
    module: 'Clube', fileName: `reserva-quiosque-${row.id}`,
    details: [`Reserva: ${row.id}`, `Situação: ${labels[row.status] || row.status}`],
    sections: [{ headers: ['Campo', 'Registro'], rows: [
      ['Quiosque', row.kiosk.name], ['Início', pdfDateTime(row.startsAt)], ['Término', pdfDateTime(row.endsAt)],
      ['Comanda', row.cardMasked || 'Não informada'], ['Pessoas', row.people], ['Valor da reserva', pdfMoney(row.amount)],
      ['Pagamento', row.paymentMode === 'SIMULADO' ? 'Simulado - não comprova pagamento' : 'O documento não comprova pagamento'],
    ] }],
  };
}

type CommandStatement = {
  cardMasked: string; status: string; opening: string | null; closing: string | null;
  data: { type: string; createdAt: string; previousValue: string; movedValue: string; newValue: string; reason: string;
    paymentMethod?: string | null; paymentLabel?: string | null; user: Named; sale?: { number: number } | null }[];
};
export const commandStatuses: Record<string, string> = { ATIVA: 'Ativa', BLOQUEADA: 'Bloqueada', ENCERRADA: 'Encerrada' };
export const commandMovements: Record<string, string> = { RECARGA: 'Recarga', AJUSTE: 'Ajuste', ZERAGEM: 'Zeragem', CONSUMO: 'Consumo', ESTORNO: 'Estorno de venda', DEVOLUCAO: 'Devolução de saldo' };
export const commandPayments: Record<string, string> = { PIX: 'PIX', DINHEIRO: 'Dinheiro', CARTAO_DEBITO: 'Cartão de débito', CARTAO_CREDITO: 'Cartão de crédito', CHEQUE: 'Cheque' };

export function commandStatementPdf(row: CommandStatement, from: string, to: string): ClubReport {
  const details = [`Comanda: ${row.cardMasked} | Situação atual: ${commandStatuses[row.status] || row.status}`,
    `Período: ${from ? pdfDate(from) : 'sem limite inicial'} a ${to ? pdfDate(to) : 'sem limite final'} | Horário de Brasília`,
    `Movimentações no período: ${row.data.length}`];
  if (row.opening !== null && row.closing !== null) details.push(`Saldo anterior ao primeiro movimento: ${pdfMoney(row.opening)} | Após o último: ${pdfMoney(row.closing)}`);
  else if (row.data.length) details.push('Saldos do período indisponíveis: a sequência de movimentos não é contínua.');
  return {
    title: 'Extrato individual de comanda', module: 'Comandas', fileName: 'extrato-comanda', landscape: true, details,
    sections: [{ headers: ['Data e hora', 'Movimento', 'Pagamento', 'Anterior', 'Movimento (R$)', 'Saldo', 'Operador', 'Motivo / Venda'], numeric: [3, 4, 5],
      rows: row.data.map((item) => [pdfDateTime(item.createdAt), commandMovements[item.type] || item.type,
        item.paymentLabel || (item.paymentMethod ? commandPayments[item.paymentMethod] || item.paymentMethod : '-'), pdfMoney(item.previousValue), pdfMoney(item.movedValue),
        pdfMoney(item.newValue), item.user.name, [item.reason, item.sale && `Venda nº ${item.sale.number}`].filter(Boolean).join(' | ')]) }],
  };
}
