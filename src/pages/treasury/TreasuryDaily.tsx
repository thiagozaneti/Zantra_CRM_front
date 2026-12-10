import Notice from '../../components/Notice';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { displayPeriod, emptyResults, FilterBar, Pagination, ResultsSummary } from '../../components/DataControls';
import PageHeader from '../../components/PageHeader';
import FatCowIcon from '../../components/FatCowIcon';
import { hasActionPermission } from '../../components/Layout';
import { useConfirm } from '../../components/ConfirmDialog';
import { createUuid } from '../../lib/uuid';
import { useTreasuryAction } from './useTreasuryAction';
import { DailyInput, DailyPage, DailyRow, Point, currency, currentDate, formatDate, inputMoney, isLocked, treasuryApi } from './treasuryApi';
import { dailyCells as cells, dailyHeaders as headers, dailyReport } from './consolidatedPdf';
import { useAuth } from '../../context/AuthContext';
import { preferredWorkLocation } from '../../lib/workLocation';
const brands = ['VISA', 'MASTERCARD', 'ELO', 'AMERICAN EXPRESS', 'HIPERCARD'];
type DailyForm = DailyInput & { id: string; editing: boolean; originalDate: string };

export default function TreasuryDaily() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const today = currentDate();
  const from = params.get('from') || `${today.slice(0, 7)}-01`;
  const to = params.get('to') || today;
  const locationId = params.get('locationId') || '';
  const brand = params.get('brand') || '';
  const page = params.get('page') || '1';
  const [filters, setFilters] = useState({ from, to, locationId, brand });
  const [points, setPoints] = useState<Point[]>([]);
  const [pointsError, setPointsError] = useState('');
  const [result, setResult] = useState<DailyPage | null>(null);
  const [limit, setLimit] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [version, reload] = useState(0);
  const [form, setForm] = useState<DailyForm | null>(null);
  const { prompt } = useConfirm();
  const { busy, run, showToast } = useTreasuryAction();
  const canWrite = hasActionPermission('treasury:daily-write');
  const canCancel = hasActionPermission('treasury:daily-cancel');
  const activePoints = points.filter((point) => point.active && point.allowsSale);

  const reportParams = (start: string, end: string, point: string, cardBrand: string) => {
    const query = new URLSearchParams({ from: start, to: end });
    if (point) query.set('locationId', point);
    if (cardBrand.trim()) query.set('brand', cardBrand.trim());
    return query;
  };

  useEffect(() => {
    const controller = new AbortController();
    setFilters({ from, to, locationId, brand }); setResult(null); setError('');
    const query = reportParams(from, to, locationId, brand);
    query.set('page', page);
    treasuryApi.daily(query, false, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult(data); })
      .catch((err) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [from, to, locationId, brand, page, version]);

  useEffect(() => {
    const controller = new AbortController();
    setPointsError('');
    treasuryApi.points(controller.signal).then(setPoints)
      .catch((err) => { if (!controller.signal.aborted) setPointsError(err.message); });
    treasuryApi.settings().then((value) => { if (!controller.signal.aborted) setLimit(value.lockedUntil); }).catch(() => {});
    return () => controller.abort();
  }, [version]);

  const edit = (row?: DailyRow) => {
    if (row) setForm({ ...row, date: row.date.slice(0, 10), originalDate: row.date, editing: true });
    else {
      const preferredPoint = locationId || preferredWorkLocation(user?.workLocation, 'allowsSale');
      const defaultPoint = activePoints.find((point) => point.id === preferredPoint) || (activePoints.length === 1 ? activePoints[0] : undefined);
      setForm({ id: createUuid(), editing: false, date: today, originalDate: today, locationId: defaultPoint?.id || '', brand: '', amount: '' });
    }
  };

  const save = () => run(async () => {
    if (!form) return;
    const { id, editing, date, locationId: point, amount, brand: cardBrand } = form;
    await treasuryApi.saveDaily(id, { date, locationId: point, brand: cardBrand, amount: inputMoney(amount) }, editing);
    setForm(null);
    if (date < from || date > to || (locationId && locationId !== point) || (brand && !cardBrand.toUpperCase().includes(brand.toUpperCase()))) {
      setParams(reportParams(date, date, '', ''));
    }
    reload((value) => value + 1);
    showToast('success', 'Valor diário salvo.');
  });
  const cancel = (id: string) => run(async () => {
    const reason = await prompt({ title: 'Cancelar valor diário?', message: 'O registro deixa de compor os totais e fica preservado na auditoria.', label: 'Motivo', minLength: 3, type: 'danger' });
    if (!reason) return;
    await treasuryApi.cancelDaily(id, reason);
    reload((value) => value + 1);
    showToast('success', 'Valor diário cancelado.');
  });
  const report = () => run(async () => {
    const data = await treasuryApi.daily(reportParams(from, to, locationId, brand), true);
    const point = points.find((item) => item.id === locationId)?.name ?? (locationId ? data.data[0]?.location.name || 'Ponto selecionado' : 'Todos');
    const { downloadClubReport } = await import('../../lib/clubReportPdf');
    await downloadClubReport(dailyReport(data, [`Período: ${formatDate(from)} a ${formatDate(to)}`, `Ponto: ${point} | Bandeira: ${brand || 'Todas'}`]));
  });
  const blocked = form && (isLocked(form.date, limit) || (form.editing && isLocked(form.originalDate, limit)));
  const pointName = points.find((point) => point.id === locationId)?.name;

  return <div className="mx-auto max-w-6xl space-y-4">
    <PageHeader title="Valores diários" context={pointName} description="Informe um total por dia, ponto de venda e bandeira."
      actions={canWrite && <button className="btn-primary" disabled={busy || !activePoints.length} onClick={() => edit()}><FatCowIcon name="add" size={16}/>Novo lançamento</button>} />
    {pointsError && <Notice tone="error">{pointsError} <button className="underline" onClick={() => reload((value) => value + 1)}>Tentar novamente</button></Notice>}
    {!pointsError && canWrite && !activePoints.length && <p className="text-sm text-surface-600">Para lançar, é necessário ter um local ativo que permita vendas.</p>}
    {form && <form className="card grid gap-3 p-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <h2 className="font-semibold sm:col-span-2">{form.editing ? 'Editar lançamento' : 'Novo lançamento'}</h2>
      <label className="grid gap-1 text-sm">Data<input type="date" required value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })}/></label>
      <label className="grid gap-1 text-sm">Ponto de venda<select required value={form.locationId} onChange={(event) => setForm({ ...form, locationId: event.target.value })}>
        <option value="">Selecione um ponto</option>{points.filter((point) => (point.active && point.allowsSale) || point.id === form.locationId).map((point) => <option key={point.id} value={point.id}>{point.name}</option>)}
      </select></label>
      <label className="grid gap-1 text-sm">Bandeira da maquininha<input list="treasury-brands" required maxLength={80} value={form.brand} onChange={(event) => setForm({ ...form, brand: event.target.value })}/></label>
      <datalist id="treasury-brands">{brands.map((value) => <option key={value} value={value}/>)}</datalist>
      <label className="grid gap-1 text-sm">Total (R$)<input required inputMode="decimal" maxLength={15} placeholder="0,00" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })}/></label>
      {blocked && <p className="text-sm text-amber-800 sm:col-span-2">A data do lançamento está bloqueada.</p>}
      <div className="flex gap-2 sm:col-span-2"><button className="btn-primary" disabled={busy || !!blocked}>Salvar</button><button type="button" className="btn-secondary" disabled={busy} onClick={() => setForm(null)}>Voltar</button></div>
    </form>}
    <form onSubmit={(event) => { event.preventDefault(); setParams(reportParams(filters.from, filters.to, filters.locationId, filters.brand)); }}>
      <FilterBar>
        <label className="grid gap-1 text-sm">De<input type="date" required value={filters.from} onChange={(event) => setFilters({ ...filters, from: event.target.value })}/></label>
        <label className="grid gap-1 text-sm">Até<input type="date" required min={filters.from} value={filters.to} onChange={(event) => setFilters({ ...filters, to: event.target.value })}/></label>
        <label className="grid gap-1 text-sm">Filtrar por ponto<select value={filters.locationId} onChange={(event) => setFilters({ ...filters, locationId: event.target.value })}><option value="">Todos</option>{points.map((point) => <option key={point.id} value={point.id}>{point.name}</option>)}</select></label>
        <label className="grid gap-1 text-sm">Filtrar por bandeira<input maxLength={80} value={filters.brand} onChange={(event) => setFilters({ ...filters, brand: event.target.value })}/></label>
        <button className="btn-secondary">Buscar</button>
        <button type="button" className="btn-secondary" disabled={busy || !result} onClick={() => void report()}><FatCowIcon name="page_white_get" size={16}/>Relatório em PDF</button>
      </FilterBar>
    </form>
    {error && <Notice tone="error">{error} <button className="underline" onClick={() => reload((value) => value + 1)}>Tentar novamente</button></Notice>}
    {!result && !error && <p role="status">Carregando lançamentos...</p>}
    {result && <>
      <p className="font-semibold">Total dos registros filtrados: {currency(result.totalAmount)}</p>
      <ResultsSummary filters={[pointName || (locationId ? 'Ponto selecionado' : ''), displayPeriod(from, to), brand].filter(Boolean)} total={result.pagination.total} />
      <div className="card sticky-table-scroll" role="region" aria-label="Tabela de valores diários" tabIndex={0}><table className="w-full min-w-[530px] text-left text-sm">
        <thead className="bg-surface-100"><tr>{[...headers, 'Ações'].map((name, index) => <th key={name} scope="col" className={index === 3 ? 'numeric p-3' : 'p-3'}>{name}</th>)}</tr></thead>
        <tbody>{result.data.map((row) => <tr key={row.id} className="border-t">
          {cells(row).map((value, index) => <td className={index === 3 ? 'numeric p-3' : 'p-3'} key={index}>{value}</td>)}
          <td className="p-3"><div className="flex flex-wrap gap-1.5">{isLocked(row.date, limit) ? <span className="text-surface-600">Bloqueado</span> : <>
            {canWrite && <button disabled={busy} className="btn-secondary px-2 py-1" onClick={() => edit(row)}><FatCowIcon name="pencil" size={16}/>Editar</button>}
            {canCancel && <button disabled={busy} className="btn-secondary px-2 py-1 text-red-700" onClick={() => void cancel(row.id)}><FatCowIcon name="cancel" size={16}/>Cancelar lançamento</button>}
          </>}</div></td>
        </tr>)}</tbody>
      </table>{!result.data.length && <p className="p-5 text-surface-600">{emptyResults(!!(params.get('from') || params.get('to') || locationId || brand), 'Ainda não há lançamentos neste período.')}</p>}</div>
      <Pagination {...result.pagination} onChange={(next) => {
        const query = reportParams(from, to, locationId, brand); query.set('page', String(next)); setParams(query);
      }}/>
    </>}
  </div>;
}
