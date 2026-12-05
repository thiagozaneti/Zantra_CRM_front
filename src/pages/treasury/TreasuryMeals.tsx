import { displayPeriod, emptyResults } from '../../components/DataControls';
import PageHeader from '../../components/PageHeader';
import FatCowIcon from '../../components/FatCowIcon';
import Notice from '../../components/Notice';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useConfirm } from '../../components/ConfirmDialog';
import { hasActionPermission } from '../../components/Layout';
import { createUuid } from '../../lib/uuid';
import { ContactSelect, FilterBar, PeriodFields, ReadState, RecordsTable, useContactOptions, useRecords } from './RecordControls';
import { getRecord, Meal, MealReport, reportQuery, settlements, writeRecord } from './records';
import { currency, currentDate, formatDate, inputMoney, isLocked, treasuryApi } from './treasuryApi';
import { useTreasuryAction } from './useTreasuryAction';

const path = '/treasury/meals';
const columns = ['Data', 'Funcionário', 'Função', 'Marmitas', 'Valor total', 'Forma de acerto'];
const cells = (row: Meal) => [formatDate(row.date), row.contactName, row.jobTitle || '—', row.quantity, currency(row.amount), settlements[row.settlement]];
const groups = { employee: 'Funcionário', reference: 'Referência (mês/ano)', date: 'Data' };
type Group = keyof typeof groups;
type Form = { id: string; contactId: string; date: string; quantity: string; amount: string; settlement: Meal['settlement'] };

function groupedRows(rows: Meal[], group: Group) {
  const buckets = new Map<string, { label: string; rows: Meal[]; quantity: number; cents: bigint }>();
  for (const row of rows) {
    const key = group === 'employee' ? row.contactId : row.date.slice(0, group === 'reference' ? 7 : 10);
    let label = row.contactName;
    if (group === 'reference') label = key.split('-').reverse().join('/');
    if (group === 'date') label = formatDate(key);
    const item = buckets.get(key) || { label, rows: [], quantity: 0, cents: 0n };
    item.rows.push(row);
    item.quantity += row.quantity;
    const [whole, cents = ''] = row.amount.split('.');
    item.cents += BigInt(whole) * 100n + BigInt(cents.padEnd(2, '0'));
    buckets.set(key, item);
  }
  return [...buckets.values()].flatMap((item) => [
    [item.label, '', '', '', '', ''],
    ...item.rows.map((row) => cells(row).map(String)),
    ['Subtotal', '', '', String(item.quantity), currency(`${item.cents / 100n}.${String(item.cents % 100n).padStart(2, '0')}`), ''],
  ]);
}

