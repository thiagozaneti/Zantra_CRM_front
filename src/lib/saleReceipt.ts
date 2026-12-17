import { pdfMoney } from './clubReportPdf';
import { productLabel } from './productLabel';
import { saleSlips } from '../../desktop/app/slips.mjs';
import { downloadSlips, printSlips } from './thermalReceipt';

export type ReceiptSale = {
  number: number;
  createdAt: string;
  status: string;
  location: { name: string };
  registeredBy: { name: string };
  paymentMethod: string;
  paymentLabel?: string | null;
  receiptCard?: string | null;
  commandBalanceBefore?: string | number | null;
  commandBalanceAfter?: string | number | null;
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

export function receiptRows(sale: ReceiptSale): string[][] {
  return sale.items.map((item, index) => [
    String(index + 1).padStart(3, '0'),
    item.product.sku || item.product.barcode || '—',
    productLabel(item.product),
    `${Number(item.quantity).toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${item.product.unit}`,
    pdfMoney(item.unitPrice), pdfMoney(item.total),
  ]);
}

export function downloadSaleReceipt(sale: ReceiptSale) {
  return downloadSlips(saleSlips(sale), `comprovante-venda-${sale.number}`);
}

export function printSaleReceipt(sale: ReceiptSale, reprint = false) {
  printSlips(saleSlips(sale, reprint), `Comprovante de venda ${sale.number}`);
}
