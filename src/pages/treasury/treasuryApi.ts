import { request } from '../../lib/api';

export type Settings = { lockedUntil: string | null; updatedAt: string | null; updatedBy: { name: string } | null };
export type CashInput = { date: string; description: string; complement: string; direction: 'ENTRADA' | 'SAIDA'; amount: string };
export type CashRow = CashInput & { id: string; number: number; balance: string };
export type Page<T> = { data: T[]; pagination: { page: number; pages: number; total: number } };
export type CashPage = Page<CashRow> & { summary: { opening: string; incoming: string; outgoing: string; closing: string } };
export type DailyInput = { date: string; locationId: string; brand: string; amount: string };
export type DailyRow = DailyInput & { id: string; location: { id: string; name: string } };
export type DailyPage = Page<DailyRow> & { totalAmount: string };
export type Point = DailyRow['location'] & { active: boolean; allowsSale: boolean };

async function send(path: string, method: string, body: object) {
  return request(path, { method, body: JSON.stringify(body) });
}

export const treasuryApi = {
  settings: (): Promise<Settings> => request('/treasury/settings'),
  cash: (params: URLSearchParams, report = false, signal?: AbortSignal): Promise<CashPage> =>
    request(`/treasury/cash${report ? '/report' : ''}?${params}`, { signal }),
  saveCash: (id: string, data: CashInput, editing: boolean) =>
    editing ? send(`/treasury/cash/${id}`, 'PUT', data) : send('/treasury/cash', 'POST', { ...data, id }),
  cancelCash: (id: string, reason: string) => send(`/treasury/cash/${id}`, 'DELETE', { reason }),
  points: (signal?: AbortSignal): Promise<Point[]> => request('/treasury/daily/locations', { signal }),
  daily: (params: URLSearchParams, report = false, signal?: AbortSignal): Promise<DailyPage> =>
    request(`/treasury/daily${report ? '/report' : ''}?${params}`, { signal }),
  saveDaily: (id: string, data: DailyInput, editing: boolean) =>
    editing ? send(`/treasury/daily/${id}`, 'PUT', data) : send('/treasury/daily', 'POST', { ...data, id }),
  cancelDaily: (id: string, reason: string) => send(`/treasury/daily/${id}`, 'DELETE', { reason }),
  saveSettings: (lockedUntil: string | null): Promise<Settings> => request('/treasury/settings', {
    method: 'PUT', body: JSON.stringify({ lockedUntil }),
  }),
};

export function formatDate(value: string) {
  return value.slice(0, 10).split('-').reverse().join('/');
}

export function currentDate() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export const currency = (value: string) => Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const inputMoney = (value: string) => value.trim().replace(',', '.');
export const isLocked = (date: string, limit?: string | null) => !!limit && date.slice(0, 10) <= limit.slice(0, 10);

export async function downloadTreasuryReport(title: string, period: string, headers: string[], rows: string[][], summary: string[], expenses: string[][] = []) {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFontSize(16);
  doc.text(title, 14, 16);
  doc.setFontSize(10);
  const lines = [period, ...summary].flatMap((line) => doc.splitTextToSize(line, 265) as string[]);
  doc.text(lines, 14, 24);
  autoTable(doc, { startY: 28 + lines.length * 4, head: [headers], body: rows, styles: { fontSize: 9 } });
  if (expenses.length) autoTable(doc, { head: [['Despesa', 'Valor']], body: expenses, styles: { fontSize: 9 } });
  doc.save(`${title.toLowerCase().replace(/\s+/g, '-')}.pdf`);
}
