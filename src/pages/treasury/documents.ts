import { Receipt, kinds } from './records';
import { currency, formatDate } from './treasuryApi';

export async function downloadReceipt(receipt: Receipt) {
  const { default: jsPDF } = await import('jspdf');
  const doc = new jsPDF();
  doc.setFontSize(18);
  doc.text(`Recibo nº ${receipt.number}`, 18, 24);
  doc.setFontSize(11);
  const lines = [`Data: ${formatDate(receipt.date)}`, `Destinatário: ${receipt.contactName} (${kinds[receipt.kind]})`];
  if (receipt.document) lines.push(`Documento: ${receipt.document}`);
  lines.push(`Valor: ${currency(receipt.amount)}`, `Referente a: ${receipt.description}`);
  const text = lines.flatMap((line) => doc.splitTextToSize(line, 172) as string[]);
  doc.text(text, 18, 39);
  const y = 55 + text.length * 5;
  if (receipt.cancelledAt) {
    doc.setTextColor(160, 20, 20);
    doc.text('RECIBO CANCELADO', 18, y);
  } else {
    doc.line(18, y, 105, y);
    doc.text('Assinatura do destinatário', 18, y + 6);
  }
  doc.save(`recibo-${receipt.number}.pdf`);
}
