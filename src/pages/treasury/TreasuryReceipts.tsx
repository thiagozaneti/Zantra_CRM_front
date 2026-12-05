import { displayPeriod } from '../../components/DataControls';
import PageHeader from '../../components/PageHeader';
import FatCowIcon from '../../components/FatCowIcon';
import Notice from '../../components/Notice';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useConfirm } from '../../components/ConfirmDialog';
import { hasActionPermission } from '../../components/Layout';
import { createUuid } from '../../lib/uuid';
import { ContactSelect, FilterBar, PeriodFields, ReadState, RecordsTable, useContactOptions, useRecords } from './RecordControls';
import { emptyReceiptDetails, getRecord, kinds, Kind, Receipt, receiptDetailsPayload, receiptPaymentMethods, reportQuery, writeRecord } from './records';
import ReceiptFields from './ReceiptFields';
import { downloadReceipt } from './documents';
import { currency, currentDate, formatDate, inputMoney, isLocked, Page, treasuryApi } from './treasuryApi';
import { useTreasuryAction } from './useTreasuryAction';

const path = '/treasury/receipts';
const columns = ['Nº', 'Data', 'Tipo', 'Destinatário', 'Referente a', 'Valor', 'Situação'];
const recordCells = (row: Receipt) => [row.number, formatDate(row.date), kinds[row.kind], row.contactName, row.description, currency(row.amount), row.cancelledAt ? 'Cancelado' : 'Emitido'];
const emptyForm = () => ({ id: createUuid(), date: currentDate(), kind: 'employee' as Kind, contactId: '', description: '', amount: '', ...emptyReceiptDetails() });