export default function TreasuryMeals({ report = false }: { report?: boolean }) {
  const today = currentDate();
  const [params, setParams] = useSearchParams();
  const initial = { from: params.get('from') ?? `${today.slice(0, 7)}-01`, to: params.get('to') ?? today, contactId: params.get('contactId') || '', mode: params.get('mode') || '', group: params.get('group') || (report ? 'employee' : 'date') };
  const [filters, setFilters] = useState(initial);
  const [version, setVersion] = useState(0);
  const [form, setForm] = useState<Form | null>(null);
  const [editing, setEditing] = useState<Meal | null>(null);
  const [limit, setLimit] = useState<string | null>(null);
  const [reportPreview, setReportPreview] = useState<{ data: MealReport; query: string } | null>(null);
  const { busy, run, showToast } = useTreasuryAction();
  const { prompt } = useConfirm();
  const canWrite = hasActionPermission('treasury:meals-write');
  const canCancel = hasActionPermission('treasury:meals-cancel');
  const contacts = useContactOptions('meals', 'employee');
  const applied = reportQuery({ ...initial, page: params.get('page') || '1' });
  const filterLabels = (query: URLSearchParams) => {
    const contact = query.get('contactId');
    const mode = query.get('mode') as Meal['settlement'] | null;
    return [
      displayPeriod(query.get('from') || '', query.get('to') || ''),
      contact && (contacts.data?.find((item) => item.id === contact)?.name || 'Funcionário selecionado'),
      mode && settlements[mode],
    ].filter((item): item is string => !!item);
  };
  const list = useRecords<MealReport>(path, applied, version, !report);
  const reload = () => setVersion((value) => value + 1);
  useEffect(() => { treasuryApi.settings().then((row) => setLimit(row.lockedUntil)).catch(() => {}); }, [version]);

  const edit = (row?: Meal) => {
    setEditing(row || null);
    setForm(row ? { ...row, date: row.date.slice(0, 10), quantity: String(row.quantity) } :
      { id: createUuid(), contactId: '', date: today, quantity: '1', amount: '', settlement: 'DESCONTAR' });
  };
  const save = () => run(async () => {
    if (!form) return;
    await writeRecord(editing ? `${path}/${form.id}` : path, editing ? 'PUT' : 'POST', { ...form, amount: inputMoney(form.amount), quantity: Number(form.quantity) });
    if (form.date < initial.from || (initial.to && form.date > initial.to) || (initial.contactId && form.contactId !== initial.contactId)) {
      const next = { ...filters, from: form.date, to: form.date, contactId: '' }; setFilters(next); setParams(reportQuery(next));
    }
    setForm(null); reload(); showToast('success', 'Vale-refeição salvo.');
  });
  const generate = () => run(async () => {
    const query = reportQuery(filters);
    const data = await getRecord<MealReport>(`${path}/report`, query);
    setReportPreview({ data, query: query.toString() });
  });
  const exportReport = () => run(async () => {
    if (!reportPreview) return;
    const { data, query } = reportPreview;
    const used = new URLSearchParams(query);
    const group = (used.get('group') || 'date') as Group;
    const from = used.get('from'); const to = used.get('to');
    const mode = used.get('mode') as Meal['settlement'] | null;
    const contactId = used.get('contactId');
    const employee = contacts.data?.find((row) => row.id === contactId)?.name ??
      data.data.find((row) => row.contactId === contactId)?.contactName ?? (contactId ? 'Funcionário selecionado' : 'Todos os funcionários');
    const { downloadMealPdf } = await import('./mealPdf');
    await downloadMealPdf(data.data, {
      group, employee, mode: mode ? settlements[mode] : 'Tudo (a descontar e já pago)',
      period: displayPeriod(from || '', to || '') || 'Sem limite',
    });
  });
  const blocked = form && ((!!form.date && isLocked(form.date, limit)) || (!!editing && isLocked(editing.date, limit)));
  const jobTitle = form?.contactId === editing?.contactId ? editing?.jobTitle : contacts.data?.find((row) => row.id === form?.contactId)?.jobTitle;

  return <div className="mx-auto max-w-6xl space-y-4">
    <PageHeader title={report ? 'Relatório de vale-refeição' : 'Vale-refeição'} description={report ? 'Consulte os lançamentos por funcionário, referência ou data.' : 'Registre refeições e a forma de acerto. O lançamento não altera a folha.'}
      actions={!report && canWrite && <button className="btn-primary" disabled={busy || !!form} onClick={() => edit()}><FatCowIcon name="add" size={16}/>Novo vale</button>} />
    {contacts.error && <Notice tone="error">{contacts.error}</Notice>}
    {form && <form className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <label className="grid gap-1 text-sm">Data<input required type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })}/></label>
      <ContactSelect label="Funcionário" required options={(contacts.data || []).filter((row) => row.active)} current={editing ? { id: editing.contactId, name: editing.contactName } : undefined}
        value={form.contactId} onChange={(contactId) => setForm({ ...form, contactId })}/>
      <label className="grid gap-1 text-sm">Função<input readOnly value={jobTitle || 'Não informada'}/></label>
      <label className="grid gap-1 text-sm">Marmitas<input type="number" min={1} max={100000} step={1} required value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })}/></label>
      <label className="grid gap-1 text-sm">Valor total (R$)<input required inputMode="decimal" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })}/></label>
      <label className="grid gap-1 text-sm">Forma de acerto<select value={form.settlement} onChange={(event) => setForm({ ...form, settlement: event.target.value as Meal['settlement'] })}>{Object.entries(settlements).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
      {blocked && <p className="text-amber-800 sm:col-span-full">A data do lançamento está bloqueada.</p>}
      <div className="flex gap-2 sm:col-span-full"><button className="btn-primary" disabled={busy || !!blocked}>{editing ? 'Salvar' : 'Lançar vale'}</button><button type="button" className="btn-secondary" disabled={busy} onClick={() => setForm(null)}>Voltar</button></div>
    </form>}
    {!report && <h2 className="font-semibold">Lançamentos</h2>}
    <form onSubmit={(event) => { event.preventDefault(); if (report) void generate(); else setParams(reportQuery(filters)); }}><FilterBar>
      <PeriodFields {...filters} onChange={(field, value) => setFilters({ ...filters, [field]: value })}/>
      <ContactSelect label="Filtrar por funcionário" options={contacts.data || []} value={filters.contactId} onChange={(contactId) => setFilters({ ...filters, contactId })}/>
      <label className="grid gap-1 text-sm">O que incluir<select value={filters.mode} onChange={(event) => setFilters({ ...filters, mode: event.target.value })}><option value="">Tudo</option>{Object.entries(settlements).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
      {report && <label className="grid gap-1 text-sm">Organizar por<select value={filters.group} onChange={(event) => setFilters({ ...filters, group: event.target.value })}>{Object.entries(groups).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>}
      <button className="btn-secondary" disabled={busy}>{report ? 'Gerar relatório' : 'Buscar'}</button>
      {report && <button type="button" className="btn-secondary" disabled={busy || !reportPreview} onClick={() => void exportReport()}><FatCowIcon name="page_white_get" size={16}/>Exportar PDF</button>}
    </FilterBar></form>
    {reportPreview && report && <section className="space-y-3" aria-label="Resultado do relatório">
      <p className="font-semibold">Marmitas: {reportPreview.data.meals} · Total: {currency(reportPreview.data.totalAmount)}</p>
      <ReportPreview key={reportPreview.query} data={reportPreview.data} filters={filterLabels(new URLSearchParams(reportPreview.query))}
        group={(new URLSearchParams(reportPreview.query).get('group') || 'date') as Group}/>
    </section>}
    {!report && <><ReadState pending={!list.data} error={list.error} onRetry={reload}/>
      {list.data && <RecordsTable rows={list.data} filters={filterLabels(applied)}
        emptyMessage={emptyResults(!!(params.get('from') || params.get('to') || initial.contactId || initial.mode), 'Ainda não há lançamentos neste período.')}
        columns={columns} numericColumns={[3, 4]} row={cells} actions={(row) => isLocked(row.date, limit) ? 'Bloqueado' : <>
        {canWrite && <button className="btn-secondary px-2 py-1" disabled={busy || !!form} onClick={() => edit(row)}><FatCowIcon name="pencil" size={16}/>Editar</button>}
        {canCancel && <button className="btn-secondary px-2 py-1 text-red-700" disabled={busy} onClick={() => void run(async () => {
          const reason = await prompt({ title: 'Cancelar vale?', message: 'O registro sai dos totais e fica na auditoria.', label: 'Motivo', minLength: 3, type: 'danger' });
          if (!reason) return;
          await writeRecord(`${path}/${row.id}`, 'DELETE', { reason }); setForm(null); reload(); showToast('success', 'Vale cancelado.');
        })}><FatCowIcon name="cancel" size={16}/>Cancelar lançamento</button>}
      </>} onPage={(page) => { const query = new URLSearchParams(applied); query.set('page', String(page)); setParams(query); }}/>}
    </>}
  </div>;
}

function ReportPreview({ data, group, filters }: { data: MealReport; group: Group; filters: string[] }) {
  const [page, setPage] = useState(1);
  const rows = groupedRows(data.data, group);
  const pages = Math.max(1, Math.ceil(rows.length / 25));
  const current = Math.min(page, pages);
  return <RecordsTable rows={{ data: rows.slice((current - 1) * 25, current * 25), pagination: { page: current, pages, total: data.data.length } }} filters={filters} columns={columns} numericColumns={[3, 4]} row={(row) => row} onPage={setPage}/>;
}
