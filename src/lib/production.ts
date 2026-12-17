import { request } from './api';

export type Type = { id: string; name: string; description: string | null; active: boolean; _count: { products: number } };
export type Printer = { id: string; name: string; queue: string; active: boolean; connection: 'LOCAL' | 'REDE'; paper: 58 | 80; stationId: string | null };
export type Station = { id: string; label: string; active: boolean; pairedAt: string | null };
export type Local = { id: string; name: string };
export type Position = { key: string; x: number; y: number };
export type Link = { typeId: string; printerId: string };
export type Draft = { active: boolean; types: string[]; printerIds: string[]; nodes: Position[]; routes: Link[] };
export type Mesh = Draft & { revision: number; location: Local; printers: Printer[]; stations: Station[] };
export type Product = { id: string; name: string; sku: string | null; productionTypeId: string | null };
export type Job = {
  id: string; status: string; attempts: number; error?: string; reprint: boolean; createdAt: string;
  station?: { label: string }; order: { saleId: string; number: number; revision: number; sale: { status: string } };
  ticket: { saleNumber: number; operator: string; date: string; location: string; number?: number; card?: string; printer?: string; paper?: number; items: { name: string; quantity: number; unit: string; note?: string }[] };
};
type Page<T> = { data: T[]; pagination: { total: number; pages: number; page: number } };
export const statuses: Record<string, string> = {
  PENDENTE: 'Aguardando Desktop disponível', RESERVADA: 'Reservada', ENVIANDO: 'Enviando',
  ENVIADA: 'Enviada ao Windows', FALHOU: 'Envio não aceito', INDETERMINADA: 'Envio sem confirmação',
  SEM_ROTA: 'Sem rota', CANCELADA: 'Cancelada',
};
const send = (url: string, method: string, body?: unknown) => request('/production' + url, { method, body: body === undefined ? undefined : JSON.stringify(body) });
export const productionApi = {
  locations: (): Promise<Local[]> => send('/locations', 'GET'),
  types: (): Promise<Type[]> => send('/types', 'GET'),
  typeOptions: (): Promise<Pick<Type, 'id' | 'name'>[]> => send('/types/options', 'GET'),
  mesh: (id: string): Promise<Mesh> => send(`/locations/${id}`, 'GET'),
  saveMesh: (id: string, revision: number, draft: Draft): Promise<{ revision: number }> => send(`/locations/${id}`, 'PUT', {
    revision, active: draft.active, types: draft.types, printers: draft.printerIds, layout: draft.nodes, routes: draft.routes,
  }),
  saveType: (data: Omit<Type, 'id' | '_count'>, id?: string) => send(id ? `/types/${id}` : '/types', id ? 'PUT' : 'POST', data),
  savePrinter: (local: string, data: Omit<Printer, 'id'>, id?: string) => send(`/locations/${local}/printers${id ? '/' + id : ''}`, id ? 'PUT' : 'POST', data),
  createStation: (local: string, label: string): Promise<{ station: Station; pairingCode: string }> => send(`/locations/${local}/stations`, 'POST', { label }),
  revokeStation: (local: string, id: string) => send(`/locations/${local}/stations/${id}`, 'DELETE'),
  products: (filters: URLSearchParams): Promise<Page<Product>> => send(`/products?${filters}`, 'GET'),
  bindProducts: (ids: string[], typeId: string | null) => send('/products', 'PUT', { ids, typeId }),
  history: (filters: URLSearchParams): Promise<Page<Job> & { unprocessed: number }> => send(`/history?${filters}`, 'GET'),
  reprint: (id: string) => send(`/history/${id}/reprint`, 'POST'),
};
