import type { jsPDF } from 'jspdf';
import { clubFooter, clubHeader, loadClubLogo, pdfInk, pdfMargin, pdfMuted, pdfRule } from '../../lib/clubPdf';
import { type Receipt, receiptPaymentMethods } from './records';
import { centsCurrency, moneyInWords, toCents } from './pdfMoney';

const dateLabel = (value: string) => value.slice(0, 10).split('-').reverse().join('/');
const issuerText = 'RECEBI da empresa RIO DAS PEDRAS COUNTRY CLUB, CNPJ: 47.061.015/0001-23, com sede na Rodovia Brigadeiro Faria Lima, km 432, na cidade de Barretos - SP, a importância acima descrita, referente a:';

function recipientDocument(value?: string | null) {
  const digits = value?.replace(/\D/g, '') || '';
  if (digits.length === 11) return `CPF: ${digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')}`;
  if (digits.length === 14) return `CNPJ: ${digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')}`;
  return `CPF/CNPJ: ${value || 'Não informado'}`;
}

export function renderReceipt(doc: jsPDF, receipt: Receipt, logo: Uint8Array) {
  const right = doc.internal.pageSize.getWidth() - pdfMargin;
  const width = right - pdfMargin;
  let y = clubHeader(doc, logo, `Recibo nº ${receipt.number}`, [`Data do recibo: ${dateLabel(receipt.date)}`]);
  doc.setFillColor('#EEF2F6').rect(pdfMargin, y, width, 16, 'F');
  doc.setFont('helvetica', 'bold').setTextColor(pdfInk).setFontSize(11);
  doc.text('VALOR DO RECIBO', pdfMargin + 5, y + 10);
  doc.setFontSize(19);
  doc.text(centsCurrency(toCents(receipt.amount)), right - 5, y + 11, { align: 'right' });
  y += 23;

  const write = (value: string, { bold = false, size = 11, color = pdfInk } = {}) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(color);
    const lines = doc.splitTextToSize(value, width) as string[];
    for (const line of lines) {
      if (y > 274) {
        doc.addPage();
        y = clubHeader(doc, logo, `Recibo nº ${receipt.number} - continuação`);
        doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(color);
      }
      doc.text(line, pdfMargin, y);
      y += size * 0.46;
    }
    y += 2;
  };
  write(moneyInWords(receipt.amount).toLocaleUpperCase('pt-BR'), { bold: true });
  y += 3;
  if (receipt.cancelledAt) {
    write(`RECIBO CANCELADO EM ${dateLabel(receipt.cancelledAt)}`, { bold: true, color: '#9B2424' });
  } else {
    write(issuerText);
  }
  write(`Evento: ${receipt.event || 'Não informado'}`);
  write(`Serviço prestado: ${receipt.description}`, { bold: true });
  if (receipt.statement) write(`Prestação de contas vinculada: nº ${receipt.statement.number}`, { size: 10, color: pdfMuted });
  y += 4;
  write(`Data do pagamento: ${receipt.paymentDate ? dateLabel(receipt.paymentDate) : 'Não informada'}`);
  write(`Forma de pagamento: ${receipt.paymentMethod ? receiptPaymentMethods[receipt.paymentMethod] : 'Não informada'}`);
  y += 4;
  write(`Nome: ${receipt.contactName}`);
  write(`Endereço: ${receipt.contactAddress || 'Não informado'}`);
  write(recipientDocument(receipt.document));
  write(`Telefone: ${receipt.contactPhone || 'Não informado'}`);

  if (!receipt.cancelledAt) {
    y += 7;
    if (y > 244) {
      doc.addPage();
      y = clubHeader(doc, logo, `Recibo nº ${receipt.number} - assinatura`);
    }
    doc.setDrawColor(pdfRule).line(pdfMargin, y + 22, pdfMargin + 108, y + 22);
    doc.setLineDashPattern([1, 1], 0).rect(right - 55, y, 55, 24).setLineDashPattern([], 0);
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(pdfMuted);
    doc.text('Assinatura do destinatário', pdfMargin, y + 27);
    doc.text('Espaço para carimbo físico', right - 27.5, y + 29, { align: 'center' });
  }
  clubFooter(doc);
}

export async function downloadReceipt(receipt: Receipt) {
  const [{ default: jsPDF }, logo] = await Promise.all([import('jspdf'), loadClubLogo()]);
  const doc = new jsPDF({ format: 'a4' });
  renderReceipt(doc, receipt, logo);
  doc.save(`recibo-${receipt.number}${receipt.cancelledAt ? '-cancelado' : ''}.pdf`);
}
