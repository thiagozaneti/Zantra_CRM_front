import { downloadClubReport, pdfDateTime, pdfMoney, type ClubReport } from './clubReportPdf';
import { productLabel } from './productLabel';

export type ReceiptSale = {
  number: number;
  createdAt: string;
  status: string;
  location: { name: string };
  registeredBy: { name: string };
  paymentMethod: string;
  customerName?: string | null;
  subtotal: number | string;
  discount: number | string;
  totalAmount: number | string;
  items: Array<{
    quantity: number;
    unitPrice: number | string;
    total: number | string;
    product: { name: string; unit: string; sku?: string | null; barcode?: string | null; deletedAt?: string | null };
  }>;
};

const methods: Record<string, string> = {
  PIX: 'PIX', DINHEIRO: 'Dinheiro', CARTAO_DEBITO: 'Cartão de débito',
  CARTAO_CREDITO: 'Cartão de crédito', COMANDA: 'Comanda RFID', OUTRO: 'Outro',
};
const money = pdfMoney;

export function receiptRows(sale: ReceiptSale): string[][] {
  return sale.items.map((item, index) => [
    String(index + 1).padStart(3, '0'),
    item.product.sku || item.product.barcode || '—',
    productLabel(item.product),
    `${Number(item.quantity).toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${item.product.unit}`,
    money(item.unitPrice),
    money(item.total),
  ]);
}

export function saleReceiptReport(sale: ReceiptSale): ClubReport {
  const status = sale.status === 'CONCLUIDA' ? 'Concluída' : 'Estornada';
  return {
    title: `Comprovante de venda nº ${sale.number}`, module: 'Frente de Vendas', fileName: `comprovante-venda-${sale.number}`,
    details: [`Data: ${pdfDateTime(sale.createdAt)} | Situação: ${status}`, `Local: ${sale.location.name} | Operador: ${sale.registeredBy.name}`,
      `Pagamento: ${methods[sale.paymentMethod] || sale.paymentMethod}`, ...(sale.customerName ? [`Cliente: ${sale.customerName}`] : []),
      'Comprovante de operação. Não é documento fiscal.'],
    sections: [
      { headers: ['Item', 'Código', 'Descrição', 'Qtde.', 'Unitário', 'Total'], rows: receiptRows(sale), numeric: [3, 4, 5] },
      { headers: ['Subtotal', 'Desconto', 'Total da venda'], rows: [[money(sale.subtotal), money(sale.discount), money(sale.totalAmount)]], numeric: [0, 1, 2] },
    ],
  };
}

export function downloadSaleReceipt(sale: ReceiptSale) {
  return downloadClubReport(saleReceiptReport(sale));
}

export function printSaleReceipt(sale: ReceiptSale, reprint = false) {
  const frame = document.createElement('iframe');
  frame.title = 'Comprovante térmico';
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:80mm;height:1px;border:0;pointer-events:none';
  document.body.append(frame);

  try {
    const view = frame.contentWindow;
    const doc = frame.contentDocument;
    if (!doc || !view || typeof view.print !== 'function') throw new Error('Impressão do navegador indisponível');

    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, value?: string) => {
      const element = doc.createElement(tag);
      if (value !== undefined) element.textContent = value;
      return element;
    };
    doc.documentElement.lang = 'pt-BR';
    doc.title = `Comprovante de venda ${sale.number}`;
    doc.head.append(make('style', `
      @page { margin: 0; }
      * { box-sizing: border-box; }
      html, body { margin: 0; padding: 0; background: white; color: black; }
      main { width: 100%; max-width: 76mm; margin: 0 auto; padding: 2mm; font: 10pt/1.25 Arial, sans-serif; overflow-wrap: break-word; }
      h1, p { margin: 0 0 1mm; }
      h1 { font-size: 12pt; }
      header, footer { text-align: center; }
      section { margin: 2mm 0; border-top: 1px dashed black; padding-top: 1mm; }
      .line { display: flex; justify-content: space-between; gap: 2mm; }
      .amount { white-space: nowrap; }
      .item, header, footer, .totals { break-inside: avoid; page-break-inside: avoid; }
      .item { padding: 1mm 0; }
      .total { font-size: 12pt; font-weight: bold; }
    `));
    const receipt = make('main');
    const heading = make('header');
    heading.append(make('h1', 'Rio das Pedras Country Club'), make('p', `Comprovante de venda nº ${sale.number}`));
    if (reprint) heading.append(make('strong', 'REIMPRESSÃO'));
    if (sale.status === 'ESTORNADA') heading.append(make('p', 'VENDA ESTORNADA'));
    receipt.append(heading, make('p', pdfDateTime(sale.createdAt)), make('p', `Local: ${sale.location.name}`),
      make('p', `Operador: ${sale.registeredBy.name}`));
    if (sale.customerName) receipt.append(make('p', `Cliente: ${sale.customerName}`));

    const line = (label: string, value: string) => {
      const row = make('p');
      row.className = 'line';
      const amount = make('span', value);
      amount.className = 'amount';
      row.append(make('span', label), amount);
      return row;
    };
    const items = make('section');
    for (const [number, code, description, quantity, unitPrice, total] of receiptRows(sale)) {
      const item = make('div');
      item.className = 'item';
      const label = code === '—' ? description : `${code} - ${description}`;
      item.append(make('strong', `${number} ${label}`), line(`${quantity} × ${unitPrice}`, total));
      items.append(item);
    }
    const totals = make('section');
    totals.className = 'totals';
    const total = line('Total', money(sale.totalAmount));
    total.classList.add('total');
    totals.append(line('Subtotal', money(sale.subtotal)), line('Desconto', money(sale.discount)), total,
      make('p', `Pagamento: ${methods[sale.paymentMethod] || sale.paymentMethod}`));
    receipt.append(items, totals, make('footer', 'Não é documento fiscal.'));
    doc.body.append(receipt);

    // The event is only used to release the frame, not as proof of printing.
    let cleanupTimer: number | undefined;
    const cleanup = () => {
      if (cleanupTimer !== undefined) window.clearTimeout(cleanupTimer);
      frame.remove();
    };
    view.addEventListener('afterprint', cleanup, { once: true });
    view.print();
    if (frame.isConnected) cleanupTimer = window.setTimeout(cleanup, 60_000);
  } catch (error) {
    frame.remove();
    throw error;
  }
}
