export type SlipRow = { text: string; value?: string; style?: 'title' | 'center' | 'order' | 'divider' | 'strong' };
export type RechargeReceipt = {
  id: string; createdAt: string; cardCode: string; operator: string;
  previousBalance: string | number; amount: string | number; balance: string | number; paymentLabel: string;
};
export type ProductionTicket = {
  number?: number; saleNumber?: number; date: string; location: string; operator?: string; card?: string;
  printer?: string; paper?: number; items?: Array<{ quantity: string | number; name: string; note?: string }>;
};
export function saleSlips(sale: import('../../src/lib/saleReceipt').ReceiptSale, reprint?: boolean): SlipRow[][];
export function rechargeSlip(recharge: RechargeReceipt, reprint?: boolean): SlipRow[];
export function productionSlip(ticket: ProductionTicket, reprint?: boolean): SlipRow[];
export function slipHtml(slips: SlipRow[][], paper?: number, heading?: string): string;
