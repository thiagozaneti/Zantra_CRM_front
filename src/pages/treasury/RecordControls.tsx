import Notice from '../../components/Notice';
import { useEffect, useState } from 'react';
import { emptyResults, FilterBar, Pagination, ResultsSummary } from '../../components/DataControls';
import { ContactOption, getRecord, Kind, reportQuery } from './records';
import { Page } from './treasuryApi';

export function useRecords<T>(path: string, query: URLSearchParams, version: number, enabled = true) {
  const key = query.toString();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError('');
    if (!enabled) return;
    getRecord<T>(path, new URLSearchParams(key), controller.signal)
      .then((row) => { if (!controller.signal.aborted) setData(row); })
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [path, key, version, enabled]);
  return { data, error };
}

export function useContactOptions(scope: 'statements' | 'receipts' | 'meals', kind: Kind) {
  return useRecords<ContactOption[]>(`/treasury/contacts/${scope}/${kind}`, reportQuery({}), 0);
}

export function ContactSelect({ label, value, onChange, options, required, current }: {
  label: string; value: string; onChange: (value: string) => void; options: ContactOption[]; required?: boolean;
  current?: { id: string; name: string };
}) {
  return <label className="grid gap-1 text-sm">{label}<select value={value} required={required} onChange={(event) => onChange(event.target.value)}>
    <option value="">{required ? 'Selecione' : 'Todos'}</option>
    {current && !options.some((option) => option.id === current.id) && <option value={current.id}>{current.name} (histórico)</option>}
    {options.map((option) => <option key={option.id} value={option.id}>{option.name}{option.active ? '' : ' (inativo)'}</option>)}
  </select></label>;
}

export function PeriodFields({ from, to, onChange, endDate }: { from: string; to: string; onChange: (field: 'from' | 'to', value: string) => void; endDate?: boolean }) {
  return <>
    <label className="grid gap-1 text-sm">{endDate ? 'Fim do período a partir de' : 'De'}<input type="date" value={from} onChange={(event) => onChange('from', event.target.value)}/></label>
    <label className="grid gap-1 text-sm">Até<input type="date" min={from || undefined} value={to} onChange={(event) => onChange('to', event.target.value)}/></label>
  </>;
}

export { FilterBar, Pagination };
export function ReadState({ pending, error, onRetry }: { pending: boolean; error?: string; onRetry: () => void }) {
  if (error) return <Notice tone="error">{error} <button type="button" onClick={onRetry} className="underline">Tentar novamente</button></Notice>;
  if (pending) return <p role="status">Carregando...</p>;
  return null;
}

export function RecordsTable<T>({ rows, columns, numericColumns = [], filters = [], emptyMessage, row, actions, onPage }: {
  rows: Page<T>; columns: string[]; numericColumns?: number[]; filters?: string[]; emptyMessage?: string;
  row: (record: T) => (string | number)[]; actions?: (record: T) => React.ReactNode; onPage: (page: number) => void;
}) {
  const cellClass = (index: number) => numericColumns.includes(index) ? 'numeric p-3' : 'p-3';
  return <>
    <ResultsSummary filters={filters} total={rows.pagination.total} />
    <div className="card sticky-table-scroll" role="region" aria-label="Tabela de lançamentos" tabIndex={0}><table className="w-full min-w-[550px] text-left text-sm">
      <thead className="bg-surface-100"><tr>{columns.map((name, index) => <th scope="col" className={cellClass(index)} key={name}>{name}</th>)}{actions && <th scope="col" className="p-3">Ações</th>}</tr></thead>
      <tbody>{rows.data.map((record, index) => <tr key={(record as { id?: string }).id ?? index} className="border-t">{row(record).map((value, i) => <td className={cellClass(i)} key={i}>{value}</td>)}{actions && <td className="p-3"><div className="flex flex-wrap gap-3">{actions(record)}</div></td>}</tr>)}</tbody>
    </table>{!rows.data.length && <p className="p-5 text-surface-600">{emptyMessage ?? emptyResults(filters.length > 0)}</p>}</div>
    <Pagination {...rows.pagination} onChange={onPage}/>
  </>;
}
