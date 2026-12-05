import type { jsPDF } from 'jspdf';
import logoUrl from '../images/LOGO-ACQUA-PARK-TOPO-SITE-300X300-1.png';

export const clubName = 'Rio das Pedras Country Club';
export const pdfMargin = 16;
export const pdfInk = '#19212B';
export const pdfMuted = '#425366';
export const pdfRule = '#C6CFD9';

let logoRequest: Promise<Uint8Array> | undefined;
export function loadClubLogo() {
  logoRequest ??= fetch(logoUrl).then(async (response) => {
    if (!response.ok) throw new Error('Não foi possível carregar a logo do clube.');
    return new Uint8Array(await response.arrayBuffer());
  }).catch((error) => { logoRequest = undefined; throw error; });
  return logoRequest;
}

export function clubHeader(doc: jsPDF, logo: Uint8Array, title: string, metadata: string[] = []) {
  const width = doc.internal.pageSize.getWidth();
  doc.setProperties({ title, author: clubName });
  doc.addImage(logo, 'PNG', pdfMargin, 12, 19, 19);
  doc.setFont('helvetica', 'bold').setTextColor(pdfInk).setFontSize(14);
  doc.text(clubName, 40, 17);
  doc.setFontSize(12);
  doc.text(title, 40, 24);
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(pdfMuted);
  const lines = metadata.flatMap((line) => doc.splitTextToSize(line, width - 40 - pdfMargin) as string[]);
  if (lines.length) doc.text(lines, 40, 30, { lineHeightFactor: 1.3 });
  const bottom = Math.max(34, 30 + lines.length * 4.6);
  doc.setDrawColor(pdfRule).line(pdfMargin, bottom, width - pdfMargin, bottom);
  return bottom + 6;
}

export function clubFooter(doc: jsPDF, label = 'Tesouraria') {
  const pages = doc.getNumberOfPages();
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(pdfMuted);
    doc.setDrawColor(pdfRule).line(pdfMargin, height - 14, width - pdfMargin, height - 14);
    doc.text(`${clubName} | ${label}`, pdfMargin, height - 9);
    doc.text(`Página ${page} de ${pages}`, width - pdfMargin, height - 9, { align: 'right' });
  }
}
