import Notice from '../../components/Notice';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FilterBar, Pagination } from '../../components/DataControls';
import { hasActionPermission } from '../../components/Layout';
import { useConfirm } from '../../components/ConfirmDialog';
import { useTreasuryAction } from './useTreasuryAction';
import { createUuid } from '../../lib/uuid';
import { CashInput, CashPage, CashRow, currency, currentDate, downloadTreasuryReport, formatDate, inputMoney, isLocked, treasuryApi } from './treasuryApi';

const headers = ['Data', 'Histórico', 'Complemento', 'Entrada', 'Saída', 'Saldo'];
const cells = (row: CashRow) => [formatDate(row.date), row.description, row.complement || '—',
  row.direction === 'ENTRADA' ? currency(row.amount) : '—',
  row.direction === 'SAIDA' ? currency(row.amount) : '—', currency(row.balance)];
const monthTotals = (result: CashPage) => [
  ['Saldo anterior', result.summary.opening], ['Entradas do mês', result.summary.incoming],
  ['Saídas do mês', result.summary.outgoing], ['Saldo final do mês', result.summary.closing],
];

export default function TreasuryCash() {
  const [params, setParams] = useSearchParams();
  const month = params.get('month') || currentDate().slice(0, 7);
  const search = params.get('search') || '';
  const page = params.get('page') || '1';
  const [filters, setFilters] = useState({ month, search });
  const [result, setResult] = useState<CashPage | null>(null);
  const [limit, setLimit] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [version, reload] = useState(0);
  const [form, setForm] = useState<(CashInput & { id: string; editing: boolean; originalDate: string }) | null>(null);
  const { prompt } = useConfirm();
  const { busy, run, showToast } = useTreasuryAction();
  const canWrite = hasActionPermission('treasury:cash-write');
  const canCancel = hasActionPermission('treasury:cash-cancel');

  useEffect(() => {
    const controller = new AbortController();
    setFilters({ month, search }); setResult(null); setError('');
    treasuryApi.cash(new URLSearchParams({ month, search, page }), false, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult(data); })
      .catch((err) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [month, search, page, version]);
  useEffect(() => { treasuryApi.settings().then((row) => setLimit(row.lockedUntil)).catch(() => {}); }, [version]);

  const edit = (row?: CashRow) => {
    const today = currentDate();
    const date = month === today.slice(0, 7) ? today : `${month}-01`;
    if (row) setForm({ ...row, date: row.date.slice(0, 10), originalDate: row.date, editing: true });
    else setForm({ id: createUuid(), editing: false, date, originalDate: date, description: '', complement: '', direction: 'ENTRADA', amount: '' });
  };
  const save = () => run(async () => {
    if (!form) return;
    const { id, editing, originalDate: _original, ...data } = form;
    await treasuryApi.saveCash(id, { ...data, amount: inputMoney(data.amount) }, editing);
    setForm(null);
    setParams({ month: data.date.slice(0, 7), search: '' });
    reload((value) => value + 1);
    showToast('success', 'Lançamento salvo.');
  });
  const cancel = (id: string) => run(async () => {
    const reason = await prompt({ title: 'Cancelar lançamento do cofre?', message: 'O lançamento sai do saldo e fica preservado na auditoria.', label: 'Motivo', minLength: 3, type: 'danger' });
    if (!reason) return;
    await treasuryApi.cancelCash(id, reason);
    reload((value) => value + 1);
    showToast('success', 'Lançamento cancelado.');
  });
  const report = () => run(async () => {
    const data = await treasuryApi.cash(new URLSearchParams({ month, search }), true);
    const period = `Mês: ${month.split('-').reverse().join('/')}${search ? ` | Busca: ${search}` : ''}`;
    await downloadTreasuryReport('Relatório do cofre', period, headers, data.data.map(cells),
      monthTotals(data).map(([name, value]) => `${name}: ${currency(value)}`));
  });
  const blocked = form && (isLocked(form.date, limit) || (form.editing && isLocked(form.originalDate, limit)));

  return <div className="mx-auto max-w-6xl space-y-4">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-semibold">Controle de cofre</h1><p className="text-surface-600">Entradas, saídas e saldo por mês.</p></div>
      {canWrite && <button className="btn-primary" disabled={busy} onClick={() => edit()}>Novo lançamento</button>}
    </header>
    {form && <form className="card grid gap-3 p-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <h2 className="font-semibold sm:col-span-2">{form.editing ? 'Editar lançamento' : 'Novo lançamento'}</h2>
      <label className="grid gap-1 text-sm">Data<input required type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })}/></label>
      <label className="grid gap-1 text-sm">Movimento<select value={form.direction} onChange={(event) => setForm({ ...form, direction: event.target.value as CashInput['direction'] })}><option value="ENTRADA">Entrada</option><option value="SAIDA">Saída</option></select></label>
      <label className="grid gap-1 text-sm">Histórico<input required maxLength={200} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })}/></label>
      <label className="grid gap-1 text-sm">Valor (R$)<input required inputMode="decimal" maxLength={15} placeholder="0,00" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })}/></label>
      <label className="grid gap-1 text-sm sm:col-span-2">Complemento (opcional)<textarea maxLength={500} rows={2} value={form.complement} onChange={(event) => setForm({ ...form, complement: event.target.value })}/></label>
      {blocked && <p className="text-sm text-amber-800 sm:col-span-2">A data do lançamento está bloqueada.</p>}
      <div className="flex gap-2 sm:col-span-2"><button className="btn-primary" disabled={busy || !!blocked}>Salvar</button><button type="button" className="btn-secondary" disabled={busy} onClick={() => setForm(null)}>Voltar</button></div>
    </form>}
    <form onSubmit={(event) => { event.preventDefault(); setParams({ month: filters.month, search: filters.search.trim() }); }}>
      <FilterBar>
        <label className="grid gap-1 text-sm">Mês<input required type="month" value={filters.month} onChange={(event) => setFilters({ ...filters, month: event.target.value })}/></label>
        <label className="grid gap-1 text-sm">Buscar lançamento<input placeholder="Histórico ou complemento" maxLength={120} value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })}/></label>
        <button className="btn-secondary">Buscar</button>
        <button type="button" className="btn-secondary" disabled={busy || !result} onClick={() => void report()}>Relatório em PDF</button>
      </FilterBar>
    </form>
    {error && <Notice tone="error">{error} <button className="underline" onClick={() => reload((value) => value + 1)}>Tentar novamente</button></Notice>}
    {!result && !error && <p role="status">Carregando lançamentos...</p>}
    {result && <>
      <dl className="grid grid-cols-2 gap-2 rounded-sm border bg-white p-4 md:grid-cols-4">
        {monthTotals(result).map(([label, value]) => <div key={label}><dt className="text-sm text-surface-600">{label}</dt><dd className="font-semibold">{currency(value)}</dd></div>)}
      </dl>
      {search && <p className="text-sm text-surface-600">A busca filtra as linhas. Os saldos sempre consideram o mês inteiro.</p>}
      <div className="card sticky-table-scroll" role="region" aria-label="Lançamentos do cofre" tabIndex={0}><table className="w-full min-w-[720px] text-left text-sm">
        <thead className="bg-surface-100"><tr>{[...headers, 'Ações'].map((name, index) => <th key={name} scope="col" className={index >= 3 && index <= 5 ? 'numeric p-3' : 'p-3'}>{name}</th>)}</tr></thead>
        <tbody>{result.data.map((row) => <tr key={row.id} className="border-t">
          {cells(row).map((value, index) => <td className={index >= 3 ? 'numeric p-3' : 'p-3'} key={index}>{value}</td>)}
          <td className="p-3"><div className="flex gap-3">
            {isLocked(row.date, limit) ? <span className="text-surface-600">Bloqueado</span> : <>
              {canWrite && <button disabled={busy} className="text-brand-700" onClick={() => edit(row)}>Editar</button>}
              {canCancel && <button disabled={busy} className="text-red-700" onClick={() => void cancel(row.id)}>Cancelar</button>}
            </>}
          </div></td>
        </tr>)}</tbody>
      </table>{!result.data.length && <p className="p-5 text-surface-600">Nenhum lançamento encontrado.</p>}</div>
      <Pagination {...result.pagination} onChange={(next) => setParams({ month, search, page: String(next) })}/>
    </>}
  </div>;
}
