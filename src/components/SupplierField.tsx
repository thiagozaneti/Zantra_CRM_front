import { useEffect, useState } from 'react';
import { request } from '../lib/api';

export default function SupplierField({ id, value, supplierId, onChange }: {
  id: string; value: string; supplierId: string; onChange: (name: string, id: string) => void;
}) {
  const [rows, setRows] = useState<{ id: string; name: string }[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    request('/references/suppliers', { signal: controller.signal }).then((result) => { if (!controller.signal.aborted) setRows(result); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);
  return <div className="space-y-2">
    <label htmlFor={id} className="block text-sm font-medium text-surface-700">Fornecedor</label>
    <select id={id} className="w-full" value={supplierId} onChange={(event) => {
      const row = rows.find((item) => item.id === event.target.value);
      onChange(row?.name || '', row?.id || '');
    }}>
      <option value="">Sem vínculo cadastral</option>
      {supplierId && !rows.some((row) => row.id === supplierId) && <option value={supplierId}>{value || 'Fornecedor vinculado'} (histórico)</option>}
      {rows.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
    </select>
    {!supplierId && <label className="grid gap-1 text-xs text-surface-600">Nome sem vínculo (opcional)<input value={value} maxLength={200} onChange={(event) => onChange(event.target.value, '')}/></label>}
    {failed && <p className="text-xs text-amber-800">Não foi possível carregar o cadastro de fornecedores.</p>}
  </div>;
}
