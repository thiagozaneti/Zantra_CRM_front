import type { jsPDF } from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import { clubFooter, clubHeader, loadClubLogo, pdfInk, pdfMargin, pdfRule } from '../../lib/clubPdf';
import { type Meal, settlements } from './records';
import { centsCurrency, toCents } from './pdfMoney';

export type MealGrouping = 'employee' | 'reference' | 'date';
export const mealGroupingLabels = { employee: 'Funcionário', reference: 'Referência (mês/ano)', date: 'Data' };
type Options = { group: MealGrouping; period: string; employee: string; mode: string };
const formatDate = (value: string) => value.slice(0, 10).split('-').reverse().join('/');
const count = (value: number) => value.toLocaleString('pt-BR');

export function mealTotals(rows: Meal[]) {
  return rows.reduce((totals, row) => {
    const amount = toCents(row.amount);
    totals.meals += row.quantity;
    totals.amount += amount;
    if (row.settlement === 'DESCONTAR') totals.deduct += amount;
    else totals.paid += amount;
    return totals;
  }, { meals: 0, amount: 0n, deduct: 0n, paid: 0n });
}

function launchInfo(row: Meal) {
  if (!row.launchedBy) return 'Não registrado';
  const time = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short',
  }).format(new Date(row.launchedBy.createdAt));
  return `${row.launchedBy.name}\n${time}`;
}

export function renderMealPdf(doc: jsPDF, rows: Meal[], options: Options, logo: Uint8Array) {
  const byEmployee = options.group === 'employee';
  const buckets = new Map<string, Meal[]>();
  for (const row of rows) {
    let key = row.date.slice(0, 10);
    if (options.group === 'reference') key = key.slice(0, 7);
    if (byEmployee) key = row.contactId;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(row);
  }

  const title = `Relatório de vale-refeição - ${mealGroupingLabels[options.group].toLocaleLowerCase('pt-BR')}`;
  const startY = clubHeader(doc, logo, title, [`Período: ${options.period}`, `Filtro: ${options.employee} | ${options.mode}`]);
  const total = mealTotals(rows);
  let y = startY;
  const pageLimit = doc.internal.pageSize.getHeight() - 19;
  const margin = { top: 16, bottom: 19, left: pdfMargin, right: pdfMargin };
  const head = byEmployee ? ['Data', 'Marm.', 'Valor', 'Situação', 'Lançado por'] : ['Data', 'Funcionário', 'Marm.', 'Valor', 'Situação', 'Lançado por'];
  const numericIndex = byEmployee ? 1 : 2;
  const tableStyles = { font: 'helvetica', fontSize: 9, cellPadding: 2.3, textColor: pdfInk, overflow: 'linebreak' as const, lineColor: pdfRule, lineWidth: 0.15 };

  for (const [key, entries] of buckets) {
    const first = entries[0];
    const jobs = [...new Set(entries.map((entry) => entry.jobTitle || 'Função não informada'))];
    let label = key.split('-').reverse().join('/');
    if (byEmployee) label = `${first.contactName} - ${jobs.length === 1 ? jobs[0] : 'Funções registradas por lançamento'}`;
    const subtotal = mealTotals(entries);
    const body: RowInput[] = entries.map((row) => {
      const values = [formatDate(row.date)];
      if (!byEmployee) values.push([row.contactName, row.jobTitle].filter(Boolean).join(' - '));
      values.push(count(row.quantity), centsCurrency(toCents(row.amount)), settlements[row.settlement], launchInfo(row));
      if (byEmployee && jobs.length > 1) values[0] += `\n${row.jobTitle || 'Função não informada'}`;
      return values;
    });
    doc.setFont('helvetica', 'bold').setFontSize(10);
    const labelHeight = (doc.splitTextToSize(label, doc.internal.pageSize.getWidth() - 2 * pdfMargin - 5) as string[]).length * 5;
    const firstRowHeight = Math.max(14, launchInfo(first).split('\n').length * 4 + 6);
    if (y + labelHeight + firstRowHeight + 22 > pageLimit) { doc.addPage(); y = margin.top; }
    autoTable(doc, {
      startY: y, margin, theme: 'grid', showHead: 'everyPage', showFoot: 'lastPage', rowPageBreak: 'avoid',
      head: [[{ content: label, colSpan: head.length, styles: { fillColor: pdfInk, textColor: '#FFFFFF', fontSize: 10 } }], head],
      body, foot: [[{ content: `Marmitas: ${count(subtotal.meals)}     Total: ${centsCurrency(subtotal.amount)}`, colSpan: head.length, styles: { halign: 'right' } }]],
      styles: tableStyles, headStyles: { fillColor: '#E9EDF1', textColor: pdfInk },
      footStyles: { fillColor: '#EEF2F6', textColor: pdfInk },
      columnStyles: { 0: { cellWidth: 25 }, [numericIndex]: { cellWidth: 18, halign: 'right' }, [numericIndex + 1]: { cellWidth: 31, halign: 'right' } },
    });
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
  }

  if (!rows.length) {
    doc.setFont('helvetica', 'normal').setFontSize(11).setTextColor(pdfInk);
    doc.text('Nenhum lançamento para os filtros selecionados.', pdfMargin, y);
    y += 9;
  }
  if (y + 25 > pageLimit) { doc.addPage(); y = margin.top; }
  doc.setDrawColor(pdfRule).setFillColor('#EEF2F6').rect(pdfMargin, y, doc.internal.pageSize.getWidth() - 2 * pdfMargin, 25, 'FD');
  doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(pdfInk);
  doc.text(`TOTAL GERAL: ${count(total.meals)} ${total.meals === 1 ? 'marmita' : 'marmitas'} - ${centsCurrency(total.amount)}`, pdfMargin + 4, y + 8);
  doc.setFont('helvetica', 'normal').setFontSize(10);
  doc.text(`A descontar no pagamento: ${centsCurrency(total.deduct)}`, pdfMargin + 4, y + 15);
  doc.text(`Já pago: ${centsCurrency(total.paid)}`, pdfMargin + 4, y + 21);
  clubFooter(doc);
}

export async function downloadMealPdf(rows: Meal[], options: Options) {
  const [{ default: jsPDF }, logo] = await Promise.all([import('jspdf'), loadClubLogo()]);
  const doc = new jsPDF({ format: 'a4' });
  renderMealPdf(doc, rows, options, logo);
  doc.save(`vale-refeicao-${options.group === 'employee' ? 'funcionario' : options.group === 'reference' ? 'referencia' : 'data'}.pdf`);
}
