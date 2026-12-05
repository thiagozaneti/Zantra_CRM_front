import { request } from '../../lib/api';

export type Kind = 'employee' | 'supplier' | 'tenant';
export const kinds: Record<Kind, string> = { employee: 'Funcionário', supplier: 'Fornecedor', tenant: 'Arrendatário' };
export type ContactOption = { id: string; name: string; active: boolean; jobTitle: string | null };
export type Contact = ContactOption & Record<Kind, boolean> & { document: string | null; userId: string | null };
export type Statement = { id: string; number: number; contactId: string; contactName: string; start: string; end: string; rate: string; energy: string; gross: string; rent: string; expensesTotal: string; net: string; cancelledAt: string | null };
export type ItemInput = { productId: string; quantity: string; unitPrice: string };
export type ExpenseInput = { description: string; amount: string };
export type StatementDetail = Statement & { items: (ItemInput & { id: string; unit: string; productName: string; total: string; product: { deletedAt: string | null; active: boolean } })[]; expenses: (ExpenseInput & { id: string })[]; receipts: { id: string; number: number }[] };
export type Receipt = { id: string; number: number; contactName: string; document: string | null; kind: Kind; date: string; description: string; amount: string; cancelledAt: string | null; statement: { number: number; start: string } | null };
export type Meal = { id: string; contactId: string; contactName: string; jobTitle: string | null; date: string; quantity: number; amount: string; settlement: 'DESCONTAR' | 'PAGO' };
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
