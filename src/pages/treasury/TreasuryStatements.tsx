import { displayPeriod } from '../../components/DataControls';
import PageHeader from '../../components/PageHeader';
import FatCowIcon from '../../components/FatCowIcon';
import Notice from '../../components/Notice';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useConfirm } from '../../components/ConfirmDialog';
import { hasActionPermission } from '../../components/Layout';
import { api } from '../../lib/api';
import { createUuid } from '../../lib/uuid';
import { ContactSelect, FilterBar, PeriodFields, ReadState, RecordsTable, useContactOptions, useRecords } from './RecordControls';
import { emptyReceiptDetails, ExpenseInput, getRecord, ItemInput, Receipt, receiptDetailsPayload, reportQuery, Statement, StatementDetail, writeRecord } from './records';
import ReceiptFields from './ReceiptFields';
import { downloadReceipt } from './documents';
import { currency, currentDate, formatDate, inputMoney, isLocked, Page, treasuryApi } from './treasuryApi';
import { useTreasuryAction } from './useTreasuryAction';

const path = '/treasury/statements';
const newItem = () => ({ key: createUuid(), productId: '', quantity: '1', unitPrice: '', unit: '', name: '' });
type Form = {
  id: string; editing: boolean; contactId: string; contactName: string; start: string; end: string; rate: string; energy: string;
  items: (ItemInput & { key: string; unit: string; name: string })[];
  expenses: (ExpenseInput & { key: string })[];
};
type Product = { id: string; name: string; unit: string; salePrice: string | null };
const sumLabels = ['Valor geral', 'Arrendamento', 'Energia elétrica', 'Outras despesas', 'Valor a pagar'];
const status = (row: Statement) => row.cancelledAt ? 'Cancelada' : 'Registrada';
const sums = (row: Statement) => [row.gross, row.rent, row.energy, row.expensesTotal, row.net].map(currency);
const rounded = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export default function TreasuryStatements() {
  const [params, setParams] = useSearchParams();
  const { busy, run, showToast } = useTreasuryAction();
  const { prompt } = useConfirm();
  const [filters, setFilters] = useState({ from: params.get('from') || '', to: params.get('to') || '', contactId: params.get('contactId') || '', status: params.get('status') || '' });
  const [form, setForm] = useState<Form | null>(null);
  const [opened, setOpened] = useState<StatementDetail | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [receiptDate, setReceiptDate] = useState(currentDate);
  const [receiptDetails, setReceiptDetails] = useState(emptyReceiptDetails);
  const receiptAttempt = useRef(createUuid());
  const [limit, setLimit] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const list = useRecords<Page<Statement>>(path, params, version);
  const contacts = useContactOptions('statements', 'tenant');
  const canWrite = hasActionPermission('treasury:statements-write');
  const canCancel = hasActionPermission('treasury:statements-cancel');
  const canIssue = hasActionPermission('treasury:receipts-write');
  const canReadReceipt = hasActionPermission('treasury:receipts-view');
  const reload = () => setVersion((v) => v + 1);
  useEffect(() => { treasuryApi.settings().then((value) => setLimit(value.lockedUntil)).catch(() => {}); }, [version]);
  useEffect(() => {
    if (canWrite) api.getReferenceProducts().then(setProducts).catch(() => showToast('error', 'Não foi possível carregar os produtos.'));
  }, [canWrite]);

  const open = (row: Statement) => run(async () => {
    const detail = await getRecord<StatementDetail>(`${path}/${row.id}`);
    setOpened(detail); setForm(null); receiptAttempt.current = createUuid(); setReceiptDate(currentDate()); setReceiptDetails(emptyReceiptDetails());
  });

  const edit = (row?: StatementDetail) => {
    if (!row) {
      setOpened(null);
      setForm({ id: createUuid(), editing: false, contactId: '', contactName: '', start: '', end: '', rate: '', energy: '', items: [newItem()], expenses: [] });
      return;
    }
    setForm({
      ...row, editing: true, start: row.start.slice(0, 10), end: row.end.slice(0, 10),
      items: row.items.map((item) => ({ key: item.id, productId: item.productId, quantity: item.quantity, unitPrice: item.unitPrice, name: item.productName, unit: item.unit })),
      expenses: row.expenses.map((expense) => ({ ...expense, key: expense.id })),
    });
  };
  const gross = form?.items.reduce((sum, item) => sum + rounded(Number(inputMoney(item.quantity)) * Number(inputMoney(item.unitPrice))), 0) ?? 0;
  const rent = rounded(gross * Number(inputMoney(form?.rate ?? '')) / 100);
  const energy = Number(inputMoney(form?.energy ?? ''));
  const expenseSum = form?.expenses.reduce((sum, item) => sum + Number(inputMoney(item.amount)), 0) ?? 0;
  const preview = [gross, rent, energy, expenseSum, gross - rent - energy - expenseSum].map((value) => Number.isFinite(value) ? currency(String(value)) : '—');
  const blocked = form && ((!!form.start && isLocked(form.start, limit)) || (form.editing && opened && isLocked(opened.start, limit)));
  return <div className="mx-auto max-w-6xl space-y-4">
    <PageHeader title="Prestação de contas" description="Lançamentos de arrendamento de pontos de venda."
      actions={canWrite && <button className="btn-primary" onClick={() => edit()} disabled={busy || !!form}><FatCowIcon name="add" size={16}/>Novo lançamento</button>} />
    {contacts.error && <Notice tone="error">{contacts.error}</Notice>}
    {form && <form className="card space-y-4 p-4" onSubmit={(event) => { event.preventDefault(); void run(async () => {
      const { id, editing, contactId, start, end, rate, energy: electricity, items, expenses } = form;
      const data = { id, contactId, start, end, rate: inputMoney(rate), energy: inputMoney(electricity) || '0',
        items: items.map(({ productId, quantity, unitPrice }) => ({ productId, quantity: inputMoney(quantity), unitPrice: inputMoney(unitPrice) })),
        expenses: expenses.map(({ description, amount }) => ({ description, amount: inputMoney(amount) })),
      };
      setOpened(await writeRecord<StatementDetail>(editing ? `${path}/${id}` : path, editing ? 'PUT' : 'POST', data));
      setForm(null); reload(); showToast('success', 'Prestação gravada.');
    }); }}>
      <h2 className="font-semibold">{form.editing ? 'Editar prestação' : 'Nova prestação'}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <ContactSelect label="Arrendatário" required value={form.contactId} onChange={(contactId) => setForm({ ...form, contactId })} options={(contacts.data || []).filter((row) => row.active)} current={form.editing ? { id: opened!.contactId, name: opened!.contactName } : undefined}/>
        <label className="grid gap-1 text-sm">Início do período<input type="date" required value={form.start} onChange={(event) => setForm({ ...form, start: event.target.value })}/></label>
        <label className="grid gap-1 text-sm">Fim do período<input type="date" min={form.start || undefined} required value={form.end} onChange={(event) => setForm({ ...form, end: event.target.value })}/></label>
        <label className="grid gap-1 text-sm">Arrendamento (%)<input required inputMode="decimal" value={form.rate} onChange={(event) => setForm({ ...form, rate: event.target.value })}/></label>
      </div>
      <fieldset className="space-y-2"><legend className="font-semibold">Produtos</legend>
        {form.items.map((item, index) => {
          const update = (patch: Partial<typeof item>) => setForm({ ...form, items: form.items.map((row, i) => i === index ? { ...row, ...patch } : row) });
          return <div key={item.key} className="grid gap-2 border-b pb-2 sm:grid-cols-[2fr_1fr_1fr_1fr_auto] sm:items-end">
            <label className="grid gap-1 text-sm">Produto<select required value={item.productId} onChange={(event) => {
              const product = products.find((row) => row.id === event.target.value);
              update({ productId: product?.id || '', unit: product?.unit || '', name: product?.name || '', unitPrice: product?.salePrice ?? '' });
            }}><option value="">Selecione</option>{item.productId && !products.some((row) => row.id === item.productId) && <option value={item.productId}>{item.name} (histórico)</option>}
              {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label>
            <label className="grid gap-1 text-sm">Quantidade {item.unit && `(${item.unit})`}<input required inputMode="decimal" value={item.quantity} onChange={(event) => update({ quantity: event.target.value })}/></label>
            <label className="grid gap-1 text-sm">Unitário (R$)<input required inputMode="decimal" value={item.unitPrice} onChange={(event) => update({ unitPrice: event.target.value })}/></label>
            <span className="text-sm">Total: {currency(String(rounded(Number(inputMoney(item.quantity)) * Number(inputMoney(item.unitPrice)))))}</span>
            <button type="button" className="text-sm text-red-700" disabled={form.items.length <= 1} onClick={() => setForm({ ...form, items: form.items.filter((_, i) => i !== index) })}>Remover</button>
          </div>;
        })}
        <button type="button" className="btn-secondary" disabled={form.items.length >= 100} onClick={() => setForm({ ...form, items: [...form.items, newItem()] })}>Adicionar produto</button>
      </fieldset>
      <fieldset className="space-y-2"><legend className="font-semibold">Deduções</legend>
        <label className="grid max-w-xs gap-1 text-sm">Energia elétrica (R$)<input inputMode="decimal" value={form.energy} onChange={(event) => setForm({ ...form, energy: event.target.value })}/></label>
        {form.expenses.map((expense, index) => <div key={expense.key} className="grid gap-2 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
          <label className="grid gap-1 text-sm">Descrição<input required maxLength={200} value={expense.description} onChange={(event) => setForm({ ...form, expenses: form.expenses.map((row, i) => i === index ? { ...row, description: event.target.value } : row) })}/></label>
          <label className="grid gap-1 text-sm">Valor (R$)<input required inputMode="decimal" value={expense.amount} onChange={(event) => setForm({ ...form, expenses: form.expenses.map((row, i) => i === index ? { ...row, amount: event.target.value } : row) })}/></label>
          <button type="button" className="text-sm text-red-700" onClick={() => setForm({ ...form, expenses: form.expenses.filter((_, i) => i !== index) })}>Remover</button>
        </div>)}
        <button type="button" className="btn-secondary" disabled={form.expenses.length >= 100} onClick={() => setForm({ ...form, expenses: [...form.expenses, { key: createUuid(), description: '', amount: '' }] })}>Adicionar despesa</button>
      </fieldset>
      <Summary values={preview} rate={form.rate}/>
      {blocked && <p className="text-amber-800">O período inclui uma data bloqueada.</p>}
      <div className="flex flex-wrap gap-2"><button className="btn-primary" disabled={busy || !!blocked}>Gravar</button><button type="button" className="btn-secondary" onClick={() => setForm(null)} disabled={busy}>Voltar</button></div>
    </form>}
    {opened && !form && <section className="card space-y-4 p-4">
      <div><h2 className="font-semibold">Prestação nº {opened.number} · {status(opened)}</h2><p>{opened.contactName} — {formatDate(opened.start)} a {formatDate(opened.end)}</p></div>
      <ul className="space-y-1 text-sm">{opened.items.map((item) => <li key={item.id}>{item.productName}{item.product.deletedAt && ' (produto excluído)'}: {item.quantity} {item.unit} × {currency(item.unitPrice)} = {currency(item.total)}</li>)}</ul>
      {!!opened.expenses.length && <ul className="space-y-1 text-sm">{opened.expenses.map((row) => <li key={row.id}>{row.description}: {currency(row.amount)}</li>)}</ul>}
      <Summary values={sums(opened)} rate={opened.rate}/>
      <div className="flex flex-wrap gap-2">
        <button className="btn-secondary" disabled={busy} onClick={() => void run(async () => {
          const { downloadClubReport, pdfQuantity } = await import('../../lib/clubReportPdf');
          await downloadClubReport({
            title: `Prestação de contas nº ${opened.number}`, module: 'Tesouraria', fileName: `prestacao-${opened.number}`,
            details: [`Arrendatário: ${opened.contactName} | Situação: ${status(opened)}`,
              `Período: ${formatDate(opened.start)} a ${formatDate(opened.end)} | Arrendamento: ${pdfQuantity(opened.rate)}%`,
              'O valor a pagar não comprova pagamento.'],
            sections: [
              { headers: ['Produto', 'Unidade', 'Quantidade', 'Unitário', 'Total'], numeric: [2, 3, 4], rows: opened.items.map((item) => [
                item.productName + (item.product.deletedAt ? ' (produto excluído)' : ''), item.unit, pdfQuantity(item.quantity), currency(item.unitPrice), currency(item.total),
              ]) },
              ...(opened.expenses.length ? [{ title: 'Despesas adicionais', headers: ['Despesa', 'Valor'], numeric: [1], rows: opened.expenses.map((row) => [row.description, currency(row.amount)]) }] : []),
              { title: 'Resumo financeiro', headers: ['Descrição', 'Valor'], numeric: [1], rows: sumLabels.map((name, i) => [name, sums(opened)[i]]) },
            ],
          });
        })}><FatCowIcon name="printer" size={16}/>Imprimir prestação (PDF)</button>
        {canReadReceipt && opened.receipts.length > 0 && <Link className="btn-secondary" to={`/treasury/receipts?id=${opened.receipts[0].id}`}>Abrir recibo nº {opened.receipts[0].number}</Link>}
        {!opened.cancelledAt && !opened.receipts.length && !isLocked(opened.start, limit) && <>
          {canWrite && <button className="btn-secondary" disabled={busy} onClick={() => edit(opened)}><FatCowIcon name="pencil" size={16}/>Editar</button>}
          {canCancel && <button className="btn-secondary text-red-700" disabled={busy} onClick={() => void run(async () => {
            const reason = await prompt({ title: 'Cancelar prestação?', message: 'O registro será preservado como cancelado.', label: 'Motivo', minLength: 3, type: 'danger' });
            if (!reason) return;
            await writeRecord(`${path}/${opened.id}`, 'DELETE', { reason }); setOpened(null); reload(); showToast('success', 'Prestação cancelada.');
          })}><FatCowIcon name="cancel" size={16}/>Cancelar prestação</button>}
        </>}
        <button className="btn-secondary" onClick={() => setOpened(null)} disabled={busy}>Voltar à listagem</button>
      </div>
      {canIssue && !opened.cancelledAt && !opened.receipts.length && !isLocked(opened.start, limit) && Number(opened.net) > 0 &&
        <form className="grid gap-3 border-t border-surface-200 pt-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); void run(async () => {
          const receipt = await writeRecord<Receipt>('/treasury/receipts', 'POST', { id: receiptAttempt.current, statementId: opened.id, date: receiptDate, ...receiptDetailsPayload(receiptDetails) });
          setOpened({ ...opened, receipts: [{ id: receipt.id, number: receipt.number }] });
          showToast('success', `Recibo nº ${receipt.number} emitido.`);
          await downloadReceipt(receipt);
        }); }}><label className="grid gap-1 text-sm">Data do recibo<input type="date" required value={receiptDate} onChange={(event) => setReceiptDate(event.target.value)}/></label>
          <ReceiptFields value={receiptDetails} onChange={setReceiptDetails} />
          <div className="sm:col-span-2"><button className="btn-primary" disabled={busy || isLocked(receiptDate, limit)}>Emitir e baixar recibo (PDF)</button></div></form>}
    </section>}
    {!opened && !form && <>
      <form onSubmit={(event) => { event.preventDefault(); setParams(reportQuery(filters)); }}><FilterBar>
        <PeriodFields {...filters} endDate onChange={(field, value) => setFilters({ ...filters, [field]: value })}/>
        <ContactSelect label="Arrendatário" options={contacts.data || []} value={filters.contactId} onChange={(contactId) => setFilters({ ...filters, contactId })}/>
        <label className="grid gap-1 text-sm">Situação<select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="">Todas</option><option value="active">Vigentes</option><option value="cancelled">Canceladas</option></select></label>
        <button className="btn-secondary">Buscar</button>
        <button type="button" className="btn-secondary" disabled={busy || !list.data} onClick={() => void run(async () => {
          const data = await getRecord<Page<Statement>>(`${path}/report`, params);
          const { statementReport } = await import('./consolidatedPdf');
          const { downloadClubReport } = await import('../../lib/clubReportPdf');
          const contact = params.get('contactId');
          const person = contacts.data?.find((item) => item.id === contact)?.name || (contact ? data.data[0]?.contactName || 'Selecionado' : 'Todos');
          const chosen = params.get('status');
          await downloadClubReport(statementReport(data.data, [
            `Encerramento do período: ${displayPeriod(params.get('from') || '', params.get('to') || '') || 'Sem limite'}`,
            `Arrendatário: ${person} | Situação: ${chosen === 'active' ? 'Vigentes' : chosen === 'cancelled' ? 'Canceladas' : 'Todas'}`,
          ]));
        })}><FatCowIcon name="page_white_get" size={16}/>Consolidado em PDF</button>
      </FilterBar></form>
      <ReadState pending={!list.data} error={list.error} onRetry={reload}/>
      {list.data && <RecordsTable rows={list.data} filters={[displayPeriod(params.get('from') || '', params.get('to') || ''), params.has('contactId') && (contacts.data?.find((item) => item.id === params.get('contactId'))?.name || 'Arrendatário selecionado')].filter((item): item is string => !!item)} columns={['Nº', 'Arrendatário', 'Período', 'Valor geral', 'Valor a pagar', 'Situação']} numericColumns={[3, 4]}
        row={(row) => [row.number, row.contactName, `${formatDate(row.start)} a ${formatDate(row.end)}`, currency(row.gross), currency(row.net), status(row)]}
        actions={(row) => <button className="text-brand-700" onClick={() => void open(row)} disabled={busy}>Abrir</button>}
        onPage={(page) => { const next = new URLSearchParams(params); next.set('page', String(page)); setParams(next); }}/>}
    </>}
  </div>;
}

function Summary({ values, rate }: { values: string[]; rate: string }) {
  return <dl className="grid grid-cols-2 gap-3 rounded-sm border bg-surface-50 p-3 sm:grid-cols-5">
    {sumLabels.map((label, index) => <div key={label}><dt className="text-sm text-surface-600">{label}{index === 1 && ` (${rate || '0'}%)`}</dt><dd className="font-semibold">{values[index]}</dd></div>)}
  </dl>;
}
