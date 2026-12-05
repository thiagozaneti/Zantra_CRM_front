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
    product: { name: string; unit: string; sku?: string | null; barcode?: string | null };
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
