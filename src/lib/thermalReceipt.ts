import { slipHtml, type SlipRow } from '../../desktop/app/slips.mjs';

export function printSlips(slips: SlipRow[][], label: string) {
  const frame = document.createElement('iframe');
  frame.title = 'Comprovante térmico';
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:80mm;height:1px;border:0;pointer-events:none';
  document.body.append(frame);
  try {
    const view = frame.contentWindow;
    const doc = frame.contentDocument;
    if (!doc || !view || typeof view.print !== 'function') throw new Error('Impressão do navegador indisponível.');
    doc.open();
    doc.write(slipHtml(slips, 80, label));
    doc.close();
    let timer: number | undefined;
    const cleanup = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      frame.remove();
    };
    view.addEventListener('afterprint', cleanup, { once: true });
    view.print();
    if (frame.isConnected) timer = window.setTimeout(cleanup, 60_000);
  } catch (error) {
    frame.remove();
    throw error;
  }
}

export async function makeSlipPdf(slips: SlipRow[][], paper = 80) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: [paper, 220] });
  const margin = 4;
  const width = paper - 2 * margin;
  for (const [index, slip] of slips.entries()) {
    const rows = slip.map(({ text, value, style }) => {
      let size = 9;
      if (style === 'title') size = 11;
      if (style === 'order') size = 15;
      const font = ['title', 'order', 'strong'].includes(style || '') ? 'bold' : 'normal';
      doc.setFont('helvetica', font).setFontSize(size);
      const centered = ['title', 'center', 'order'].includes(style || '');
      const left: string[] = doc.splitTextToSize(text, value === undefined ? width : width * .51);
      const right: string[] = value === undefined ? [] : doc.splitTextToSize(value, width * .46);
      const step = size * .45;
      const height = style === 'divider' ? 3 : step * Math.max(left.length, right.length) + (style === 'order' ? 6 : 1);
      return { left, right, step, height, size, font, centered, style };
    });
    const height = Math.max(paper + 1, Math.ceil(2 * margin + rows.reduce((sum, row) => sum + row.height, 0)));
    doc.addPage([paper, height], 'portrait');
    if (index === 0) doc.deletePage(1);
    let top = margin;
    for (const row of rows) {
      if (row.style === 'divider') {
        doc.setLineDashPattern([.8, .8], 0).line(margin, top + 1, paper - margin, top + 1).setLineDashPattern([], 0);
      } else {
        doc.setFont('helvetica', row.font).setFontSize(row.size);
        if (row.style === 'order') doc.rect(margin, top, width, row.height - 1);
        const baseline = top + row.size * .31 + (row.style === 'order' ? 2 : 0);
        row.left.forEach((text, i) => doc.text(text, row.centered ? paper / 2 : margin, baseline + i * row.step, { align: row.centered ? 'center' : 'left' }));
        row.right.forEach((text, i) => doc.text(text, paper - margin, baseline + i * row.step, { align: 'right' }));
      }
      top += row.height;
    }
  }
  return doc;
}

export async function downloadSlips(slips: SlipRow[][], fileName: string, paper = 80) {
  const doc = await makeSlipPdf(slips, paper);
  doc.save(`${fileName}.pdf`);
}
