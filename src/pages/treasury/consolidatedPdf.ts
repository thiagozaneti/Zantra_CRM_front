import { pdfMoney, type ClubReport, type PdfSection } from '../../lib/clubReportPdf';
import { centsCurrency, toCents } from './pdfMoney';
import { type Receipt, type Statement, kinds } from './records';
import { formatDate, type CashPage, type CashRow, type DailyPage, type DailyRow } from './treasuryApi';

const money = (value: string) => centsCurrency(toCents(value));
const sum = <T>(rows: T[], amount: (row: T) => string) => rows.reduce((total, row) => total + toCents(amount(row)), 0n);

export function statementReport(rows: Statement[], details: string[]): ClubReport {
  const active = rows.filter((row) => !row.cancelledAt);
  const fields = [['Valor bruto', 'gross'], ['Arrendamento', 'rent'], ['Energia', 'energy'], ['Outras deduções', 'expensesTotal'], ['Valor a pagar', 'net']] as const;
  return {
    title: 'Consolidado de prestações de contas', module: 'Tesouraria', fileName: 'consolidado-prestacoes', landscape: true,
    details: [...details, `Registros: ${rows.length} | Vigentes: ${active.length} | Cancelados: ${rows.length - active.length}`],
    sections: [
      { headers: ['Nº', 'Arrendatário', 'Período', ...fields.map(([name]) => name), 'Situação'], numeric: [3, 4, 5, 6, 7],
        rows: rows.map((row) => [row.number, row.contactName, `${formatDate(row.start)} a ${formatDate(row.end)}`, ...fields.map(([, key]) => money(row[key])), row.cancelledAt ? 'Cancelada' : 'Vigente']) },
      { title: 'Totais das prestações vigentes', headers: fields.map(([name]) => name), numeric: [0, 1, 2, 3, 4],
        rows: [fields.map(([, key]) => centsCurrency(sum(active, (row) => row[key]))) ] },
    ],
  };
}

export function receiptsReport(rows: Receipt[], details: string[]): ClubReport {
  const totals = new Map<string, { name: string; status: string; count: number; amount: bigint }>();
  for (const row of rows) {
    const status = row.cancelledAt ? 'Cancelado' : 'Emitido';
    const key = JSON.stringify([row.contactId ?? [row.contactName, row.document], status]);
    const group = totals.get(key) ?? { name: row.contactName, status, count: 0, amount: 0n };
    group.count++;
    group.amount += toCents(row.amount);
    totals.set(key, group);
  }
  return {
    title: 'Relatório de recibos', module: 'Tesouraria', fileName: 'relatorio-recibos', landscape: true,
    details: [...details, `Registros: ${rows.length}. Valores de recibos não representam desembolso.`],
    sections: [
      { headers: ['Nº', 'Data do recibo', 'Tipo', 'Destinatário', 'Referente a', 'Valor', 'Situação'], numeric: [5],
        rows: rows.map((row) => [row.number, formatDate(row.date), kinds[row.kind], row.contactName, row.description, money(row.amount), row.cancelledAt ? 'Cancelado' : 'Emitido']) },
      { title: 'Totais por destinatário e situação', headers: ['Destinatário', 'Situação', 'Registros', 'Valor'], numeric: [2, 3],
        rows: [...totals.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map((row) => [row.name, row.status, row.count, centsCurrency(row.amount)]) },
      { title: 'Totais por situação', headers: ['Situação', 'Registros', 'Valor'], numeric: [1, 2], rows: [false, true].map((cancelled) => {
        const group = rows.filter((row) => Boolean(row.cancelledAt) === cancelled);
        return [cancelled ? 'Cancelados' : 'Emitidos', group.length, centsCurrency(sum(group, (row) => row.amount))];
      }) },
    ],
  };
}

export function subtotals<T>(rows: T[], title: string, label: (row: T) => string, amount: (row: T) => string, keyOf = label): PdfSection {
  const groups = new Map<string, { name: string; value: bigint }>();
  for (const row of rows) {
    const key = keyOf(row);
    const group = groups.get(key) ?? { name: label(row), value: 0n };
    group.value += toCents(amount(row));
    groups.set(key, group);
  }
  return { title, headers: ['Grupo', 'Total'], numeric: [1], rows: [...groups.values()].map(({ name, value }) => [name, centsCurrency(value)]) };
}

export const cashHeaders = ['Data', 'Histórico', 'Complemento', 'Entrada', 'Saída', 'Saldo'];
export const cashCells = (row: CashRow) => [formatDate(row.date), row.description, row.complement || '—',
  row.direction === 'ENTRADA' ? pdfMoney(row.amount) : '—',
  row.direction === 'SAIDA' ? pdfMoney(row.amount) : '—', pdfMoney(row.balance)];
export const cashMonthTotals = (result: CashPage) => [
  ['Saldo anterior', result.summary.opening], ['Entradas do mês', result.summary.incoming],
  ['Saídas do mês', result.summary.outgoing], ['Saldo final do mês', result.summary.closing],
];

export function cashReport(data: CashPage, month: string, search: string, conference: boolean): ClubReport {
  const details = [`Mês: ${month.split('-').reverse().join('/')} | Registros: ${data.data.length}`];
  if (conference) details.push('Documento para conferência manual. Não registra fechamento ou aprovação no sistema.');
  else if (search) details.push(`Busca: ${search}. Os saldos consideram todos os lançamentos vigentes do mês.`);
  return {
    title: conference ? 'Termo de conferência do cofre' : 'Relatório mensal do cofre',
    module: 'Tesouraria', fileName: `cofre-${conference ? 'conferencia-' : ''}${month}`, details,
    sections: [{ headers: ['Resumo do mês', 'Valor'], numeric: [1], rows: cashMonthTotals(data).map(([label, value]) => [label, pdfMoney(value)]) },
      { headers: cashHeaders, rows: data.data.map(cashCells), numeric: [3, 4, 5] }],
    signatures: conference ? ['Responsável pelo cofre', 'Responsável pela conferência'] : undefined,
  };
}

export const dailyHeaders = ['Data', 'Ponto de venda', 'Bandeira', 'Total'];
export const dailyCells = (row: DailyRow) => [formatDate(row.date), row.location.name, row.brand, pdfMoney(row.amount)];

export function dailyReport(data: DailyPage, details: string[]): ClubReport {
  return {
    title: 'Relatório de valores diários', module: 'Tesouraria', fileName: 'valores-diarios',
    details: [...details, `Registros: ${data.data.length} | Total dos registros: ${pdfMoney(data.totalAmount)}`],
    sections: [{ headers: dailyHeaders, rows: data.data.map(dailyCells), numeric: [3] },
      subtotals(data.data, 'Subtotal por ponto', (row) => row.location.name, (row) => row.amount, (row) => row.locationId),
      subtotals(data.data, 'Subtotal por bandeira', (row) => row.brand, (row) => row.amount),
      subtotals(data.data, 'Subtotal por data', (row) => formatDate(row.date), (row) => row.amount)],
  };
}