export default function TreasuryReceipts() {
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState(emptyForm);
  const [filters, setFilters] = useState({ from: params.get('from') || '', to: params.get('to') || '', kind: (params.get('kind') || '') as Kind | '', contactId: params.get('contactId') || '' });
  const [version, setVersion] = useState(0);
  const [limit, setLimit] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const { run, busy, showToast } = useTreasuryAction();
  const { prompt } = useConfirm();
  const canWrite = hasActionPermission('treasury:receipts-write');
  const canCancel = hasActionPermission('treasury:receipts-cancel');
  const employee = useContactOptions('receipts', 'employee');
  const supplier = useContactOptions('receipts', 'supplier');
  const tenant = useContactOptions('receipts', 'tenant');
  const byKind = { employee, supplier, tenant };
  const formContacts = byKind[form.kind];
  const all = [...new Map([employee, supplier, tenant].flatMap((source) => source.data || []).map((row) => [row.id, row])).values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const id = params.get('id');
  const listParams = new URLSearchParams(params);
  listParams.delete('id');
  const list = useRecords<Page<Receipt>>(path, listParams, version);
  const detail = useRecords<Receipt | null>(id ? `${path}/${id}` : `${path}/detail-empty`, new URLSearchParams(), version, !!id);
  const reload = () => setVersion((value) => value + 1);
  const show = (rowId: string | null) => {
    const next = new URLSearchParams(params);
    if (rowId) next.set('id', rowId); else next.delete('id');
    setParams(next);
  };
  useEffect(() => { treasuryApi.settings().then((row) => setLimit(row.lockedUntil)).catch(() => {}); }, [version]);

  return <div className="mx-auto max-w-6xl space-y-4">
    <PageHeader title="Recibos" description="Emitir, consultar, reimprimir e gerar relatório. A emissão não registra pagamento."
      actions={canWrite && <button className="btn-primary" disabled={busy || showForm} onClick={() => { show(null); setShowForm(true); }}><FatCowIcon name="receipt" size={16}/>Emitir recibo</button>} />
    {showForm && <form className="card grid gap-3 p-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); void run(async () => {
      const receipt = await writeRecord<Receipt>(path, 'POST', { ...form, ...receiptDetailsPayload(form), amount: inputMoney(form.amount) });
      setForm(emptyForm()); setShowForm(false); show(receipt.id); reload(); showToast('success', `Recibo nº ${receipt.number} emitido.`);
      await downloadReceipt(receipt);
    }); }}>
      <label className="grid gap-1 text-sm">Tipo de destinatário<select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value as Kind, contactId: '' })}>{Object.entries(kinds).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
      <ContactSelect label="Destinatário" required options={(formContacts.data || []).filter((row) => row.active)} value={form.contactId} onChange={(contactId) => setForm({ ...form, contactId })}/>
      {formContacts.error && <Notice tone="error">{formContacts.error}</Notice>}
      <label className="grid gap-1 text-sm">Valor (R$)<input required inputMode="decimal" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })}/></label>
      <label className="grid gap-1 text-sm">Data do recibo<input type="date" required value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })}/></label>
      <ReceiptFields value={form} onChange={(details) => setForm({ ...form, ...details })} />
      <label className="grid gap-1 text-sm sm:col-span-2">Serviço prestado / Referente a<textarea required maxLength={500} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })}/></label>
      <p className="text-xs text-surface-600 sm:col-span-2">O nome, CPF/CNPJ, endereço e telefone são copiados do cadastro compartilhado na emissão.</p>
      {form.date && isLocked(form.date, limit) && <p className="text-amber-800 sm:col-span-2">A data do recibo está bloqueada.</p>}
      <div className="flex gap-2 sm:col-span-2"><button className="btn-primary" disabled={busy || isLocked(form.date, limit)}>Emitir e baixar PDF</button><button type="button" className="btn-secondary" disabled={busy} onClick={() => { setForm(emptyForm()); setShowForm(false); }}>Voltar</button></div>
    </form>}
    {id && !showForm && <section className="card space-y-3 p-4">
      <ReadState pending={!detail.data} error={detail.error} onRetry={reload}/>
      {detail.data && <><h2 className="font-semibold">Recibo nº {detail.data.number}{detail.data.cancelledAt ? ' · Cancelado' : ''}</h2>
        <p>{detail.data.contactName} · {kinds[detail.data.kind]} · {formatDate(detail.data.date)}</p><p>{detail.data.description} — {currency(detail.data.amount)}</p>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div><dt className="font-semibold">Evento</dt><dd>{detail.data.event || 'Não informado'}</dd></div>
          <div><dt className="font-semibold">Data do pagamento</dt><dd>{detail.data.paymentDate ? formatDate(detail.data.paymentDate) : 'Não informada'}</dd></div>
          <div><dt className="font-semibold">Forma de pagamento</dt><dd>{detail.data.paymentMethod ? receiptPaymentMethods[detail.data.paymentMethod] : 'Não informada'}</dd></div>
          <div><dt className="font-semibold">CPF/CNPJ</dt><dd>{detail.data.document || 'Não informado'}</dd></div>
          <div><dt className="font-semibold">Endereço</dt><dd>{detail.data.contactAddress || 'Não informado'}</dd></div>
          <div><dt className="font-semibold">Telefone</dt><dd>{detail.data.contactPhone || 'Não informado'}</dd></div>
        </dl>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary" disabled={busy} onClick={() => void run(() => downloadReceipt(detail.data!))}><FatCowIcon name="printer" size={16}/>Reimprimir (PDF)</button>
          {canCancel && !detail.data.cancelledAt && !isLocked(detail.data.date, limit) && !(detail.data.statement && isLocked(detail.data.statement.start, limit)) && <button className="btn-secondary text-red-700" disabled={busy} onClick={() => void run(async () => {
            const reason = await prompt({ title: 'Cancelar recibo?', message: 'A numeração e o histórico serão preservados. A reimpressão virá marcada como cancelada.', label: 'Motivo', minLength: 3, type: 'danger' });
            if (reason) { await writeRecord(`${path}/${id}`, 'DELETE', { reason }); reload(); showToast('success', 'Recibo cancelado.'); }
          })}><FatCowIcon name="cancel" size={16}/>Cancelar recibo</button>}
        </div>
      </>}
      <button className="btn-secondary" onClick={() => show(null)}>Voltar à listagem</button>
    </section>}
    {!id && !showForm && <>
      <form onSubmit={(event) => { event.preventDefault(); setParams(reportQuery(filters)); }}><FilterBar>
        <PeriodFields {...filters} onChange={(field, value) => setFilters({ ...filters, [field]: value })}/>
        <label className="grid gap-1 text-sm">Tipo<select value={filters.kind} onChange={(event) => setFilters({ ...filters, kind: event.target.value as Kind | '', contactId: '' })}><option value="">Todos</option>{Object.entries(kinds).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
        <ContactSelect label="Destinatário" options={filters.kind ? byKind[filters.kind].data || [] : all} value={filters.contactId} onChange={(contactId) => setFilters({ ...filters, contactId })}/>
        <button className="btn-secondary">Buscar</button>
        <button type="button" className="btn-secondary" disabled={busy || !list.data} onClick={() => void run(async () => {
          const result = await getRecord<Page<Receipt>>(`${path}/report`, listParams);
          const from = listParams.get('from'); const to = listParams.get('to');
          const { receiptsReport } = await import('./consolidatedPdf');
          const { downloadClubReport } = await import('../../lib/clubReportPdf');
          const contactId = listParams.get('contactId');
          const contact = all.find((item) => item.id === contactId);
          await downloadClubReport(receiptsReport(result.data, [
            `De: ${from ? formatDate(from) : 'sem limite'} | Até: ${to ? formatDate(to) : 'sem limite'}`,
            `Tipo: ${kinds[listParams.get('kind') as Kind] || 'Todos'} | Destinatário: ${contact?.name || (contactId ? result.data[0]?.contactName || 'Selecionado' : 'Todos')}`,
          ]));
        })}>Relatório em PDF</button>
      </FilterBar></form>
      <ReadState pending={!list.data} error={list.error} onRetry={reload}/>
      {list.data && <RecordsTable rows={list.data} filters={[displayPeriod(listParams.get('from') || '', listParams.get('to') || ''), kinds[listParams.get('kind') as Kind], listParams.has('contactId') && (all.find((item) => item.id === listParams.get('contactId'))?.name || 'Destinatário selecionado')].filter((item): item is string => !!item)} columns={columns} numericColumns={[5]} row={recordCells}
        actions={(row) => <button className="text-brand-700" onClick={() => show(row.id)}>Abrir</button>}
        onPage={(page) => { const next = new URLSearchParams(params); next.set('page', String(page)); setParams(next); }}/>}
    </>}
  </div>;
}
