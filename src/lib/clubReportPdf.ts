import type { jsPDF } from 'jspdf';
import autoTable, { type UserOptions } from 'jspdf-autotable';
import { clubFooter, clubHeader, loadClubLogo, pdfInk, pdfMargin, pdfRule } from './clubPdf';

export type PdfSection = {
  title?: string; headers: string[]; rows: (string | number)[][]; numeric?: number[];
};
export type ClubReport = {
  title: string; module: string; fileName: string; details?: string[];
  sections: PdfSection[]; landscape?: boolean; signatures?: string[];
};

export const pdfMoney = (value: string | number) => Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const pdfQuantity = (value?: string | number | null) => value == null ? '-' :
  Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
export const pdfDate = (value?: string | null) => value ? value.slice(0, 10).split('-').reverse().join('/') : '-';
export const pdfDateTime = (value?: string | null) => value ? new Date(value).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '-';

export function renderClubReport(doc: jsPDF, logo: Uint8Array, report: ClubReport) {
  let y = clubHeader(doc, logo, report.title, report.details);
  const height = doc.internal.pageSize.getHeight();
  const width = doc.internal.pageSize.getWidth() - 2 * pdfMargin;
  for (const section of report.sections) {
    const numeric = section.numeric ?? [];
    const head: NonNullable<UserOptions['head']> = [section.headers.map((header, index) => ({
      content: header, styles: { halign: numeric.includes(index) ? 'right' : 'left' },
    }))];
    if (section.title) head.unshift([{ content: section.title, colSpan: section.headers.length, styles: { fillColor: pdfInk, textColor: '#FFFFFF' } }]);
    if (y + 30 > height - 19) { doc.addPage(); y = 16; }
    autoTable(doc, {
      startY: y, head, body: section.rows.length ? section.rows : [[{ content: 'Nenhum registro para os filtros selecionados.', colSpan: section.headers.length }]],
      theme: 'grid', margin: { top: 16, bottom: 19, left: pdfMargin, right: pdfMargin },
      styles: { fontSize: 9, cellPadding: 2.4, textColor: pdfInk, lineColor: pdfRule, lineWidth: 0.15, overflow: 'linebreak' },
      headStyles: { fillColor: '#E9EDF1', textColor: pdfInk }, showHead: 'everyPage', rowPageBreak: 'avoid',
      columnStyles: Object.fromEntries(numeric.map((i) => [i, { halign: 'right' }])),
    });
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  }
  if (report.signatures?.length) {
    if (y + 32 > height - 19) { doc.addPage(); y = 16; }
    const segment = width / report.signatures.length;
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(pdfInk).setDrawColor(pdfRule);
    report.signatures.forEach((label, i) => {
      const x = pdfMargin + segment * i;
      doc.line(x + 4, y + 19, x + segment - 4, y + 19);
      doc.text(label, x + segment / 2, y + 24, { align: 'center', maxWidth: segment - 8 });
    });
  }
  for (let page = 2; page <= doc.getNumberOfPages(); page++) {
    doc.setPage(page);
    doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(pdfInk);
    doc.text(`${report.title} - continuação`, pdfMargin, 11, { maxWidth: width });
  }
  clubFooter(doc, report.module);
}

export async function downloadClubReport(report: ClubReport) {
  const [{ default: jsPDF }, logo] = await Promise.all([import('jspdf'), loadClubLogo()]);
  const doc = new jsPDF({ format: 'a4', orientation: report.landscape ? 'landscape' : 'portrait' });
  renderClubReport(doc, logo, report);
  doc.save(`${report.fileName}.pdf`);
}
