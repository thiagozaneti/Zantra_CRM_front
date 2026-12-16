import { request } from './api';

export interface Material {
  id: string;
  code: string;
  name: string;
  unit: string;
  active: boolean;
}
export interface MaterialLocation {
  id: string;
  name: string;
  acceptsEntry: boolean;
  allowsConsumption: boolean;
  allowsTransferOrigin: boolean;
  allowsTransferDestination: boolean;
}
export type MovementType = 'ENTRADA' | 'BAIXA' | 'TRANSFERENCIA';
export type MovementStatus = 'CONCLUIDA' | 'PENDENTE_CONFIRMACAO' | 'ESTORNADA' | 'CANCELADA';
export interface MaterialMovement {
  id: string;
  type: MovementType;
  status: MovementStatus;
  material: Pick<Material, 'id' | 'code' | 'name' | 'unit'>;
  origin: Pick<MaterialLocation, 'id' | 'name'> | null;
  destination: Pick<MaterialLocation, 'id' | 'name'> | null;
  destinationText: string | null;
  quantity: string;
  note: string | null;
  createdAt: string;
  createdBy: { name: string };
  reviewedAt: string | null;
  reviewedBy: { name: string } | null;
  reviewNote: string | null;
  nfeItems?: { key: string; line: number; invoiceNumber: string; supplier: string }[];
}
export interface MaterialStock {
  material: Material;
  location: Pick<MaterialLocation, 'id' | 'name'>;
  quantity: string;
}
export interface MaterialPage<T> {
  data: T[];
  pagination: { page: number; pages: number; total: number };
}
export interface MaterialOptions {
  locations: MaterialLocation[];
  materials: Pick<Material, 'id' | 'code' | 'name' | 'unit'>[];
  units: { symbol: string; label: string }[];
}
const get = (endpoint: string, params: URLSearchParams, signal?: AbortSignal) =>
  request(`/materials/${endpoint}?${params}`, { signal });
export const materialsApi = {
  options: (signal?: AbortSignal): Promise<MaterialOptions> => request('/materials/options', { signal }),
  catalog: (params: URLSearchParams, signal?: AbortSignal): Promise<MaterialPage<Material>> => get('catalog', params, signal),
  stock: (params: URLSearchParams, signal?: AbortSignal): Promise<MaterialPage<MaterialStock>> => get('stock', params, signal),
  movements: (params: URLSearchParams, signal?: AbortSignal): Promise<MaterialPage<MaterialMovement>> => get('movements', params, signal),
  available: (locationId: string, signal?: AbortSignal): Promise<{ materialId: string; quantity: string }[]> =>
    get('available', new URLSearchParams({ locationId }), signal),
  save: (data: Omit<Material, 'id'>, materialId?: string) =>
    request(`/materials/catalog${materialId ? `/${materialId}` : ''}`, { method: materialId ? 'PUT' : 'POST', body: JSON.stringify(data) }),
  move: (data: object) => request('/materials/movements', { method: 'POST', body: JSON.stringify(data) }),
  action: (id: string, action: 'confirm' | 'reverse' | 'cancel', reason?: string) =>
    request(`/materials/movements/${id}/${action}`, { method: 'POST', body: JSON.stringify({ reason }) }),
};
