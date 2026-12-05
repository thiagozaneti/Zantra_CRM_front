import { request } from '../../lib/api';

export type Kind = 'employee' | 'supplier' | 'tenant';
export const kinds: Record<Kind, string> = { employee: 'Funcionário', supplier: 'Fornecedor', tenant: 'Arrendatário' };
export type ContactOption = { id: string; name: string; active: boolean; jobTitle: string | null };
export type Contact = ContactOption & Record<Kind, boolean> & { document: string | null; address: string | null; phone: string | null; userId: string | null };
export type Statement = { id: string; number: number; contactId: string; contactName: string; start: string; end: string; rate: string; energy: string; gross: string; rent: string; expensesTotal: string; net: string; cancelledAt: string | null };
export type ItemInput = { productId: string; quantity: string; unitPrice: string };
export type ExpenseInput = { description: string; amount: string };
export type StatementDetail = Statement & { items: (ItemInput & { id: string; unit: string; productName: string; total: string; product: { deletedAt: string | null; active: boolean } })[]; expenses: (ExpenseInput & { id: string })[]; receipts: { id: string; number: number }[] };
export const receiptPaymentMethods = { PIX: 'PIX', DINHEIRO: 'Dinheiro', TRANSFERENCIA: 'Transferência bancária', CARTAO_DEBITO: 'Cartão de débito', CARTAO_CREDITO: 'Cartão de crédito', CHEQUE: 'Cheque', OUTRO: 'Outro' };
export type ReceiptPaymentMethod = keyof typeof receiptPaymentMethods;
export type ReceiptDetails = { event: string; paymentDate: string; paymentMethod: ReceiptPaymentMethod | '' };
export const emptyReceiptDetails = (): ReceiptDetails => ({ event: '', paymentDate: '', paymentMethod: '' });
export const receiptDetailsPayload = ({ event, paymentDate, paymentMethod }: ReceiptDetails) => ({
  event: event.trim() || undefined, paymentDate: paymentDate || undefined, paymentMethod: paymentMethod || undefined,
});
export type Receipt = {
  id: string; number: number; contactName: string; document: string | null; kind: Kind; date: string;
  contactId?: string;
  description: string; amount: string; cancelledAt: string | null; statement: { number: number; start: string } | null;
  event?: string | null; paymentDate?: string | null; paymentMethod?: ReceiptPaymentMethod | null;
  contactAddress?: string | null; contactPhone?: string | null;
};
export type Meal = { id: string; contactId: string; contactName: string; jobTitle: string | null; date: string; quantity: number; amount: string; settlement: 'DESCONTAR' | 'PAGO'; launchedBy?: { name: string; createdAt: string } | null };
export const settlements = { DESCONTAR: 'Descontar no pagamento', PAGO: 'Já foi pago' };
export type MealReport = import('./treasuryApi').Page<Meal> & { meals: number; totalAmount: string };

export function getRecord<T>(path: string, query?: URLSearchParams, signal?: AbortSignal): Promise<T> {
  const search = query?.toString();
  return request(search ? `${path}?${search}` : path, { signal });
}

export function writeRecord<T = unknown>(path: string, method: 'POST' | 'PUT' | 'DELETE', data: object): Promise<T> {
  return request(path, { method, body: JSON.stringify(data) });
}

export function reportQuery(filters: Record<string, string>) {
  return new URLSearchParams(Object.entries(filters).filter(([, value]) => !!value));
}
